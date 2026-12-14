/**
 * BeCyberSmart Safeguard — Manifest V3 Background Service Worker (w14-1..w15-6)
 * Cross-browser compatible (Chrome, Edge, Brave, Firefox, Android Kiwi).
 */

import { attachDownloadGuard, auditInstalledExtensions } from "../guards/downloadAndExtGuard.js";
import { evaluateNetworkSafety } from "../guards/networkGuard.js";
import { offlinePreCheck, syncSignedDeltaBlocklist } from "../rules/blocklist.js";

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

const tabReports = new Map();
const tabDevAdvisories = new Map();

async function getSettings() {
  const stored = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
  return { ...DEFAULT_SETTINGS, ...stored };
}

function setBadge(tabId, text, level) {
  const color = BADGE_COLORS[level] || BADGE_COLORS.safe;
  chrome.action.setBadgeBackgroundColor({ tabId, color }).catch(() => {});
  if (chrome.action.setBadgeTextColor) {
    chrome.action.setBadgeTextColor({ tabId, color: "#FFFFFF" }).catch(() => {});
  }
  chrome.action.setBadgeText({ tabId, text }).catch(() => {});
}

async function inspectTab(tabId, rawUrl, telemetry = {}) {
  const settings = await getSettings();
  if (!settings.protectionEnabled) {
    setBadge(tabId, "OFF", "off");
    return { level: "off", reasons: ["Protection paused by user."] };
  }

  const pre = offlinePreCheck(rawUrl);
  const net = await evaluateNetworkSafety(rawUrl, telemetry);
  const runtimeFindings = Array.isArray(telemetry.runtimeFindings) ? telemetry.runtimeFindings : [];

  let level = "safe";
  const reasons = [
    ...pre.reasons,
    ...net.warnings,
    ...runtimeFindings.map((f) => f.detail).filter(Boolean),
  ];

  const hasRuntimeDanger = runtimeFindings.some((f) => f.severity === "danger");
  const hasRuntimeWarn = runtimeFindings.some((f) => f.severity === "warn");

  if (pre.level === "malicious" || net.severity === "danger" || hasRuntimeDanger) {
    level = "danger";
    setBadge(tabId, "RISK", "danger");
  } else if (pre.level === "suspicious" || net.severity === "warn" || hasRuntimeWarn) {
    level = "warn";
    setBadge(tabId, net.protocol === "http:" ? "HTTP" : "WARN", "warn");
  } else {
    setBadge(tabId, "SAFE", "safe");
  }

  if (telemetry.devAdvisory) {
    tabDevAdvisories.set(tabId, telemetry.devAdvisory);
  }

  const report = {
    url: rawUrl,
    hostname: pre.hostname || net.hostname || "",
    level,
    reasons,
    downgradeDetected: net.downgradeDetected,
    precheckLatencyMs: pre.latencyMs,
    runtimeAlertCount: runtimeFindings.length,
    checkedAt: Date.now(),
  };
  tabReports.set(tabId, report);
  return report;
}

attachDownloadGuard(getSettings);

chrome.runtime.onInstalled.addListener(async () => {
  const current = await getSettings();
  await chrome.storage.local.set(current);
  chrome.alarms.create("bcs-blocklist-sync", { periodInMinutes: 30 });
  await syncSignedDeltaBlocklist(current.apiBaseUrl);
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === "bcs-blocklist-sync") {
    const settings = await getSettings();
    await syncSignedDeltaBlocklist(settings.apiBaseUrl);
  }
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status !== "complete" || !tab.url) return;
  await inspectTab(tabId, tab.url);
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (tab?.url && (tab.url.startsWith("http://") || tab.url.startsWith("https://"))) {
      await inspectTab(tabId, tab.url);
    }
  } catch {
    // ignore closed/internal tabs
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  tabReports.delete(tabId);
  tabDevAdvisories.delete(tabId);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== "string") return false;

  if (message.type === "BCS_GET_SETTINGS") {
    getSettings().then((s) => sendResponse({ ok: true, settings: s }));
    return true;
  }

  if (message.type === "BCS_GET_TAB_REPORT") {
    const report = tabReports.get(message.tabId) || null;
    sendResponse({ ok: true, report });
    return false;
  }

  if (message.type === "BCS_GET_DEV_ADVISORY") {
    const advisory = tabDevAdvisories.get(message.tabId) || null;
    sendResponse({ ok: true, advisory });
    return false;
  }

  if (message.type === "BCS_AUDIT_EXTENSIONS") {
    auditInstalledExtensions().then((res) => sendResponse({ ok: true, ...res }));
    return true;
  }

  if (message.type === "BCS_RUNTIME_ALERT" && sender.tab?.id) {
    const existing = tabReports.get(sender.tab.id);
    const finding = message.payload?.finding;
    if (existing && finding?.detail) {
      if (!existing.reasons.includes(finding.detail)) {
        existing.reasons.push(finding.detail);
      }
      if (finding.severity === "danger") {
        existing.level = "danger";
        setBadge(sender.tab.id, "!", "danger");
      }
      tabReports.set(sender.tab.id, existing);
    }
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === "BCS_FORCE_LOGOUT") {
    if (chrome.notifications?.create) {
      chrome.notifications.create(`bcs-logout-${Date.now()}`, {
        type: "basic",
        iconUrl: "icons/icon-128.png",
        title: "BeCyberSmart Force-Logout",
        message: `Local session cleared for ${message.hostname || "suspicious site"}. Change your password if you entered it.`,
        priority: 2,
      });
    }
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === "BCS_SYNC_BLOCKLIST") {
    getSettings()
      .then((s) => syncSignedDeltaBlocklist(s.apiBaseUrl))
      .then((res) => sendResponse({ ok: true, ...res }));
    return true;
  }

  if (message.type === "BCS_PAGE_TELEMETRY" && sender.tab?.id && sender.tab.url) {
    inspectTab(sender.tab.id, sender.tab.url, message.payload || {}).then((report) =>
      sendResponse({ ok: true, report }),
    );
    return true;
  }

  return false;
});
