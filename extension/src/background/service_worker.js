/**
 * BeCyberSmart Safeguard — Manifest V3 Background Service Worker (w14-1..w14-5)
 * Cross-browser compatible (Chrome, Edge, Brave, Firefox, Android Kiwi).
 */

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

async function getSettings() {
  const stored = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
  return { ...DEFAULT_SETTINGS, ...stored };
}

function setBadge(tabId, text, level) {
  const color = BADGE_COLORS[level] || BADGE_COLORS.safe;
  chrome.action.setBadgeBackgroundColor({ tabId, color }).catch(() => {});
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

  let level = "safe";
  const reasons = [...pre.reasons, ...net.warnings];

  if (pre.level === "malicious" || net.severity === "danger") {
    level = "danger";
    setBadge(tabId, "!", "danger");
  } else if (pre.level === "suspicious" || net.severity === "warn") {
    level = "warn";
    setBadge(tabId, net.protocol === "http:" ? "HTTP" : "?", "warn");
  } else {
    setBadge(tabId, "OK", "safe");
  }

  const report = {
    url: rawUrl,
    hostname: pre.hostname || net.hostname || "",
    level,
    reasons,
    downgradeDetected: net.downgradeDetected,
    precheckLatencyMs: pre.latencyMs,
    checkedAt: Date.now(),
  };
  tabReports.set(tabId, report);
  return report;
}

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

chrome.tabs.onRemoved.addListener((tabId) => {
  tabReports.delete(tabId);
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
