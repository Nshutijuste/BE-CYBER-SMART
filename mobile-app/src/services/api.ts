import AsyncStorage from "@react-native-async-storage/async-storage";

const CUSTOM_API_KEY = "bcs_mobile_custom_api_v1";
const OFFLINE_REPORT_QUEUE_KEY = "bcs_mobile_offline_reports_v1";

// Candidate endpoints tried automatically in priority order:
// 1. User-configured cloud/HTTPS server (works anywhere on 4G/5G without a PC)
// 2. Local Wi-Fi LAN server (works wirelessly on same Wi-Fi, no USB cable needed)
// 3. USB adb reverse tunnel (127.0.0.1:8001)
export const LAN_API_BASE = "http://10.10.1.121:8001/api/v1";
export const USB_API_BASE = "http://127.0.0.1:8001/api/v1";
export const DEFAULT_API_BASE = LAN_API_BASE;

let cachedActiveBase: string | null = null;
let cachedAtMs = 0;
const CACHE_TTL_MS = 20_000;

export interface ApiConnectionInfo {
  online: boolean;
  activeBase: string | null;
  mode: "cloud" | "wifi_lan" | "usb" | "offline";
  latencyMs: number | null;
}

export interface QueuedReportPayload {
  category: string;
  channel: string;
  suspect_identifier: string;
  summary: string;
  queued_at: string;
}

function normalizeApiBase(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return withScheme.endsWith("/api/v1") ? withScheme : `${withScheme}/api/v1`;
}

export async function getCustomApiBase(): Promise<string> {
  try {
    return (await AsyncStorage.getItem(CUSTOM_API_KEY)) || "";
  } catch {
    return "";
  }
}

