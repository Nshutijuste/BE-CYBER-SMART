/**
 * On-Device Offline Phishing, URL, Official Rwanda Sender, MoMo Scam & USSD Guard.
 * Runs 100% locally in <5ms with zero network dependency and zero PII transmission.
 *
 * HONESTY RULE:
 * - Only verified official/trusted domains return verifiedSafe = true (GREEN).
 * - Unknown domains with no red flags return riskLevel = "unverified" (AMBER) — NEVER fake green "SAFE"!
 * - Suspicious/malicious links return "medium" or "high" (AMBER / RED).
 */

export interface OfflineVerdict {
  riskLevel: "low" | "unverified" | "medium" | "high";
  riskScore: number;
  verifiedSafe?: boolean;
  reasons: string[];
  engine: "offline";
}

export interface OfficialEntry {
  name: string;
  domains: string[];
  shortcodes: string[];
  category: string;
}

export const OFFICIAL_RWANDA_DIRECTORY: OfficialEntry[] = [
  { name: "Bank of Kigali (BK)", domains: ["bk.rw"], shortcodes: ["*334#", "4455"], category: "Bank" },
  { name: "IremboGov", domains: ["irembo.gov.rw"], shortcodes: ["*909#", "9099"], category: "Government" },
  { name: "Rwanda Revenue Authority (RRA)", domains: ["rra.gov.rw"], shortcodes: ["*800#", "3004"], category: "Government" },
  { name: "MTN Rwanda / MoMo", domains: ["mtn.co.rw", "momo.mtn.co.rw"], shortcodes: ["*182#", "100"], category: "Telecom" },
  { name: "Airtel Rwanda / Airtel Money", domains: ["airtel.co.rw", "airtel.africa"], shortcodes: ["*500#", "*182#", "100"], category: "Telecom" },
  { name: "Equity Bank Rwanda", domains: ["equitybankgroup.com", "equitygroupholdings.com"], shortcodes: ["*555#"], category: "Bank" },
  { name: "BPR Bank Rwanda", domains: ["bpr.rw"], shortcodes: ["*150#"], category: "Bank" },
  { name: "I&M Bank Rwanda", domains: ["imbankgroup.com", "imbank.co.rw"], shortcodes: ["*227#"], category: "Bank" },
  { name: "National Bank of Rwanda (BNR)", domains: ["bnr.rw"], shortcodes: [], category: "Central Bank" },
  { name: "Rwanda Investigation Bureau (RIB)", domains: ["rib.gov.rw"], shortcodes: ["166"], category: "Law Enforcement" },
  { name: "RURA", domains: ["rura.rw"], shortcodes: ["3988"], category: "Regulator" },
  { name: "RSSB", domains: ["rssb.rw"], shortcodes: ["4044"], category: "Government" },
];

const TRUSTED_GLOBAL_ROOTS = [
  "google.com",
  "youtube.com",
  "github.com",
  "wikipedia.org",
  "whatsapp.com",
  "microsoft.com",
  "apple.com",
  "cloudflare.com",
  "gov.rw",
];

const PIN_REQUEST_RE =
  /\b(pin|otp|password|passcode|cvv|momo\s*pin|code\s*y'ibanga|umubare\s*w'ibanga|secret\s*code)\b/i;
const URGENCY_RE =
  /\b(urgent|blocked|suspended|verify\s*now|won\s*prize|reversal|refund|claim\s*now|account\s*locked|byihutirwa|konti\s*yawe\s*yafunzwe|watsindiye)\b/i;
const CALL_FORWARD_USSD_RE = /^\*(21|61|62|67)\*/;
const URL_IN_TEXT_RE =
  /(?:https?:\/\/)?(?:www\.)?[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/[^\s]*)?/gi;

const HIGH_RISK_TLDS = new Set([
  "xyz", "top", "click", "online", "site", "gq", "tk", "ml", "cf", "ga",
  "buzz", "icu", "vip", "club", "win", "loan", "work", "stream", "cc", "pw",
  "ru", "su", "zip", "mov", "quest", "cfd", "sbs",
]);

const URL_SHORTENERS = new Set([
  "bit.ly", "tinyurl.com", "t.co", "cutt.ly", "rb.gy", "is.gd", "rebrand.ly", "ow.ly", "shorturl.at",
]);

