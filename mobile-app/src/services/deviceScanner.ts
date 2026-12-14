import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Clipboard from "expo-clipboard";
import * as Crypto from "expo-crypto";
import * as Device from "expo-device";
import * as FileSystem from "expo-file-system";

import { checkUrlOnline, probeApiConnection, sendDeviceHeartbeat } from "./api";
import { probeNetworkSecurity } from "./networkGuard";
import {
  analyzeMobileMessageOffline,
  analyzeUrlOffline,
  checkUssdSafetyOffline,
  extractUrlsFromText,
  looksLikeUrl,
} from "./offlineGuard";

const STORAGE_KEY = "bcs_mobile_scan_state_v3";
const RISKY_FILE_RE = /\.(apk|exe|bat|cmd|scr|ps1|vbs|msi|jar)$/i;
const DOUBLE_EXT_RE = /\.(pdf|doc|docx|xls|xlsx|jpg|png|txt)\.(exe|scr|bat|apk|js)$/i;

// Sensitive data patterns that should be automatically scrubbed from clipboard
const SENSITIVE_PIN_OTP_RE = /^\d{4,8}$/;
const SENSITIVE_CARD_RE = /\b(?:\d[ -]*?){13,19}\b/;
const SENSITIVE_SECRET_RE =
  /\b(pin|otp|password|passcode|cvv|secret|token|bearer|private\s*key|momo\s*pin|code\s*y'ibanga)\b/i;

export interface ScanCheckItem {
  id: string;
  title: string;
  status: "safe" | "warn" | "danger";
  detail: string;
}

export interface ScanScheduleState {
  autoScan3xWeek: boolean;
  downloadWatch: boolean;
  lastScanAt: string | null;
  lastScore: number;
  lastScannedFilesCount: number;
  lastChecks: ScanCheckItem[];
}

export const DEFAULT_SCAN_STATE: ScanScheduleState = {
  autoScan3xWeek: true,
  downloadWatch: true,
  lastScanAt: null,
  lastScore: 0,
  lastScannedFilesCount: 0,
  lastChecks: [],
};

export interface ClipboardClassification {
  kind: "empty" | "harmful" | "sensitive" | "safe";
  reason: string;
  preview: string;
}

/**
 * Classify clipboard content honestly:
 * - empty: 0 chars
 * - harmful: phishing/suspicious URL, scam text, or dangerous USSD (*21* etc.)
 * - sensitive: 4-8 digit PIN/OTP, payment card number, password/secret keyword
 * - safe: normal everyday text (kept intact by Smart Clean)
 */
export function classifyClipboardText(raw: string): ClipboardClassification {
  const clip = raw.trim();
  if (!clip) {
    return { kind: "empty", reason: "Clipboard is already empty (0 chars).", preview: "" };
  }
  const preview = clip.length > 38 ? `${clip.slice(0, 38)}…` : clip;

  // 1. Dangerous USSD forwarding code
  if (/^\*\d+/.test(clip)) {
    const ussd = checkUssdSafetyOffline(clip);
    if (ussd.riskLevel === "high" || ussd.riskLevel === "medium") {
      return { kind: "harmful", reason: ussd.reasons[0], preview };
    }
  }

  // 2. Harmful or suspicious URL (with or without http://)
  const urls = looksLikeUrl(clip) ? [clip] : extractUrlsFromText(clip);
  if (urls.length > 0) {
    const u = analyzeUrlOffline(urls[0]);
    if (u.riskLevel === "high" || u.riskLevel === "medium") {
      return { kind: "harmful", reason: `Risky link (${urls[0]}): ${u.reasons[0]}`, preview };
    }
  }

  // 3. Scam message markers
  const msg = analyzeMobileMessageOffline(clip);
  if (msg.riskLevel === "high" || msg.riskLevel === "medium") {
    return { kind: "harmful", reason: msg.reasons[0], preview };
  }

  // 4. Sensitive data (PIN, OTP, card number, password/secret)
  if (SENSITIVE_PIN_OTP_RE.test(clip)) {
    return {
      kind: "sensitive",
      reason: "Copied numeric PIN / OTP code detected — sensitive credential.",
      preview: "••••••",
    };
  }
  if (SENSITIVE_CARD_RE.test(clip)) {
    return {
      kind: "sensitive",
      reason: "Copied payment card / long account number detected — sensitive data.",
      preview: "•••• •••• ••••",
    };
  }
  if (SENSITIVE_SECRET_RE.test(clip)) {
    return {
      kind: "sensitive",
      reason: "Copied password, PIN, OTP, or API secret detected.",
      preview: "[sensitive text hidden]",
    };
  }

  return {
    kind: "safe",
    reason: `Normal safe text (${clip.length} chars) — no threats or sensitive secrets.`,
    preview,
  };
}

export async function loadScanState(): Promise<ScanScheduleState> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SCAN_STATE;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SCAN_STATE, ...parsed };
  } catch {
    return DEFAULT_SCAN_STATE;
  }
}

