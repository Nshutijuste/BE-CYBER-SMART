"""SSRF-safe URL/link reputation checker (with optional VirusTotal v3 lookup) and phone/MoMo number checker."""

from __future__ import annotations

import base64
import ipaddress
import re
import socket
from dataclasses import dataclass, field
from urllib.parse import urlparse

import httpx

from app.core.config import get_settings

_ALLOWED_SCHEMES = {"http", "https"}
_BLOCKED_HOSTNAMES = {
    "localhost",
    "localhost.localdomain",
    "metadata.google.internal",
    "metadata",
    "169.254.169.254",
}
_BLOCKED_SUFFIXES = (".local", ".internal", ".localhost", ".lan", ".home", ".arpa")

_SHORTENER_DOMAINS = {
    "bit.ly",
    "tinyurl.com",
    "t.co",
    "rb.gy",
    "cutt.ly",
    "is.gd",
    "ow.ly",
    "shorturl.at",
    "tiny.cc",
    "rebrand.ly",
}

_SUSPICIOUS_TLDS = {
    ".xyz",
    ".top",
    ".click",
    ".tk",
    ".ml",
    ".ga",
    ".cf",
    ".gq",
    ".buzz",
    ".work",
    ".icu",
    ".vip",
    ".support",
    ".loan",
}

_BRAND_OFFICIAL_DOMAINS: dict[str, set[str]] = {
    "mtn": {"mtn.co.rw", "mtn.com"},
    "momo": {"mtn.co.rw", "mtn.com", "momopay.mtn.co.rw"},
    "airtel": {"airtel.co.rw", "airtel.africa", "airtel.com"},
    "bk": {"bk.rw"},
    "irembo": {"irembo.gov.rw"},
    "rra": {"rra.gov.rw"},
    "equity": {"equitybankgroup.com", "equitybank.co.rw"},
    "bpr": {"bpr.rw"},
    "cogebanque": {"cogebanque.co.rw"},
    "whatsapp": {"whatsapp.com", "wa.me"},
    "paypal": {"paypal.com"},
    "google": {"google.com", "accounts.google.com"},
    "apple": {"apple.com", "icloud.com"},
}

_SENSITIVE_PATH_RE = re.compile(
    r"(login|signin|verify|otp|pin|kyc|unlock|wallet|suspend|confirm|prize|bonus|claim)",
    re.IGNORECASE,
)

_TRUSTED_RW_SHORTCODES: dict[str, tuple[str, str, str]] = {
    "112": (
        "Rwanda National Police emergency line",
        "Umurongo w'ubutabazi wa Polisi y'u Rwanda",
        "Ligne d'urgence de la Police Nationale du Rwanda",
    ),
    "166": (
        "RIB (Rwanda Investigation Bureau) fraud & crime reporting line",
        "Umurongo wa RIB wo gutanga amakuru ku byaha n'ubujura",
        "Ligne RIB pour signaler fraudes et infractions",
    ),
    "100": (
        "MTN Rwanda official customer care",
        "Serivisi z'abakiriya za MTN Rwanda",
        "Service client officiel MTN Rwanda",
    ),
    "155": (
        "Airtel Rwanda official customer care",
        "Serivisi z'abakiriya za Airtel Rwanda",
        "Service client officiel Airtel Rwanda",
    ),
    "114": (
        "RBC health & emergency guidance line",
        "Umurongo w'ubuzima wa RBC",
        "Ligne santé RBC",
    ),
}


@dataclass(frozen=True)
class CheckSignal:
    id: str
    label: str
    weight: int
    matched_excerpt: str
    explanation: str


@dataclass(frozen=True)
class VirusTotalSummary:
    status: str  # "live" | "not_configured" | "not_found" | "unavailable" | "skipped"
    gui_url: str
    malicious: int = 0
    suspicious: int = 0
    harmless: int = 0
    undetected: int = 0
    note: str | None = None


@dataclass(frozen=True)
class LinkCheckResult:
    normalized_url: str
    hostname: str
    ssrf_blocked: bool
    blocked_reason: str | None
    risk_score: int
    risk_level: str
    language: str
    summary: str
    signals: list[CheckSignal] = field(default_factory=list)
    virustotal: VirusTotalSummary | None = None


