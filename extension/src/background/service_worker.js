/**
 * BeCyberSmart Safeguard — Manifest V3 Background Service Worker (w14-1)
 * Cross-browser compatible (Chrome, Edge, Brave, Firefox, Android Kiwi).
 */

const DEFAULT_SETTINGS = {
  apiBaseUrl: "http://127.0.0.1:8001/api/v1",
  language: "en",
  protectionEnabled: true,
  strictHttpsWarn: true,
};

const BADGE_COLORS = {
  safe: "#16A34A",
  warn: "#F5820D",
  danger: "#E53935",
  off: "#64748B",
};

async function getSettings() {
  const stored = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
  return { ...DEFAULT_SETTINGS, ...stored };
}

function setBadge(tabId, text, level) {
  const color = BADGE_COLORS[level] || BADGE_COLORS.safe;
  chrome.action.setBadgeBackgroundColor({ tabId, color }).catch(() => {});
  chrome.action.setBadgeText({ tabId, text }).catch(() => {});
}

chrome.runtime.onInstalled.addListener(async () => {
  const current = await getSettings();
  await chrome.storage.local.set(current);
  chrome.alarms.create("bcs-blocklist-sync", { periodInMinutes: 30 });
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status !== "complete" || !tab.url) return;
  const settings = await getSettings();
  if (!settings.protectionEnabled) {
    setBadge(tabId, "OFF", "off");
    return;
  }

  try {
    const parsed = new URL(tab.url);
    if (parsed.protocol === "http:" && !["localhost", "127.0.0.1"].includes(parsed.hostname)) {
      setBadge(tabId, "HTTP", "warn");
    } else if (parsed.protocol === "https:") {
      setBadge(tabId, "OK", "safe");
    } else {
      setBadge(tabId, "", "safe");
    }
  } catch {
    setBadge(tabId, "", "safe");
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== "string") return false;

  if (message.type === "BCS_GET_SETTINGS") {
    getSettings().then((s) => sendResponse({ ok: true, settings: s }));
    return true;
  }

  if (message.type === "BCS_PAGE_TELEMETRY" && sender.tab?.id) {
    const { protocol, passwordForms } = message.payload || {};
    if (protocol === "http:" && passwordForms > 0) {
      setBadge(sender.tab.id, "!", "danger");
    }
    sendResponse({ ok: true });
    return false;
  }

  return false;
});