export async function setCustomApiBase(rawUrl: string): Promise<string> {
  const normalized = rawUrl.trim() ? normalizeApiBase(rawUrl) : "";
  cachedActiveBase = null;
  cachedAtMs = 0;
  try {
    if (normalized) {
      await AsyncStorage.setItem(CUSTOM_API_KEY, normalized);
    } else {
      await AsyncStorage.removeItem(CUSTOM_API_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return normalized;
}

async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function pingBase(base: string, timeoutMs = 2200): Promise<{ base: string; latencyMs: number } | null> {
  const start = Date.now();
  try {
    const res = await fetchWithTimeout(`${base}/health`, { method: "GET" }, timeoutMs);
    if (res.ok) {
      return { base, latencyMs: Date.now() - start };
    }
    return null;
  } catch {
    return null;
  }
}

function classifyMode(base: string | null, customBase: string): ApiConnectionInfo["mode"] {
  if (!base) return "offline";
  if (customBase && base === customBase) return "cloud";
  if (base === USB_API_BASE) return "usb";
  if (base === LAN_API_BASE) return "wifi_lan";
  return "cloud";
}

/**
 * Probe all candidate endpoints concurrently and pick the highest-priority reachable one.
 * Never hangs for 8s — completes in <=2.2s even when completely offline.
 */
export async function probeApiConnection(forceRefresh = false): Promise<ApiConnectionInfo> {
  const customBase = await getCustomApiBase();
  if (!forceRefresh && cachedActiveBase && Date.now() - cachedAtMs < CACHE_TTL_MS) {
    return {
      online: true,
      activeBase: cachedActiveBase,
      mode: classifyMode(cachedActiveBase, customBase),
      latencyMs: null,
    };
  }

  const candidates = Array.from(
    new Set([customBase, LAN_API_BASE, USB_API_BASE].filter((c): c is string => Boolean(c))),
  );

  const results = await Promise.all(candidates.map((c) => pingBase(c, 2200)));
  const firstOk = results.find((r): r is { base: string; latencyMs: number } => r !== null);

  if (firstOk) {
    cachedActiveBase = firstOk.base;
    cachedAtMs = Date.now();
    return {
      online: true,
      activeBase: firstOk.base,
      mode: classifyMode(firstOk.base, customBase),
      latencyMs: firstOk.latencyMs,
    };
  }

  cachedActiveBase = null;
  cachedAtMs = 0;
  return {
    online: false,
    activeBase: null,
    mode: "offline",
    latencyMs: null,
  };
}

async function resolveApiBase(explicitBase?: string): Promise<string> {
  if (explicitBase) return explicitBase;
  const info = await probeApiConnection(false);
  if (info.activeBase) return info.activeBase;
  // Last-chance direct probe before failing
  const retry = await probeApiConnection(true);
  if (retry.activeBase) return retry.activeBase;
  throw new Error("API_UNREACHABLE");
}

export async function checkUrlOnline(url: string, apiBase?: string) {
  const base = await resolveApiBase(apiBase);
  const res = await fetchWithTimeout(
    `${base}/extension/check-url`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    },
    6000,
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function lookupOfficialSender(query: string, apiBase?: string) {
  const base = await resolveApiBase(apiBase);
  const res = await fetchWithTimeout(
    `${base}/institutions/lookup/sender?q=${encodeURIComponent(query)}`,
    {},
    5000,
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function checkFileHashOnline(
  sha256: string,
  filename: string,
  sizeBytes: number,
  apiBase?: string,
) {
  const base = await resolveApiBase(apiBase);
  const res = await fetchWithTimeout(
    `${base}/clients/file-hash-check`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sha256, filename, size_bytes: sizeBytes }),
    },
    6000,
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function sendDeviceHeartbeat(deviceHash: string, apiBase?: string) {
  const base = await resolveApiBase(apiBase);
  const res = await fetchWithTimeout(
    `${base}/clients/heartbeat`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        device_hash: deviceHash,
        platform: "mobile_app",
        os_family: "android",
        app_version: "1.1.0",
        protection_enabled: true,
        blocked_today: 0,
      }),
    },
    4000,
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function classifyAttackEmergency(
  message: string,
  language: string,
  apiBase?: string,
) {
  const base = await resolveApiBase(apiBase);
  const res = await fetchWithTimeout(
    `${base}/triage/classify`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, language }),
    },
    5000,
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function fetchGuidedFlow(
  category: string,
  language: string,
  apiBase?: string,
) {
  const base = await resolveApiBase(apiBase);
  const res = await fetchWithTimeout(
    `${base}/triage/flows/${encodeURIComponent(category)}?lang=${encodeURIComponent(language)}`,
    {},
    5000,
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function submitAnonymousScamReport(
  payload: {
    category: string;
    channel: string;
    suspect_identifier: string;
    summary: string;
  },
  apiBase?: string,
) {
  const base = await resolveApiBase(apiBase);
  const res = await fetchWithTimeout(
    `${base}/reports`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: payload.category,
        channel: payload.channel,
        suspect_identifier: payload.suspect_identifier,
        summary: payload.summary,
        is_anonymous: true,
      }),
    },
    6000,
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `HTTP ${res.status}`);
  }
  return res.json();
}

export async function queueOfflineReport(payload: {
  category: string;
  channel: string;
  suspect_identifier: string;
  summary: string;
}): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(OFFLINE_REPORT_QUEUE_KEY);
    const list: QueuedReportPayload[] = raw ? JSON.parse(raw) : [];
    list.push({ ...payload, queued_at: new Date().toISOString() });
    await AsyncStorage.setItem(OFFLINE_REPORT_QUEUE_KEY, JSON.stringify(list));
    return list.length;
  } catch {
    return 1;
  }
}

export async function flushOfflineReports(): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(OFFLINE_REPORT_QUEUE_KEY);
    const list: QueuedReportPayload[] = raw ? JSON.parse(raw) : [];
    if (list.length === 0) return 0;

    const remaining: QueuedReportPayload[] = [];
    let sent = 0;
    for (const item of list) {
      try {
        await submitAnonymousScamReport(item);
        sent += 1;
      } catch {
        remaining.push(item);
      }
    }
    await AsyncStorage.setItem(OFFLINE_REPORT_QUEUE_KEY, JSON.stringify(remaining));
    return sent;
  } catch {
    return 0;
  }
}

export async function fetchPublicAlerts(lang = "en", apiBase?: string) {
  const base = await resolveApiBase(apiBase);
  const res = await fetchWithTimeout(
    `${base}/alerts?lang=${encodeURIComponent(lang)}`,
    {},
    5000,
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