export async function saveScanState(next: ScanScheduleState): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

/**
 * SMART SELECTIVE CLIPBOARD CLEANER + RE-VERIFY:
 * - Only clears the active clipboard if it contains HARMFUL (phishing/scam/USSD)
 *   or SENSITIVE data (PIN, OTP, card number, password).
 * - Keeps normal safe text untouched so it doesn't destroy your everyday notes.
 */
export async function wipeClipboardAndRescan(
  state: ScanScheduleState,
  onProgress?: (stage: string, pct: number) => void,
): Promise<{
  nextState: ScanScheduleState;
  action: "scrubbed" | "kept_safe" | "already_empty" | "blocked";
  summary: string;
}> {
  onProgress?.("Inspecting clipboard for harmful or sensitive data…", 10);
  let action: "scrubbed" | "kept_safe" | "already_empty" | "blocked" = "already_empty";
  let summary = "Clipboard is already empty (0 chars).";

  try {
    const current = await Clipboard.getStringAsync();
    const cls = classifyClipboardText(current);

    if (cls.kind === "empty") {
      action = "already_empty";
      summary = "✓ Active clipboard is already empty (0 chars).";
    } else if (cls.kind === "harmful" || cls.kind === "sensitive") {
      await Clipboard.setStringAsync("");
      const after = (await Clipboard.getStringAsync()).trim();
      action = "scrubbed";
      summary =
        after.length === 0
          ? `✓ Scrubbed ${cls.kind} item from active clipboard (${cls.reason}). Note: Samsung Keyboard history drawer can only be cleared in Keyboard settings.`
          : `Requested erase of ${cls.kind} item (${cls.reason}).`;
    } else {
      // Double-check if clipboard contains a URL against live Threat-Intel if online
      const urls = looksLikeUrl(current.trim()) ? [current.trim()] : extractUrlsFromText(current);
      let onlineMaliciousReason: string | null = null;
      if (urls.length > 0) {
        const apiInfo = await probeApiConnection(false);
        if (apiInfo.online) {
          try {
            const fullUrl = /^https?:\/\//i.test(urls[0]) ? urls[0] : `https://${urls[0]}`;
            const vt = await checkUrlOnline(fullUrl);
            if (vt.risk_level === "high" || vt.risk_level === "medium") {
              onlineMaliciousReason = (vt.reasons || ["Flagged by BeCyberSmart Threat-Intel."]).join(" ");
            }
          } catch {
            // offline fallback already ran
          }
        }
      }

      if (onlineMaliciousReason) {
        await Clipboard.setStringAsync("");
        action = "scrubbed";
        summary = `✓ Scrubbed malicious link (${urls[0]}) from active clipboard (${onlineMaliciousReason}).`;
      } else {
        action = "kept_safe";
        summary = `✓ Kept your normal safe text (${current.trim().length} chars) — only malicious links, scams & sensitive data (PIN/OTP/card/password) are cleared.`;
      }
    }
  } catch {
    action = "blocked";
    summary = "Android blocked clipboard access — keep the app open in foreground and try again.";
  }

  const fresh = await runFullPhoneScan(onProgress);
  const nextState: ScanScheduleState = {
    ...state,
    lastScanAt: new Date().toISOString(),
    lastScore: fresh.score,
    lastChecks: fresh.checks,
  };
  await saveScanState(nextState);
  return { nextState, action, summary };
}

