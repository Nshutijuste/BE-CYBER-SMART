import guidedFlowsRaw from "./guided_flows.json";
import { Lang } from "../i18n/translations";

export interface OfflineFlowStep {
  id: string;
  title: string;
  instruction: string;
  warning?: string | null;
}

export interface OfflineGuidedFlow {
  category: string;
  urgency: string;
  title: string;
  summary: string;
  steps: OfflineFlowStep[];
}

export interface BundledAlertItem {
  id: string;
  title: string;
  category: string;
  severity: "high" | "medium" | "low";
  language: Lang;
  summary: string;
  indicators: string[];
}

type RawFlowsMap = Record<
  string,
  {
    urgency: string;
    en: { title: string; summary: string; steps: OfflineFlowStep[] };
    rw: { title: string; summary: string; steps: OfflineFlowStep[] };
    fr: { title: string; summary: string; steps: OfflineFlowStep[] };
  }
>;

const GUIDED_FLOWS = guidedFlowsRaw as RawFlowsMap;

/**
 * 100% On-Device Attack Classifier (EN / RW / FR) — zero server/cable required.
 */
export function classifyAttackOffline(message: string): string {
  const m = message.toLowerCase();
  if (
    /(momo|mobile money|airtel money|\*182\*|\*500\*|reversal|wrong transfer|amafaranga|pin|refund|ubutekamanyi|transfert)/i.test(
      m,
    )
  ) {
    return "mobile_money_scam";
  }
  if (
    /(sim swap|no service|whatsapp|6-digit|6 digit|otp|verification code|hacked|hijack|konti|compte pirat)/i.test(
      m,
    )
  ) {
    return "account_hijack";
  }
  if (
    /(http:\/\/|https:\/\/|\.xyz|\.top|\.online|link|website|clicked|irembo|fake bank|phishing|url|lien)/i.test(
      m,
    )
  ) {
    return "phishing_link";
  }
  if (
    /(blackmail|extort|threat|nude|video|impersonat|relative|boss|police|iterabwoba|chantage)/i.test(
      m,
    )
  ) {
    return "extortion_or_impersonation";
  }
  return "mobile_money_scam";
}

export function getOfflineGuidedFlow(category: string, lang: Lang): OfflineGuidedFlow {
  const entry = GUIDED_FLOWS[category] || GUIDED_FLOWS.mobile_money_scam;
  const localized = entry[lang] || entry.en;
  return {
    category,
    urgency: entry.urgency || "high",
    title: localized.title,
    summary: localized.summary,
    steps: localized.steps || [],
  };
}

