/**
 * BeCyberSmart Safeguard — Harmful Download Guard & Extension Risk Auditor (w15-3)
 *
 * 1. Inspects chrome.downloads.onCreated for high-risk executable/mobile installers
 *    (.apk, .exe, .bat, .scr, .ps1, .vbs, .msi, .jar) and double-extension lures
 *    (e.g. invoice.pdf.exe). Pauses risky downloads and raises a browser notification.
 * 2. Audits installed extensions via chrome.management.getAll() to flag high-risk
 *    permission combinations (e.g. <all_urls> + cookies + webRequest/debugger).
 */

const HIGH_RISK_EXTENSIONS = new Set([
  ".apk",
  ".exe",
  ".bat",
  ".cmd",
  ".scr",
  ".ps1",
  ".vbs",
  ".msi",
  ".jar",
  ".hta",
  ".com",
]);

const DOUBLE_EXT_RE = /\.(pdf|doc|docx|xls|xlsx|jpg|png|txt)\.(exe|scr|bat|cmd|vbs|ps1|apk|js)$/i;

export function classifyDownloadRisk(filename = "", url = "") {
  const cleanName = String(filename || "").trim().toLowerCase();
  const cleanUrl = String(url || "").trim().toLowerCase();
  const target = cleanName || cleanUrl.split("?")[0];

  if (DOUBLE_EXT_RE.test(target)) {
    return {
      risk: "danger",
      reason: "Double-extension malware lure detected (e.g. document disguised as executable).",
    };
  }

  for (const ext of HIGH_RISK_EXTENSIONS) {
    if (target.endsWith(ext)) {
      const fromHttp = cleanUrl.startsWith("http://");
      return {
        risk: "danger",
        reason: fromHttp
          ? `Unencrypted HTTP download of high-risk executable (${ext}).`
          : `High-risk executable/installer download (${ext}) paused for verification.`,
      };
    }
  }

  return { risk: "safe", reason: "" };
}

export function attachDownloadGuard(getSettings) {
  if (!chrome.downloads?.onCreated) return;

  chrome.downloads.onCreated.addListener(async (downloadItem) => {
    const settings = await getSettings();
    if (!settings.protectionEnabled) return;

    const verdict = classifyDownloadRisk(downloadItem.filename, downloadItem.finalUrl || downloadItem.url);
    if (verdict.risk !== "danger") return;

    try {
      await chrome.downloads.pause(downloadItem.id);
    } catch {
      // Download may have already completed or been cancelled
    }

    if (chrome.notifications?.create) {
      chrome.notifications.create(`bcs-dl-${downloadItem.id}`, {
        type: "basic",
        iconUrl: "icons/icon-128.png",
        title: "BeCyberSmart Download Guard",
        message: `${verdict.reason} Resume only if you completely trust this source.`,
        priority: 2,
      });
    }
  });
}

export async function auditInstalledExtensions() {
  if (!chrome.management?.getAll) {
    return { audited: 0, risky: [] };
  }

  const all = await chrome.management.getAll();
  const selfId = chrome.runtime.id;
  const risky = [];

  for (const ext of all) {
    if (ext.type !== "extension" || !ext.enabled || ext.id === selfId) continue;
    const perms = new Set(ext.permissions || []);
    const hosts = ext.hostPermissions || [];
    const hasAllUrls =
      hosts.includes("<all_urls>") ||
      hosts.includes("http://*/*") ||
      hosts.includes("https://*/*") ||
      hosts.includes("*://*/*");

    const flags = [];
    if (hasAllUrls && perms.has("cookies")) {
      flags.push("Can read session cookies across all websites");
    }
    if (hasAllUrls && (perms.has("webRequest") || perms.has("webRequestBlocking"))) {
      flags.push("Can inspect or intercept network traffic across all websites");
    }
    if (perms.has("debugger")) {
      flags.push("Requests browser debugger privilege");
    }
    if (perms.has("nativeMessaging") && hasAllUrls) {
      flags.push("Bridges all web pages to local native OS binaries");
    }

    if (flags.length > 0) {
      risky.push({
        id: ext.id,
        name: ext.name,
        version: ext.version,
        riskLevel: flags.length >= 2 ? "high" : "medium",
        flags,
      });
    }
  }

  return {
    audited: all.filter((e) => e.type === "extension" && e.enabled).length,
    risky,
  };
}