const IMPERSONATED_BRANDS: { keyword: string; officialRoots: string[]; label: string }[] = [
  { keyword: "momo", officialRoots: ["mtn.co.rw", "mtn.com"], label: "MTN MoMo" },
  { keyword: "mtn", officialRoots: ["mtn.co.rw", "mtn.com"], label: "MTN" },
  { keyword: "airtel", officialRoots: ["airtel.co.rw", "airtel.africa"], label: "Airtel" },
  { keyword: "irembo", officialRoots: ["irembo.gov.rw"], label: "IremboGov" },
  { keyword: "rra", officialRoots: ["rra.gov.rw"], label: "RRA" },
  { keyword: "equity", officialRoots: ["equitybankgroup.com", "equitygroupholdings.com"], label: "Equity Bank" },
  { keyword: "bpr", officialRoots: ["bpr.rw"], label: "BPR Bank" },
  { keyword: "bk-rw", officialRoots: ["bk.rw"], label: "Bank of Kigali" },
  { keyword: "bankofkigali", officialRoots: ["bk.rw"], label: "Bank of Kigali" },
  { keyword: "paypal", officialRoots: ["paypal.com"], label: "PayPal" },
  { keyword: "whatsapp", officialRoots: ["whatsapp.com", "wa.me"], label: "WhatsApp" },
  { keyword: "netflix", officialRoots: ["netflix.com"], label: "Netflix" },
  { keyword: "1flix", officialRoots: [], label: "piracy/malvertising site" },
];

const LURE_TOKENS_RE =
  /(login|signin|verify|secure|update|wallet|momo|pin|otp|reward|claim|suspend|unlock|confirm|bank|billing|bonus|prize|free-money|airtime|refund|password|account)/gi;
const MALWARE_DOWNLOAD_RE = /\.(apk|exe|bat|cmd|scr|msi|ps1|vbs|jar|dmg)(\?|#|$)/i;
const RAW_IP_HOST_RE = /^(\d{1,3}\.){3}\d{1,3}$/;

export function looksLikeUrl(input: string): boolean {
  const s = input.trim();
  if (!s || /\s/.test(s)) return false;
  if (/^https?:\/\//i.test(s)) return true;
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/.*)?$/i.test(s);
}

export function extractUrlsFromText(text: string): string[] {
  const matches = text.match(URL_IN_TEXT_RE) || [];
  return Array.from(
    new Set(
      matches
        .map((m) => m.replace(/[),.;!?]+$/, ""))
        .filter((m) => m.includes(".") && !/^\d+\.\d+$/.test(m)),
    ),
  );
}

function parseHostAndPath(raw: string): { protocol: string; host: string; path: string; full: string } | null {
  const trimmed = raw.trim();
  const hasScheme = /^https?:\/\//i.test(trimmed);
  const full = hasScheme ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(full);
    return {
      protocol: hasScheme ? parsed.protocol.toLowerCase() : "unknown:",
      host: parsed.hostname.toLowerCase(),
      path: `${parsed.pathname}${parsed.search}`.toLowerCase(),
      full,
    };
  } catch {
    return null;
  }
}

function hostMatchesRoot(host: string, root: string): boolean {
  return host === root || host.endsWith(`.${root}`);
}