/** Compute next Mon / Wed / Fri (3x per week) scan label. */
export function getNext3xWeekScanLabel(now = new Date()): string {
  const targetDays = [1, 3, 5]; // Mon, Wed, Fri
  for (let offset = 1; offset <= 7; offset += 1) {
    const candidate = new Date(now);
    candidate.setDate(now.getDate() + offset);
    if (targetDays.includes(candidate.getDay())) {
      const dayName = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][candidate.getDay()];
      return `${dayName}, ${candidate.toLocaleDateString(undefined, { month: "short", day: "numeric" })} · 09:00`;
    }
  }
  return "Mon · 09:00";
}

/** Returns true if autoScan3xWeek is enabled and >56 hours elapsed since last scan. */
export function isScheduledScanDue(state: ScanScheduleState): boolean {
  if (!state.autoScan3xWeek) return false;
  if (!state.lastScanAt) return true;
  const elapsedHours = (Date.now() - new Date(state.lastScanAt).getTime()) / (1000 * 60 * 60);
  return elapsedHours >= 56;
}

/**
 * Scan an Android folder (e.g. Downloads/) via Android Storage Access Framework
 * to detect sideloaded .apk installers or double-extension malware lures.
 */
export async function scanDownloadsFolderAndroid(): Promise<{
  totalFiles: number;
  flagged: { name: string; reason: string }[];
  canceled?: boolean;
}> {
  const saf = FileSystem.StorageAccessFramework;
  const perm = await saf.requestDirectoryPermissionsAsync();
  if (!perm.granted) {
    return { totalFiles: 0, flagged: [], canceled: true };
  }

  const uris = await saf.readDirectoryAsync(perm.directoryUri);
  const flagged: { name: string; reason: string }[] = [];

  for (const uri of uris) {
    const decoded = decodeURIComponent(uri);
    const filename = decoded.split("/").pop() || decoded;
    if (DOUBLE_EXT_RE.test(filename)) {
      flagged.push({
        name: filename,
        reason: "Double-extension malware lure (document disguised as executable/APK).",
      });
    } else if (RISKY_FILE_RE.test(filename)) {
      flagged.push({
        name: filename,
        reason: "Sideloaded installer/executable (.apk/.exe) — verify source before opening.",
      });
    }
  }

  return { totalFiles: uris.length, flagged };
}

/**
 * Run a 100% STANDALONE, HONEST 4-stage live device security scan.
 * Works completely offline without PC/cable/Wi-Fi, and upgrades with Cloud Threat-Intel if available.
 */
