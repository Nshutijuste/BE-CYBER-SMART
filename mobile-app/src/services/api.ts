// When connected via USB Type-C with `adb reverse tcp:8001 tcp:8001`,
// 127.0.0.1:8001 on the Android phone tunnels straight to your laptop's FastAPI backend!
export const DEFAULT_API_BASE = "http://127.0.0.1:8001/api/v1";

async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function checkUrlOnline(url: string, apiBase = DEFAULT_API_BASE) {
  const res = await fetchWithTimeout(`${apiBase}/extension/check-url`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function lookupOfficialSender(query: string, apiBase = DEFAULT_API_BASE) {
  const res = await fetchWithTimeout(
    `${apiBase}/institutions/lookup/sender?q=${encodeURIComponent(query)}`,
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function checkFileHashOnline(
  sha256: string,
  filename: string,
  sizeBytes: number,
  apiBase = DEFAULT_API_BASE,
) {
  const res = await fetchWithTimeout(`${apiBase}/clients/file-hash-check`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sha256, filename, size_bytes: sizeBytes }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function sendDeviceHeartbeat(deviceHash: string, apiBase = DEFAULT_API_BASE) {
  const res = await fetchWithTimeout(`${apiBase}/clients/heartbeat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      device_hash: deviceHash,
      platform: "mobile_app",
      os_family: "android",
      app_version: "1.0.0",
      protection_enabled: true,
      blocked_today: 0,
    }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function classifyAttackEmergency(
  message: string,
  language: string,
  apiBase = DEFAULT_API_BASE,
) {
  const res = await fetchWithTimeout(`${apiBase}/triage/classify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, language }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function fetchGuidedFlow(
  category: string,
  language: string,
  apiBase = DEFAULT_API_BASE,
) {
  const res = await fetchWithTimeout(
    `${apiBase}/triage/flows/${encodeURIComponent(category)}?lang=${encodeURIComponent(language)}`,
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
  apiBase = DEFAULT_API_BASE,
) {
  const res = await fetchWithTimeout(`${apiBase}/reports`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      category: payload.category,
      channel: payload.channel,
      suspect_identifier: payload.suspect_identifier,
      summary: payload.summary,
      is_anonymous: true,
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `HTTP ${res.status}`);
  }
  return res.json();
}

export async function fetchPublicAlerts(lang = "en", apiBase = DEFAULT_API_BASE) {
  const res = await fetchWithTimeout(`${apiBase}/alerts?lang=${encodeURIComponent(lang)}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