@dataclass(frozen=True)
class NumberCheckResult:
    normalized_number: str
    number_type: str  # "rw_mobile" | "rw_shortcode" | "ussd_code" | "international" | "unknown"
    carrier_or_region: str
    risk_score: int
    risk_level: str
    language: str
    summary: str
    signals: list[CheckSignal] = field(default_factory=list)
    guidance: list[str] = field(default_factory=list)


def _is_disallowed_ip(ip_str: str) -> bool:
    try:
        addr = ipaddress.ip_address(ip_str)
    except ValueError:
        return True
    return (
        addr.is_private
        or addr.is_loopback
        or addr.is_link_local
        or addr.is_multicast
        or addr.is_reserved
        or addr.is_unspecified
    )


def _domain_matches(hostname: str, allowed_set: set[str]) -> bool:
    host = hostname.lower().rstrip(".")
    return any(host == d or host.endswith(f".{d}") for d in allowed_set)


def _virustotal_url_id(url: str) -> str:
    return base64.urlsafe_b64encode(url.encode("utf-8")).decode("ascii").rstrip("=")


def validate_url_ssrf_safe(raw_url: str, *, resolve_dns: bool = True) -> tuple[str, str, str | None]:
    """Validate URL syntax and reject localhost, private/link-local/metadata IPs, and unsafe schemes.

    Returns (normalized_url, hostname, blocked_reason).
    """
    cleaned = raw_url.strip()
    if "://" not in cleaned and not cleaned.lower().startswith(("javascript:", "data:", "file:", "ftp:")):
        cleaned = f"https://{cleaned}"

    parsed = urlparse(cleaned)
    scheme = (parsed.scheme or "").lower()
    if scheme not in _ALLOWED_SCHEMES:
        return cleaned, parsed.hostname or "", f"Blocked unsafe URL scheme '{scheme or 'unknown'}'."

    if parsed.username or parsed.password:
        return cleaned, parsed.hostname or "", "Blocked URL containing embedded credentials."

    hostname = (parsed.hostname or "").strip().lower().rstrip(".")
    if not hostname or "." not in hostname and hostname not in _BLOCKED_HOSTNAMES:
        return cleaned, hostname, "Blocked invalid or non-public hostname."

    if hostname in _BLOCKED_HOSTNAMES or any(hostname.endswith(sfx) for sfx in _BLOCKED_SUFFIXES):
        return cleaned, hostname, f"Blocked internal/local hostname '{hostname}' (SSRF protection)."

    # Direct IP literal check
    try:
        ipaddress.ip_address(hostname)
        if _is_disallowed_ip(hostname):
            return cleaned, hostname, f"Blocked private, loopback, or metadata IP '{hostname}' (SSRF protection)."
        return cleaned, hostname, None
    except ValueError:
        pass

    if resolve_dns:
        try:
            infos = socket.getaddrinfo(hostname, parsed.port or (443 if scheme == "https" else 80), proto=socket.IPPROTO_TCP)
            for info in infos:
                resolved_ip = str(info[4][0])
                if _is_disallowed_ip(resolved_ip):
                    return (
                        cleaned,
                        hostname,
                        f"Blocked '{hostname}' because it resolves to non-public IP '{resolved_ip}' (SSRF protection).",
                    )
        except OSError:
            # Unresolvable domain is still suspicious, not an SSRF bypass; do not block local analysis.
            pass

    return cleaned, hostname, None