const BUNDLED_ALERTS: Record<Lang, BundledAlertItem[]> = {
  en: [
    {
      id: "offline-momo-reversal",
      title: "Fake MoMo Wrong-Transfer & Reversal Calls",
      category: "mobile_money_scam",
      severity: "high",
      language: "en",
      summary:
        "Scammers send a fake SMS claiming money was sent to your MoMo by mistake, then call asking you to dial a USSD code or send a refund. Always verify your real balance via *182# first.",
      indicators: ["Fake reversal SMS", "*182* refund lure", "Never share MoMo PIN"],
    },
    {
      id: "offline-lookalike-links",
      title: "Lookalike MTN / Irembo / BK Phishing Domains",
      category: "phishing_link",
      severity: "high",
      language: "en",
      summary:
        "Fraudulent domains impersonating MTN MoMo, Bank of Kigali, and Irembo ask users to enter OTP codes or PINs. Only trust official domains like mtn.co.rw, irembo.gov.rw, and bk.rw.",
      indicators: ["mtn-momo-verify.xyz", "irembo-gov-rw.top", "Shortened SMS links"],
    },
    {
      id: "offline-whatsapp-otp",
      title: "WhatsApp 6-Digit Verification Code Hijack",
      category: "account_hijack",
      severity: "medium",
      language: "en",
      summary:
        "Attackers posing as friends or community admins ask you to forward a 6-digit SMS code. Enable Two-Step Verification inside WhatsApp Settings -> Account.",
      indicators: ["6-digit SMS OTP request", "Hijacked friend account"],
    },
    {
      id: "offline-ussd-forwarding",
      title: "Call/SMS Forwarding USSD Trap (*21* / *67*)",
      category: "account_hijack",
      severity: "high",
      language: "en",
      summary:
        "Never dial codes starting with *21*, *61*, *62*, or *67* sent by strangers — they forward your bank and MoMo OTP calls/SMS directly to an attacker's phone. Dial ##002# to cancel all forwarding.",
      indicators: ["*21* forwarding", "Cancel with ##002#"],
    },
  ],
  rw: [
    {
      id: "offline-momo-reversal-rw",
      title: "Ubutekamanyi bwa SMS y'amafaranga yayobye kuri MoMo",
      category: "mobile_money_scam",
      severity: "high",
      language: "rw",
      summary:
        "Abatekamanyi bohereza SMS mpimbano ivuga ko bakwoherereje amafaranga bibeshye, bakaguhamagara bagusaba gusubiza. Banza urebe amafaranga nyayo ukanda *182#.",
      indicators: ["SMS mpimbano", "Ntutange PIN yawe"],
    },
    {
      id: "offline-lookalike-links-rw",
      title: "Imiyoboro mpimbano yiyitirira MTN, BK na Irembo",
      category: "phishing_link",
      severity: "high",
      language: "rw",
      summary:
        "Imbuga mpimbano zisaba PIN cyangwa OTP. Koresha gusa imbuga zemewe: mtn.co.rw, irembo.gov.rw, na bk.rw.",
      indicators: ["mtn-momo-verify.xyz", "irembo-gov-rw.top"],
    },
    {
      id: "offline-whatsapp-otp-rw",
      title: "Kwiba konti ya WhatsApp ukoresheje kode y'imibare 6",
      category: "account_hijack",
      severity: "medium",
      language: "rw",
      summary:
        "Ntugasangize umuntu uwo ari we wese kode y'imibare 6 woherejwe muri SMS. Fungura Two-Step Verification muri WhatsApp Settings.",
      indicators: ["Kode y'imibare 6", "Two-Step Verification"],
    },
  ],
  fr: [
    {
      id: "offline-momo-reversal-fr",
      title: "Faux SMS de transfert MoMo par erreur",
      category: "mobile_money_scam",
      severity: "high",
      language: "fr",
      summary:
        "Des escrocs envoient un faux SMS prétendant un transfert par erreur et demandent un remboursement. Vérifiez toujours votre vrai solde via *182#.",
      indicators: ["Faux SMS de remboursement", "Ne partagez jamais votre PIN"],
    },
    {
      id: "offline-lookalike-links-fr",
      title: "Faux sites imitant MTN, BK et Irembo",
      category: "phishing_link",
      severity: "high",
      language: "fr",
      summary:
        "Des sites frauduleux demandent vos codes OTP ou PIN. Utilisez uniquement mtn.co.rw, irembo.gov.rw et bk.rw.",
      indicators: ["mtn-momo-verify.xyz", "irembo-gov-rw.top"],
    },
    {
      id: "offline-whatsapp-otp-fr",
      title: "Piratage WhatsApp par code SMS à 6 chiffres",
      category: "account_hijack",
      severity: "medium",
      language: "fr",
      summary:
        "Ne transférez jamais un code SMS à 6 chiffres. Activez la vérification en deux étapes dans WhatsApp.",
      indicators: ["Code OTP à 6 chiffres", "Vérification en deux étapes"],
    },
  ],
};

export function getOfflineAlerts(lang: Lang): BundledAlertItem[] {
  return BUNDLED_ALERTS[lang] || BUNDLED_ALERTS.en;
}
