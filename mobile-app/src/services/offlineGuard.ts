/**
 * Offline <5ms Mobile Money Scam, Phishing Link & USSD Safety Classifier (Wave 6).
 * Runs 100% on-device with zero PII transmission.
 */

export interface OfflineVerdict {
  riskLevel: "low" | "medium" | "high";
  riskScore: number;
  reasons: string[];
}

const PIN_REQUEST_RE = /\b(pin|otp|password|momo\s*pin|code\s*y'ibanga|umubare\s*w'ibanga)\b/i;
const URGENCY_RE =
  /\b(urgent|blocked|suspended|verify\s*now|won\s*prize|reversal|refund|byihutirwa|konti\s*yawe\s*yafunzwe)\b/i;
const RISKY_LINK_RE = /https?:\/\/[^\s]+\.(xyz|top|click|gq|tk|ml|cf|buzz)\b/i;
const CALL_FORWARD_USSD_RE = /^\*(21|61|62|67)\*/;

export function analyzeMobileMessageOffline(text: string): OfflineVerdict {
  const cleaned = text.trim();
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
  if (RISKY_LINK_RE.test(cleaned)) {
    score += 55;
    reasons.push("Contains a link on a high-risk phishing domain extension.");
  }

  const capped = Math.min(100, score);
  const riskLevel: OfflineVerdict["riskLevel"] =
    capped >= 70 ? "high" : capped >= 35 ? "medium" : "low";

  return {
    riskLevel,
    riskScore: capped,
    reasons: reasons.length > 0 ? reasons : ["No obvious offline scam markers detected."],
  };
}

export function checkUssdSafetyOffline(code: string): OfflineVerdict {
  const cleaned = code.replace(/\s+/g, "");
  if (CALL_FORWARD_USSD_RE.test(cleaned)) {
    return {
      riskLevel: "high",
      riskScore: 95,
      reasons: [
        "Dangerous call/SMS forwarding USSD code (*21*/*61*/*62*/*67*) — scammers use this to steal bank/MoMo OTP codes.",
      ],
    };
  }
  if (cleaned === "*182#" || cleaned === "*500#" || cleaned === "*131#") {
    return {
      riskLevel: "low",
      riskScore: 0,
      reasons: ["Recognized standard Rwanda telecom/Mobile Money root USSD menu."],
    };
  }
  if (cleaned.startsWith("*182*") && cleaned.length > 14) {
    return {
      riskLevel: "medium",
      riskScore: 55,
      reasons: [
        "Pre-filled MoMo USSD string — verify the recipient name and amount on screen before entering your PIN.",
      ],
    };
  }
  return {
    riskLevel: "low",
    riskScore: 10,
    reasons: ["Unrecognized USSD code — confirm with your official bank or telecom provider before dialing."],
  };
}