def lookup_virustotal_url(normalized_url: str) -> VirusTotalSummary:
    """Query VirusTotal v3 URL report if VIRUSTOTAL_API_KEY is configured; never follow redirects."""
    url_id = _virustotal_url_id(normalized_url)
    gui_url = f"https://www.virustotal.com/gui/url/{url_id}"
    settings = get_settings()
    api_key = settings.virustotal_api_key.get_secret_value().strip() if settings.virustotal_api_key else ""
    if not api_key:
        return VirusTotalSummary(
            status="not_configured",
            gui_url=gui_url,
            note="VirusTotal API key not configured; open the VirusTotal link to inspect community scan results.",
        )

    endpoint = f"https://www.virustotal.com/api/v3/urls/{url_id}"
    try:
        with httpx.Client(timeout=settings.virustotal_timeout_seconds, follow_redirects=False) as client:
            resp = client.get(endpoint, headers={"x-apikey": api_key, "Accept": "application/json"})
        if resp.status_code == 404:
            return VirusTotalSummary(
                status="not_found",
                gui_url=gui_url,
                note="URL has no cached VirusTotal report yet. You can scan it on VirusTotal directly.",
            )
        if resp.status_code >= 400:
            return VirusTotalSummary(
                status="unavailable",
                gui_url=gui_url,
                note=f"VirusTotal lookup returned HTTP {resp.status_code}.",
            )
        stats = (
            resp.json()
            .get("data", {})
            .get("attributes", {})
            .get("last_analysis_stats", {})
        )
        return VirusTotalSummary(
            status="live",
            gui_url=gui_url,
            malicious=int(stats.get("malicious", 0)),
            suspicious=int(stats.get("suspicious", 0)),
            harmless=int(stats.get("harmless", 0)),
            undetected=int(stats.get("undetected", 0)),
        )
    except (httpx.HTTPError, ValueError, OSError):
        return VirusTotalSummary(
            status="unavailable",
            gui_url=gui_url,
            note="Could not reach VirusTotal right now; local SSRF-safe checks still ran.",
        )


def _loc(lang: str, en: str, rw: str, fr: str) -> str:
    if lang == "rw":
        return rw
    if lang == "fr":
        return fr
    return en