export function analyzeUrlOffline(rawUrl: string): OfflineVerdict {
  const parsed = parseHostAndPath(rawUrl);
  if (!parsed) {
    return {
      riskLevel: "medium",
      riskScore: 45,
      verifiedSafe: false,
      reasons: ["Malformed URL format — verify carefully before opening."],
      engine: "offline",
    };
  }

  const { protocol, host, path, full } = parsed;
  let score = 0;
  const reasons: string[] = [];

  // 1. Check direct malware/APK download link first (even on otherwise plain hosts)
  if (MALWARE_DOWNLOAD_RE.test(path)) {
    score += 75;
    reasons.push("Direct executable/APK installer download link — high malware/sideloading risk.");
  }

  // 2. Check verified Official Rwanda Institution domain
  const official = OFFICIAL_RWANDA_DIRECTORY.find((entry) =>
    entry.domains.some((d) => hostMatchesRoot(host, d)),
  );
  if (official && protocol !== "http:" && score === 0) {
    return {
      riskLevel: "low",
      riskScore: 0,
      verifiedSafe: true,
      reasons: [`Verified official domain for ${official.name} (${host}).`],
      engine: "offline",
    };
  }

  // 3. Check well-known trusted global root
  const trustedGlobal = TRUSTED_GLOBAL_ROOTS.some((r) => hostMatchesRoot(host, r));
  if (trustedGlobal && protocol !== "http:" && score === 0) {
    return {
      riskLevel: "low",
      riskScore: 0,
      verifiedSafe: true,
      reasons: [`Recognized trusted domain (${host}) over HTTPS.`],
      engine: "offline",
    };
  }

  if (protocol === "http:") {
    score += 35;
    reasons.push("Unencrypted HTTP link (no HTTPS lock) — traffic and passwords can be intercepted.");
  }

  if (RAW_IP_HOST_RE.test(host)) {
    score += 70;
    reasons.push(`Uses raw IP address (${host}) instead of a registered domain — strong phishing/malware indicator.`);
  }

  if (full.includes("@")) {
    score += 75;
    reasons.push("Contains '@' credential-masking trick used to disguise the real destination host.");
  }

  if (host.includes("xn--")) {
    score += 65;
    reasons.push("Contains punycode (xn--) characters often used in lookalike domain spoofing.");
  }

  if (URL_SHORTENERS.has(host)) {
    score += 45;
    reasons.push(`Shortened URL (${host}) hides the real destination — expand before trusting.`);
  }

  const tld = host.split(".").pop() || "";
  if (HIGH_RISK_TLDS.has(tld)) {
    score += 50;
    reasons.push(`Hosted on high-abuse domain extension (.${tld}) frequently used by phishing and malware sites.`);
  }

  for (const brand of IMPERSONATED_BRANDS) {
    if (host.includes(brand.keyword) && !brand.officialRoots.some((r) => hostMatchesRoot(host, r))) {
      score += 65;
      reasons.push(`Suspiciously references ${brand.label} on non-official domain (${host}).`);
      break;
    }
  }

  // Hyphenated phishing domains (e.g. secure-verify-account-login.com)
  const hyphenCount = (host.match(/-/g) || []).length;
  if (hyphenCount >= 3) {
    score += 25;
    reasons.push(`Domain (${host}) uses excessive hyphens — common phishing lookalike structure.`);
  }

  const subdomainCount = host.split(".").length - 2;
  if (subdomainCount >= 3) {
    score += 25;
    reasons.push("Excessive nested subdomains — common phishing URL structure.");
  }

  // Phishing lure keywords in host or path (works even on .com/.net!)
  const lureMatches = Array.from(new Set((`${host}${path}`.match(LURE_TOKENS_RE) || []).map((m) => m.toLowerCase())));
  if (lureMatches.length >= 2) {
    score += 45;
    reasons.push(`Contains multiple phishing/credential lure keywords (${lureMatches.slice(0, 4).join(", ")}).`);
  } else if (lureMatches.length === 1) {
    score += 25;
    reasons.push(`Contains sensitive lure keyword ("${lureMatches[0]}") on an unverified domain.`);
  }

  const capped = Math.min(100, score);

  if (capped >= 60) {
    return {
      riskLevel: "high",
      riskScore: capped,
      verifiedSafe: false,
      reasons,
      engine: "offline",
    };
  }
  if (capped >= 25) {
    return {
      riskLevel: "medium",
      riskScore: capped,
      verifiedSafe: false,
      reasons,
      engine: "offline",
    };
  }

  // HONEST RESULT: Unknown domain with no red flags is UNVERIFIED, never fake GREEN "SAFE"!
  return {
    riskLevel: "unverified",
    riskScore: 15,
    verifiedSafe: false,
    reasons: [
      `"${host}" is NOT in the verified official directory. No obvious phishing patterns were matched offline — proceed with caution and never enter MoMo PINs or bank passwords unless you trust this site.`,
    ],
    engine: "offline",
  };
}

