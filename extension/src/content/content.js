/**
 * BeCyberSmart Safeguard — Content Script Coordinator (w14-1..w15-5)
 * Runs at document_idle in isolated world:
 *  - Starts E-Skimming / MutationObserver form-hijack guard (w15-1)
 *  - Starts Clipboard-hijack / keylogger / token-scraping guard (w15-2)
 *  - Runs Passive Developer Vulnerability Advisor (w15-5)
 *  - Triggers "Are you aware?" Preventive Hold Overlay on danger verdicts (w15-4)
 */

(() => {
  const guards = globalThis.__BCS_GUARDS__ || {};
  const passwordInputs = document.querySelectorAll('input[type="password"]').length;

  function safeSend(msg, cb) {
    try {
      chrome.runtime.sendMessage(msg, (resp) => {
        if (chrome.runtime.lastError) return;
        if (typeof cb === "function") cb(resp);
      });
    } catch {
      // Extension context invalidated during reload; ignore safely.
    }
  }

  function triggerHold(reasons) {
    if (typeof guards.showPreventiveHoldOverlay !== "function") return;
    safeSend({ type: "BCS_GET_SETTINGS" }, (res) => {
      const lang = res?.settings?.language || "en";
      if (res?.settings?.protectionEnabled === false) return;
      guards.showPreventiveHoldOverlay(reasons, lang);
    });
  }

  function renderPill(level, reasons) {
    if (typeof guards.showSiteStatusPill !== "function") return;
    safeSend({ type: "BCS_GET_SETTINGS" }, (res) => {
      if (res?.settings?.protectionEnabled === false) return;
      const lang = res?.settings?.language || "en";
      guards.showSiteStatusPill(level, reasons, lang);
    });
  }

  const handleRuntimeAlert = (finding) => {
    safeSend({
      type: "BCS_RUNTIME_ALERT",
      payload: {
        hostname: window.location.hostname,
        finding,
        timestamp: Date.now(),
      },
    });
    if (finding.severity === "danger") {
      renderPill("danger", [finding.detail]);
      triggerHold([finding.detail]);
    } else if (finding.severity === "warn") {
      renderPill("warn", [finding.detail]);
    }
  };

  const eskim =
    typeof guards.startEskimmingGuard === "function"
      ? guards.startEskimmingGuard(handleRuntimeAlert)
      : { initialFindings: [] };

  const clip =
    typeof guards.startClipboardKeyloggerGuard === "function"
      ? guards.startClipboardKeyloggerGuard(handleRuntimeAlert)
      : { initialFindings: [] };

  const devAdvisory =
    typeof guards.runDevAdvisorAudit === "function" ? guards.runDevAdvisorAudit() : null;

  const initialAlerts = [...(eskim.initialFindings || []), ...(clip.initialFindings || [])];
  const dangerReasons = initialAlerts
    .filter((f) => f.severity === "danger")
    .map((f) => f.detail);

  safeSend(
    {
      type: "BCS_PAGE_TELEMETRY",
      payload: {
        protocol: window.location.protocol,
        hostname: window.location.hostname,
        passwordForms: passwordInputs,
        runtimeFindings: initialAlerts,
        devAdvisory,
        timestamp: Date.now(),
      },
    },
    (resp) => {
      const report = resp?.report;
      if (report && report.level === "danger") {
        const allReasons = [...new Set([...(report.reasons || []), ...dangerReasons])];
        renderPill("danger", allReasons);
        triggerHold(allReasons);
      } else if (dangerReasons.length > 0) {
        renderPill("danger", dangerReasons);
        triggerHold(dangerReasons);
      } else if (report && report.level === "warn") {
        renderPill("warn", report.reasons || []);
      } else {
        renderPill("safe", report?.reasons || []);
      }
    },
  );
})();