def check_link_safety(raw_url: str, *, language: str = "en", resolve_dns: bool = True) -> LinkCheckResult:
    """Run SSRF-safe structural/brand/reputation checks and optional VirusTotal v3 lookup."""
    lang = language if language in {"en", "rw", "fr"} else "en"
    normalized_url, hostname, blocked_reason = validate_url_ssrf_safe(raw_url, resolve_dns=resolve_dns)

    if blocked_reason:
        return LinkCheckResult(
            normalized_url=normalized_url,
            hostname=hostname,
            ssrf_blocked=True,
            blocked_reason=blocked_reason,
            risk_score=95,
            risk_level="high",
            language=lang,
            summary=_loc(
                lang,
                "Blocked unsafe or internal target. Never open links pointing to local devices, private IPs, or non-web schemes.",
                "Iyi link yahagaritswe kubera umutekano. Ntugafungure link zerekeza kuri mudasobwa zawe cyangwa aderesi z'imbere.",
                "Cible dangereuse ou interne bloquée. N'ouvrez jamais de liens vers des adresses privées ou schémas non web.",
            ),
            signals=[
                CheckSignal(
                    id="ssrf_blocked_target",
                    label=_loc(lang, "Blocked internal or unsafe target", "Aderesi y'imbere cyangwa itizewe yahagaritswe", "Cible interne ou non sûre bloquée"),
                    weight=95,
                    matched_excerpt=hostname or normalized_url[:80],
                    explanation=blocked_reason,
                )
            ],
            virustotal=VirusTotalSummary(
                status="skipped",
                gui_url="https://www.virustotal.com/gui/home/url",
                note="Skipped external VirusTotal lookup because target was blocked by SSRF protection.",
            ),
        )

    signals: list[CheckSignal] = []
    parsed = urlparse(normalized_url)
    path_and_query = f"{parsed.path}?{parsed.query}".strip("?")

    # 1. Brand impersonation / lookalike check
    for brand, official_domains in _BRAND_OFFICIAL_DOMAINS.items():
        if brand in hostname and not _domain_matches(hostname, official_domains):
            signals.append(
                CheckSignal(
                    id="brand_lookalike",
                    label=_loc(lang, f"Possible {brand.upper()} lookalike domain", f"Ishobora kuba yigana izina rya {brand.upper()}", f"Possible imitation de {brand.upper()}"),
                    weight=35,
                    matched_excerpt=hostname,
                    explanation=_loc(
                        lang,
                        f"'{hostname}' mentions '{brand}' but is not an official domain ({', '.join(sorted(official_domains))}).",
                        f"'{hostname}' irimo '{brand}' ariko si urubuga rwemewe ({', '.join(sorted(official_domains))}).",
                        f"'{hostname}' contient '{brand}' mais n'est pas un domaine officiel ({', '.join(sorted(official_domains))}).",
                    ),
                )
            )
            break

    # 2. Punycode / IDN homograph
    if "xn--" in hostname:
        signals.append(
            CheckSignal(
                id="punycode_homograph",
                label=_loc(lang, "Punycode lookalike characters (xn--)", "Inyuguti zihinduye zo kuyobya (xn--)", "Caractères Punycode suspects (xn--)"),
                weight=30,
                matched_excerpt=hostname,
                explanation=_loc(
                    lang,
                    "Attack domains sometimes use Punycode to mimic trusted brand letters.",
                    "Abatekamutwe bakoresha inyuguti za Punycode kugira ngo urubuga ruse n'urwemewe.",
                    "Les attaquants utilisent parfois Punycode pour imiter des marques légitimes.",
                ),
            )
        )

    # 3. URL shortener
    if _domain_matches(hostname, _SHORTENER_DOMAINS):
        signals.append(
            CheckSignal(
                id="url_shortener",
                label=_loc(lang, "Shortened URL hides final destination", "Link ngufi ihisha aho igana", "Lien raccourci masquant la destination"),
                weight=20,
                matched_excerpt=hostname,
                explanation=_loc(
                    lang,
                    "Shortened links hide the real domain. Verify the sender before opening.",
                    "Link ngufi ihisha urubuga nyarwo. Banza ugenzure uwakwandikiye.",
                    "Les liens raccourcis cachent le vrai domaine. Vérifiez l'expéditeur.",
                ),
            )
        )

    # 4. Suspicious TLD
    if any(hostname.endswith(tld) for tld in _SUSPICIOUS_TLDS):
        signals.append(
            CheckSignal(
                id="suspicious_tld",
                label=_loc(lang, "High-risk top-level domain", "Ubwoko bw'urubuga bukunda gukoreshwa mu buriganya", "Extension de domaine fréquemment utilisée en phishing"),
                weight=18,
                matched_excerpt=hostname,
                explanation=_loc(
                    lang,
                    "This domain extension is frequently abused in phishing campaigns.",
                    "Iki cyiciro cy'urubuga gikunze gukoreshwa mu butekamutwe.",
                    "Cette extension est souvent exploitée dans les campagnes de phishing.",
                ),
            )
        )

    # 5. Sensitive login/OTP keywords in path or query
    path_match = _SENSITIVE_PATH_RE.search(path_and_query)
    if path_match:
        signals.append(
            CheckSignal(
                id="sensitive_path_keywords",
                label=_loc(lang, "Asks to verify, login, or claim", "Link isaba kwinjira, kwemeza cyangwa kwakira igihembo", "Chemin d'URL lié à la connexion ou vérification"),
                weight=16,
                matched_excerpt=path_match.group(0),
                explanation=_loc(
                    lang,
                    "Phishing links commonly use words like login, verify, otp, or prize in the URL path.",
                    "Link z'uburiganya zikunda gukoresha amagambo nka login, verify, otp cyangwa prize.",
                    "Les liens de phishing utilisent souvent des mots comme login, verify ou otp.",
                ),
            )
        )

    # 6. Plain HTTP or raw public IP
    try:
        ipaddress.ip_address(hostname)
        signals.append(
            CheckSignal(
                id="raw_ip_url",
                label=_loc(lang, "Uses raw IP address instead of domain", "Ikoresha nimero ya IP aho gukoresha izina ry'urubuga", "Utilise une adresse IP brute"),
                weight=22,
                matched_excerpt=hostname,
                explanation=_loc(
                    lang,
                    "Legitimate banks and public services rarely send raw IP links.",
                    "Amabanki n'ibigo byemewe ntibikunda kohereza link za IP gusa.",
                    "Les banques et services légitimes n'envoient presque jamais de liens par IP brute.",
                ),
            )
        )
    except ValueError:
        pass

    if parsed.scheme == "http":
        signals.append(
            CheckSignal(
                id="unencrypted_http",
                label=_loc(lang, "Unencrypted HTTP link (no HTTPS)", "Urubuga rudafite umutekano wa HTTPS", "Lien HTTP non chiffré"),
                weight=12,
                matched_excerpt="http://",
                explanation=_loc(
                    lang,
                    "Plain HTTP traffic is unencrypted; never enter passwords or MoMo details on HTTP pages.",
                    "HTTP ntiyizewe; ntugatange ijambo ry'ibanga cyangwa amakuru ya MoMo kuri HTTP.",
                    "Le trafic HTTP n'est pas chiffré ; n'y saisissez jamais d'identifiants.",
                ),
            )
        )

    vt = lookup_virustotal_url(normalized_url)
    if vt.status == "live" and (vt.malicious > 0 or vt.suspicious > 0):
        vt_weight = min(55, vt.malicious * 15 + vt.suspicious * 8)
        signals.append(
            CheckSignal(
                id="virustotal_flagged",
                label=_loc(
                    lang,
                    f"VirusTotal flagged by {vt.malicious + vt.suspicious} security engine(s)",
                    f"VirusTotal yagaragaje ibibazo kuri moteri {vt.malicious + vt.suspicious}",
                    f"VirusTotal signale {vt.malicious + vt.suspicious} moteur(s) d'alerte",
                ),
                weight=vt_weight,
                matched_excerpt=f"{vt.malicious} malicious, {vt.suspicious} suspicious",
                explanation=_loc(
                    lang,
                    "Multiple security vendors on VirusTotal marked this URL as malicious or suspicious.",
                    "Ibigo by'umutekano kuri VirusTotal byagaragaje ko iyi link ishobora kuba mbi.",
                    "Plusieurs moteurs sur VirusTotal classent cette URL comme malveillante ou suspecte.",
                ),
            )
        )

    risk_score = min(100, sum(s.weight for s in signals))
    risk_level = "high" if risk_score >= 55 else "medium" if risk_score >= 22 else "low"

    if risk_level == "high":
        summary = _loc(
            lang,
            "High link risk. Do not open this URL or enter any PIN, password, or card details.",
            "Iyi link ifite ibyago byinshi. Ntuyifungure kandi ntutange PIN cyangwa ijambo ry'ibanga.",
            "Risque élevé. N'ouvrez pas ce lien et n'y saisissez aucune donnée sensible.",
        )
    elif risk_level == "medium":
        summary = _loc(
            lang,
            "Suspicious link indicators found. Verify independently via the official website or app before clicking.",
            "Haragaragara ibimenyetso biteye inkeke. Banza ugenzure ku rubuga rwemewe mbere yo gufungura.",
            "Signaux suspects détectés. Vérifiez via le site officiel avant de cliquer.",
        )
    else:
        summary = _loc(
            lang,
            "No major local phishing patterns detected, and VirusTotal link is ready if you want deeper inspection.",
            "Nta bimenyetso bikomeye by'uburiganya byagaragaye, ariko ushobora kongera kugenzura kuri VirusTotal.",
            "Aucun motif majeur détecté localement ; le lien VirusTotal reste disponible pour vérification.",
        )

    return LinkCheckResult(
        normalized_url=normalized_url,
        hostname=hostname,
        ssrf_blocked=False,
        blocked_reason=None,
        risk_score=risk_score,
        risk_level=risk_level,
        language=lang,
        summary=summary,
        signals=signals,
        virustotal=vt,
    )