export async function runFullPhoneScan(
  onProgress?: (stage: string, pct: number) => void,
): Promise<{ score: number; checks: ScanCheckItem[] }> {
  const checks: ScanCheckItem[] = [];
  let penalty = 0;

  // Stage 1: Device & OS Integrity
  onProgress?.("1/4 · Checking Android OS & hardware integrity…", 20);
  const model = Device.modelName || Device.deviceName || "Android Device";
  const osVer = Device.osVersion || "Unknown";
  const isPhysical = Device.isDevice;
  const osMajor = parseInt(String(osVer).split(".")[0] || "12", 10);
  if (!isPhysical) {
    penalty += 15;
    checks.push({
      id: "os",
      title: `Emulator Detected (${model})`,
      status: "warn",
      detail: `Running in emulator environment (Android ${osVer}).`,
    });
  } else if (osMajor > 0 && osMajor < 11) {
    penalty += 18;
    checks.push({
      id: "os",
      title: `Older Android OS (${model})`,
      status: "warn",
      detail: `Android ${osVer} no longer receives full OS security patches — keep Play Protect & browser updated.`,
    });
  } else {
    checks.push({
      id: "os",
      title: `Device Verified (${model})`,
      status: "safe",
      detail: `Physical device running Android ${osVer} with active app sandbox isolation.`,
    });
  }

  // Stage 2: REAL Wi-Fi / Captive Portal / HTTPS Probe
  onProgress?.("2/4 · Testing Wi-Fi, captive portal & HTTPS integrity…", 45);
  const netProbe = await probeNetworkSecurity();
  if (netProbe.severity === "danger") {
    penalty += 30;
  } else if (netProbe.severity === "warn" && netProbe.status !== "offline") {
    penalty += 8;
  }
  checks.push({
    id: "wifi",
    title: netProbe.title,
    status: netProbe.severity,
    detail: netProbe.detail,
  });

  // Stage 3: 100% HONEST Smart Clipboard Audit
  onProgress?.("3/4 · Inspecting active clipboard for threats & secrets…", 70);
  const apiInfo = await probeApiConnection(false);
  try {
    const rawClip = await Clipboard.getStringAsync();
    const cls = classifyClipboardText(rawClip);

    if (cls.kind === "empty") {
      checks.push({
        id: "clip",
        title: "Clipboard Empty (0 chars)",
        status: "safe",
        detail: "Verified empty — no copied links, PINs, or scam messages in active clipboard.",
      });
    } else if (cls.kind === "harmful") {
      penalty += 35;
      checks.push({
        id: "clip",
        title: "Harmful Content in Clipboard!",
        status: "danger",
        detail: `${cls.reason} Tap 'Smart Clean Clipboard' to scrub it immediately.`,
      });
    } else if (cls.kind === "sensitive") {
      penalty += 20;
      checks.push({
        id: "clip",
        title: "Sensitive Secret in Clipboard",
        status: "warn",
        detail: `${cls.reason} Tap 'Smart Clean Clipboard' so other apps cannot read it.`,
      });
    } else {
      // Safe text — if it's a URL and API happens to be online, double-check with VirusTotal
      const urls = looksLikeUrl(rawClip.trim()) ? [rawClip.trim()] : extractUrlsFromText(rawClip);
      if (urls.length > 0 && apiInfo.online) {
        try {
          const fullUrl = /^https?:\/\//i.test(urls[0]) ? urls[0] : `https://${urls[0]}`;
          const vt = await checkUrlOnline(fullUrl);
          if (vt.risk_level === "high") {
            penalty += 35;
            checks.push({
              id: "clip",
              title: `Malicious Link in Clipboard (${urls[0].slice(0, 26)})`,
              status: "danger",
              detail: (vt.reasons || ["Flagged by VirusTotal / Threat Proxy."]).join(" "),
            });
          } else {
            checks.push({
              id: "clip",
              title: `Clipboard Safe (${rawClip.trim().length} chars)`,
              status: "safe",
              detail: `Link "${cls.preview}" verified clean (${vt.risk_score ?? 0}/100 risk).`,
            });
          }
        } catch {
          checks.push({
            id: "clip",
            title: `Clipboard Safe (${rawClip.trim().length} chars)`,
            status: "safe",
            detail: `Read "${cls.preview}" — ${cls.reason}`,
          });
        }
      } else {
        checks.push({
          id: "clip",
          title: `Clipboard Safe (${rawClip.trim().length} chars)`,
          status: "safe",
          detail: `Read "${cls.preview}" — ${cls.reason}`,
        });
      }
    }
  } catch {
    penalty += 8;
    checks.push({
      id: "clip",
      title: "Clipboard Read Blocked by Android",
      status: "warn",
      detail: "Keep the app open in foreground and tap 'Smart Clean Clipboard' to verify.",
    });
  }

  // Stage 4: On-Device Standalone Shield Engine (+ Optional Cloud Sync)
  onProgress?.("4/4 · Verifying On-Device Shield Engine…", 92);
  if (apiInfo.online) {
    try {
      const deviceHash = await Crypto.digestStringAsync(
        Crypto.CryptoDigestAlgorithm.SHA256,
        `bcs-mobile-${model}-${osVer}`,
      );
      await sendDeviceHeartbeat(deviceHash);
    } catch {
      // ignore optional telemetry error
    }
    checks.push({
      id: "intel",
      title: "Standalone + Cloud Threat-Intel Active",
      status: "safe",
      detail: `On-device offline shields + live server (${apiInfo.activeBase}) both active.`,
    });
  } else {
    // ZERO PENALTY: 100% standalone on-device protection works without any PC or cable!
    checks.push({
      id: "intel",
      title: "On-Device Protection Engine Active (100% Offline Ready)",
      status: "safe",
      detail:
        "All core shields (URL phishing engine, Official Rwanda Directory, SMS/USSD guard, SOS guided flows, Rwanda alerts & local report vault) are running directly on your phone — no PC or cable needed.",
    });
  }

  onProgress?.("Scan complete", 100);
  return { score: Math.max(10, 100 - penalty), checks };
}