export function lookupOfficialSenderOffline(query: string): {
  verified: boolean;
  entry?: OfficialEntry;
  message: string;
} {
  const q = query.trim().toLowerCase();
  const match = OFFICIAL_RWANDA_DIRECTORY.find(
    (e) =>
      e.name.toLowerCase().includes(q) ||
      e.domains.some((d) => d === q || q.endsWith(`.${d}`) || d.includes(q)) ||
      e.shortcodes.some((s) => s.toLowerCase() === q),
  );
  if (match) {
    return {
      verified: true,
      entry: match,
      message: `Verified Official (${match.category}): ${match.name} · Official domains: ${match.domains.join(", ")}${
        match.shortcodes.length ? ` · Shortcodes: ${match.shortcodes.join(", ")}` : ""
      }.`,
    };
  }
  return {
    verified: false,
    message: `"${query}" is NOT in the verified Rwanda institution registry. Do not share PINs or send money until verified.`,
  };
}

export function analyzeMobileMessageOffline(text: string): OfflineVerdict {
  const cleaned = text.trim();
  if (!cleaned) {
    return {
      riskLevel: "unverified",
      riskScore: 0,
      reasons: ["Paste an SMS or WhatsApp message first to analyze it."],
      engine: "offline",
    };
  }

  let score = 0;
  const reasons: string[] = [];

  if (PIN_REQUEST_RE.test(cleaned)) {
    score += 45;
    reasons.push("Message requests a PIN, OTP, or secret code — legitimate institutions never ask for this.");
  }
  if (URGENCY_RE.test(cleaned)) {
    score += 30;
    reasons.push("Uses high-pressure urgency, prize lure, or fake account-suspension language.");
  }

  // Extract and inspect any embedded URLs (even without http://)
  const urls = extractUrlsFromText(cleaned);
  for (const u of urls.slice(0, 3)) {
    const urlRes = analyzeUrlOffline(u);
    if (urlRes.riskScore >= 25) {
      score += urlRes.riskScore;
      reasons.push(`Embedded link (${u}): ${urlRes.reasons[0]}`);
    }
  }

  const capped = Math.min(100, score);
  const riskLevel: OfflineVerdict["riskLevel"] =
    capped >= 60 ? "high" : capped >= 25 ? "medium" : "low";

  return {
    riskLevel,
    riskScore: capped,
    reasons: reasons.length > 0 ? reasons : ["No obvious scam markers detected in this message."],
    engine: "offline",
  };
}

export function checkUssdSafetyOffline(code: string): OfflineVerdict {
  const cleaned = code.replace(/\s+/g, "");
  if (!cleaned) {
    return {
      riskLevel: "unverified",
      riskScore: 0,
      reasons: ["Enter a USSD code (e.g. *182# or *21*...) first."],
      engine: "offline",
    };
  }
  if (CALL_FORWARD_USSD_RE.test(cleaned)) {
    return {
      riskLevel: "high",
      riskScore: 95,
      reasons: [
        "Dangerous call/SMS forwarding USSD code (*21*/*61*/*62*/*67*) — scammers use this to steal bank/MoMo OTP codes. Dial ##002# to cancel forwarding.",
      ],
      engine: "offline",
    };
  }
  if (cleaned === "##002#") {
    return {
      riskLevel: "low",
      riskScore: 0,
      verifiedSafe: true,
      reasons: ["Safe standard GSM code — cancels all active call and SMS forwarding."],
      engine: "offline",
    };
  }
  if (cleaned === "*182#" || cleaned === "*500#" || cleaned === "*131#" || cleaned === "*909#" || cleaned === "*334#") {
    return {
      riskLevel: "low",
      riskScore: 0,
      verifiedSafe: true,
      reasons: ["Recognized official Rwanda telecom/Mobile Money/bank root USSD menu."],
      engine: "offline",
    };
  }
  if (cleaned.startsWith("*182*") && cleaned.length > 14) {
    return {
      riskLevel: "medium",
      riskScore: 55,
      reasons: [
        "Pre-filled MoMo USSD string — verify the recipient name and amount on screen before entering your PIN.",
      ],
      engine: "offline",
    };
  }
  return {
    riskLevel: "unverified",
    riskScore: 15,
    reasons: [`Unrecognized USSD code (${cleaned}) — confirm with your official bank or telecom provider before dialing.`],
    engine: "offline",
  };
}