def check_phone_number(
    raw_number: str,
    *,
    context: str = "",
    language: str = "en",
) -> NumberCheckResult:
    """Analyze a phone number, Rwanda shortcode, or USSD/MoMo code for scam indicators."""
    lang = language if language in {"en", "rw", "fr"} else "en"
    cleaned = re.sub(r"[\s().-]", "", raw_number.strip())
    signals: list[CheckSignal] = []

    # 1. USSD / MoMo Pay code check
    if cleaned.startswith("*") and "#" in cleaned:
        signals.append(
            CheckSignal(
                id="ussd_payment_code",
                label=_loc(lang, "USSD / Mobile Money action code", "Kode ya USSD / MoMo", "Code USSD / Mobile Money"),
                weight=35,
                matched_excerpt=cleaned,
                explanation=_loc(
                    lang,
                    "USSD codes like *182* can transfer money or change settings when you enter your PIN. Never dial codes sent by strangers promising prizes or refunds.",
                    "Kode za USSD nka *182* zishobora kohereza amafaranga iyo ushyizemo PIN. Ntugakoreshe kode woherejwe n'utazi ngo urahabwa igihembo.",
                    "Les codes USSD comme *182* peuvent transférer de l'argent si vous saisissez votre PIN.",
                ),
            )
        )
        number_type = "ussd_code"
        carrier_or_region = "USSD / Mobile Money"
    elif cleaned in _TRUSTED_RW_SHORTCODES:
        en_desc, rw_desc, fr_desc = _TRUSTED_RW_SHORTCODES[cleaned]
        number_type = "rw_shortcode"
        carrier_or_region = _loc(lang, en_desc, rw_desc, fr_desc)
    else:
        digits_only = cleaned.lstrip("+")
        if cleaned.startswith("+250") or (digits_only.startswith("250") and len(digits_only) == 12):
            local = "0" + digits_only[3:]
        elif digits_only.startswith("07") and len(digits_only) == 10:
            local = digits_only
        else:
            local = ""

        if local:
            number_type = "rw_mobile"
            if local.startswith(("078", "079")):
                carrier_or_region = "Rwanda · MTN Rwanda"
            elif local.startswith(("072", "073")):
                carrier_or_region = "Rwanda · Airtel Rwanda"
            else:
                carrier_or_region = "Rwanda · Mobile"
            cleaned = f"+250{local[1:]}"
        elif cleaned.startswith("+") or digits_only.startswith("00"):
            number_type = "international"
            carrier_or_region = _loc(lang, "International number", "Nimero yo hanze y'igihugu", "Numéro international")
            signals.append(
                CheckSignal(
                    id="international_number",
                    label=_loc(lang, "International caller/sender", "Nimero yo hanze y'u Rwanda", "Numéro international"),
                    weight=24,
                    matched_excerpt=cleaned,
                    explanation=_loc(
                        lang,
                        "Rwanda banks, RRA, Irembo, and local MoMo agents do not contact customers from foreign numbers.",
                        "Amabanki yo mu Rwanda, RRA, Irembo cyangwa aba-agents ba MoMo ntibavugana n'abakiriya bakoresheje nimero zo hanze.",
                        "Les banques rwandaises, RRA, Irembo ou agents MoMo n'appellent pas depuis des numéros étrangers.",
                    ),
                )
            )
        else:
            number_type = "unknown"
            carrier_or_region = _loc(lang, "Unrecognized format / shortcode", "Imiterere ya nimero itazwi", "Format non reconnu")
            signals.append(
                CheckSignal(
                    id="unrecognized_format",
                    label=_loc(lang, "Unusual or short number format", "Nimero idasanzwe cyangwa ngufi", "Format inhabituel"),
                    weight=18,
                    matched_excerpt=cleaned,
                    explanation=_loc(
                        lang,
                        "Verify whether this sender is an official service before replying or sending money.",
                        "Banza ugenzure niba iyi nimero ari iy'ikigo cyemewe mbere yo gusubiza.",
                        "Vérifiez si ce numéro appartient à un service officiel avant de répondre.",
                    ),
                )
            )

    # Context risk checks (e.g. caller asked for PIN, claimed lottery, pretended to be MTN/bank)
    ctx = context.strip()
    if ctx:
        if re.search(r"\b(pin|otp|code|password|ibanga)\b", ctx, re.IGNORECASE):
            signals.append(
                CheckSignal(
                    id="context_secret_request",
                    label=_loc(lang, "Caller/sender asked for PIN or OTP", "Uwakuvugishije yasabye PIN cyangwa kode", "Demande de PIN ou code OTP"),
                    weight=40,
                    matched_excerpt="PIN/OTP",
                    explanation=_loc(
                        lang,
                        "Legitimate support staff never ask for your MoMo PIN or OTP code.",
                        "Abakozi bemewe ntibashobora gusaba PIN ya MoMo cyangwa kode y'ibanga.",
                        "Le support légitime ne demande jamais votre PIN MoMo ou code OTP.",
                    ),
                )
            )
        if re.search(r"\b(won|prize|igihembo|reverse|refund|subiza|suspend|afunze|blocked)\b", ctx, re.IGNORECASE):
            signals.append(
                CheckSignal(
                    id="context_social_engineering",
                    label=_loc(lang, "Urgency, fake refund, or prize claim", "Igikuba, kwitwaza igihembo cyangwa gusubiza amafaranga", "Faux prix, remboursement ou urgence"),
                    weight=28,
                    matched_excerpt=ctx[:40],
                    explanation=_loc(
                        lang,
                        "Fake reversal and prize calls are common MoMo social-engineering scams.",
                        "Guhamagara bavuga ko bohereje amafaranga mu ikosa cyangwa ko watsindiye igihembo ni ubutekamutwe busanzwe.",
                        "Les appels de faux remboursement ou gain sont des arnaques fréquentes.",
                    ),
                )
            )

    risk_score = min(100, sum(s.weight for s in signals))
    risk_level = "high" if risk_score >= 55 else "medium" if risk_score >= 22 else "low"

    if number_type == "rw_shortcode" and risk_score == 0:
        summary = _loc(
            lang,
            f"Verified official Rwanda shortcode ({carrier_or_region}). Still confirm you dialed it yourself.",
            f"Iyi ni nimero ngufi yemewe mu Rwanda ({carrier_or_region}).",
            f"Numéro court officiel vérifié au Rwanda ({carrier_or_region}).",
        )
    elif risk_level == "high":
        summary = _loc(
            lang,
            "High scam risk for this number/context. Hang up, do not dial any code, and do not send money.",
            "Hari ibyago bikomeye by'ubutekamutwe. Kupa telefone, ntugakoreshe kode bakubwiye, kandi ntutange amafaranga.",
            "Risque élevé d'arnaque. Raccrochez, ne composez aucun code et n'envoyez pas d'argent.",
        )
    elif risk_level == "medium":
        summary = _loc(
            lang,
            "Proceed carefully. Confirm the registered MoMo name and verify through official channels (100 MTN / 155 Airtel).",
            "Witonde. Banza urebe izina ryanditse kuri MoMo kandi ugenzure ukoresheje 100 (MTN) cyangwa 155 (Airtel).",
            "Soyez prudent. Vérifiez le nom enregistré sur MoMo et contactez les canaux officiels (100 / 155).",
        )
    else:
        summary = _loc(
            lang,
            "Valid local number format with no immediate red flags. Always verify the recipient name before confirming any MoMo transfer.",
            "Nimero ikurikije imiterere yo mu Rwanda kandi nta kibazo kigaragara ako kanya. Ariko buri gihe genzura izina mbere yo kwemeza MoMo.",
            "Format local valide sans alerte immédiate. Vérifiez toujours le nom du destinataire avant tout transfert MoMo.",
        )

    guidance = [
        _loc(
            lang,
            "Check the registered account name before entering your MoMo PIN.",
            "Banza urebe izina ryanditse kuri nimero mbere yo gushyiramo PIN ya MoMo.",
            "Vérifiez le nom du titulaire avant de saisir votre code PIN MoMo.",
        ),
        _loc(
            lang,
            "Call official customer care yourself (100 for MTN, 155 for Airtel) instead of calling back unknown numbers.",
            "Hamagara 100 (MTN) cyangwa 155 (Airtel) aho gusubiza nimero utazi.",
            "Appelez vous-même le 100 (MTN) ou le 155 (Airtel) plutôt que de rappeler un inconnu.",
        ),
        _loc(
            lang,
            "Report suspected fraud to RIB on 166 or save evidence on /report.",
            "Tanga amakuru y'uburiganya kuri RIB (166) cyangwa kuri /report.",
            "Signalez toute fraude au 166 (RIB) ou via /report.",
        ),
    ]

    return NumberCheckResult(
        normalized_number=cleaned,
        number_type=number_type,
        carrier_or_region=carrier_or_region,
        risk_score=risk_score,
        risk_level=risk_level,
        language=lang,
        summary=summary,
        signals=signals,
        guidance=guidance,
    )
