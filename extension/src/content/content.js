/**
 * BeCyberSmart Safeguard — Content Script (w14-1)
 * Runs at document_idle to inspect passive page security signals (zero PII sent).
 */

(() => {
  const passwordInputs = document.querySelectorAll('input[type="password"]').length;
  const payload = {
    protocol: window.location.protocol,
    hostname: window.location.hostname,
    passwordForms: passwordInputs,
    timestamp: Date.now(),
  };

  try {
    chrome.runtime.sendMessage({ type: "BCS_PAGE_TELEMETRY", payload });
  } catch {
    // Extension context invalidated during reload; ignore safely.
  }
})();
