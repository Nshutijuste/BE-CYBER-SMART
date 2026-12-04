"""Interactive multilingual (EN/RW/FR) scam-spotting drills."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class ScamDrill:
    id: str
    category: str
    channel: str
    is_scam: bool
    title: dict[str, str]
    prompt: dict[str, str]
    explanation: dict[str, str]
    key_clue: dict[str, str]


_DRILLS: tuple[ScamDrill, ...] = (
    ScamDrill(
        id="drill-momo-reversal",
        category="mobile_money_scam",
        channel="sms",
        is_scam=True,
        title={
            "en": "Wrong MoMo transfer refund",
            "rw": "Gusubiza amafaranga ya MoMo yibeshye",
            "fr": "Remboursement MoMo par erreur",
        },
        prompt={
            "en": "You receive an SMS: 'You received 45,000 RWF from 0788000111'. Seconds later, a caller begs you to refund it quickly before 5pm.",
            "rw": "Wakiriye SMS ivuga ko wakiriye 45,000 RWF, nyuma gato uwaguhamagaye akakubwira ko yibeshye ngo uyasubize byihuse.",
            "fr": "Vous recevez un SMS indiquant 45 000 RWF reçus, puis un appel urgent demandant de rembourser avant 17h.",
        },
        explanation={
            "en": "This is a classic fake-SMS reversal scam. Always dial *182# yourself to check your real MoMo balance before returning anything.",
            "rw": "Ubu ni ubutekamutwe bwa SMS y'ikinyoma. Banza ukande *182# urebe niba amafaranga yageze kuri konti yawe koko.",
            "fr": "C'est une arnaque classique par faux SMS. Composez *182# vous-même pour vérifier votre vrai solde.",
        },
        key_clue={
            "en": "Never trust an SMS alone—check real balance via *182#.",
            "rw": "Ntukizere SMS gusa—genzura kuri *182#.",
            "fr": "Ne vous fiez jamais au seul SMS—vérifiez via *182#.",
        },
    ),
    ScamDrill(
        id="drill-irembo-lookalike",
        category="phishing_link",
        channel="sms",
        is_scam=True,
        title={
            "en": "Irembo renewal link",
            "rw": "Link yo kuvugurura Irembo",
            "fr": "Lien de renouvellement Irembo",
        },
        prompt={
            "en": "SMS says: 'Your Irembo ID profile is locked. Verify within 2 hours at http://irembo-gov-rw.top/kyc'.",
            "rw": "SMS ivuga iti: 'Konti yawe ya Irembo yafunzwe. Emeza mu masaha 2 kuri http://irembo-gov-rw.top/kyc'.",
            "fr": "Un SMS dit : 'Votre profil Irembo est bloqué. Vérifiez sous 2h sur http://irembo-gov-rw.top/kyc'.",
        },
        explanation={
            "en": "Scam! Official Irembo uses https://irembo.gov.rw, never '.top' or plain HTTP.",
            "rw": "Ni ubutekamutwe! Irembo nyayo ikoresha https://irembo.gov.rw gusa, si '.top'.",
            "fr": "Arnaque ! Le vrai site Irembo est https://irembo.gov.rw, jamais '.top' ni HTTP simple.",
        },
        key_clue={
            "en": "Lookalike domain 'irembo-gov-rw.top' instead of 'irembo.gov.rw'.",
            "rw": "Urubuga rwiganwe 'irembo-gov-rw.top' aho kuba 'irembo.gov.rw'.",
            "fr": "Domaine imité 'irembo-gov-rw.top' au lieu de 'irembo.gov.rw'.",
        },
    ),
    ScamDrill(
        id="drill-whatsapp-otp",
        category="account_hijack",
        channel="whatsapp",
        is_scam=True,
        title={
            "en": "Friend asks for 6-digit code",
            "rw": "Inshuti igusabye kode y'imibare 6",
            "fr": "Un ami demande un code à 6 chiffres",
        },
        prompt={
            "en": "Your friend's WhatsApp messages: 'Hey, I accidentally sent my 6-digit login code to your SMS, please forward it to me!'",
            "rw": "Konti ya WhatsApp y'inshuti yawe irakwandikiye iti: 'Nohereje kode yanjye y'imibare 6 kuri SMS yawe mu ikosa, nyohereza!'",
            "fr": "Le WhatsApp d'un ami écrit : 'J'ai envoyé par erreur mon code à 6 chiffres sur ton SMS, transfère-le-moi !'",
        },
        explanation={
            "en": "Scam! That 6-digit code is for YOUR WhatsApp account. Forwarding it lets an attacker hijack your number.",
            "rw": "Ni ubutekamutwe! Iyo mibare 6 ni iy'umutekano wa WhatsApp YAWE. Uyitanze bakwiba konti.",
            "fr": "Arnaque ! Ce code protège VOTRE compte WhatsApp. Le partager permet de pirater votre numéro.",
        },
        key_clue={
            "en": "Never forward any 6-digit verification code.",
            "rw": "Ntugatange kode y'imibare 6 yoherejwe kuri SMS.",
            "fr": "Ne transférez jamais un code de vérification à 6 chiffres.",
        },
    ),
    ScamDrill(
        id="drill-official-bk",
        category="safe_or_general",
        channel="app",
        is_scam=False,
        title={
            "en": "Official bank app notice",
            "rw": "Itangazo ry'ikigo cyemewe",
            "fr": "Notification officielle de la banque",
        },
        prompt={
            "en": "A notice says: 'View your monthly statement anytime inside the official BK App or https://bk.rw. We never ask for your PIN by SMS.'",
            "rw": "Itangazo rivuga riti: 'Reba amakuru ya konti yawe muri porogaramu yemewe ya BK cyangwa kuri https://bk.rw. Ntidusaba PIN kuri SMS.'",
            "fr": "Un message indique : 'Consultez votre relevé dans l'application officielle BK ou sur https://bk.rw. Nous ne demandons jamais votre PIN.'",
        },
        explanation={
            "en": "Safe! It directs you to the official domain (bk.rw), creates no artificial panic, and never asks for a PIN or OTP.",
            "rw": "Ni ukuri! Ikohereza ku rubuga rwemewe (bk.rw), nta gikuba itera, kandi ntishaka PIN.",
            "fr": "Sûr ! Le message renvoie vers le domaine officiel bk.rw sans urgence ni demande de PIN.",
        },
        key_clue={
            "en": "Official HTTPS domain + no PIN/OTP request + no panic.",
            "rw": "Urubuga rwemewe rwa HTTPS + nta gusaba PIN.",
            "fr": "Domaine officiel HTTPS + aucune demande de PIN.",
        },
    ),
    ScamDrill(
        id="drill-voice-relative",
        category="extortion_or_impersonation",
        channel="call",
        is_scam=True,
        title={
            "en": "Unknown number voice-note emergency",
            "rw": "Nimero itazwi isaba ubufasha bwihutirwa",
            "fr": "Appel urgent depuis un numéro inconnu",
        },
        prompt={
            "en": "An unknown number sends a short voice note sounding like your cousin: 'My phone is dead, I can't talk, send 80,000 RWF MoMo now!'",
            "rw": "Nimero itazwi yohereje ijwi rimeze nk'iry'umuvandimwe: 'Telefone yanjye yazimye, sinshobora kuvuga, ohereza 80,000 RWF ako kanya!'",
            "fr": "Un numéro inconnu envoie un vocal ressemblant à un proche : 'Mon téléphone est cassé, je ne peux pas parler, envoie 80 000 RWF vite !'",
        },
        explanation={
            "en": "High scam risk! Scammers can spoof or clone voices. Always hang up and call your cousin's real saved number first.",
            "rw": "Hari ibyago bikomeye! Abatekamutwe bashobora kwigana ijwi. Banza uhamagare nimero usanzwe uzi y'uwo muvandimwe.",
            "fr": "Risque élevé ! Les voix peuvent être imitées. Raccrochez et appelez le vrai numéro enregistré.",
        },
        key_clue={
            "en": "'Can't talk' + unknown number + urgent money transfer.",
            "rw": "'Sinshobora kuvuga' + nimero nshya + gusaba amafaranga ako kanya.",
            "fr": "'Je ne peux pas parler' + numéro inconnu + transfert urgent.",
        },
    ),
)


def list_drills(*, language: str = "en") -> list[dict]:
    lang = language if language in {"en", "rw", "fr"} else "en"
    return [
        {
            "id": d.id,
            "category": d.category,
            "channel": d.channel,
            "title": d.title[lang],
            "prompt": d.prompt[lang],
        }
        for d in _DRILLS
    ]


def grade_drill_answer(drill_id: str, *, selected_scam: bool, language: str = "en") -> dict | None:
    lang = language if language in {"en", "rw", "fr"} else "en"
    for d in _DRILLS:
        if d.id == drill_id:
            return {
                "id": d.id,
                "correct": selected_scam == d.is_scam,
                "is_scam": d.is_scam,
                "explanation": d.explanation[lang],
                "key_clue": d.key_clue[lang],
            }
    return None
