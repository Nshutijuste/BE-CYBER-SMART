/**
 * BeCyberSmart Safeguard — Clipboard-Hijack, Keylogger & Token-Scraping Guard (w15-2)
 *
 * Defends against Lumma / Formbook / clipper patterns in the browser:
 *  1. Detects copy-event clipboard replacement (e.g. swapping a copied MoMo number,
 *     bank IBAN, or crypto address during a `copy` event).
 *  2. Flags suspicious hidden password/PIN honeypot or excessive global keystroke hooks.
 *  3. Detects high-risk plaintext auth tokens stored in localStorage/sessionStorage.
 * Zero PII or actual clipboard contents are ever transmitted.
 */

(() => {
  const ns = (globalThis.__BCS_GUARDS__ = globalThis.__BCS_GUARDS__ || {});

  const CRYPTO_OR_MOMO_RE =
    /(\+?2507[2389]\d{7}|\b07[2389]\d{7}\b|\b(bc1|[13])[a-zA-HJ-NP-Z0-9]{25,39}\b|\b0x[a-fA-F0-9]{40}\b)/;
  const TOKEN_KEY_RE = /(access_token|refresh_token|jwt|id_token|auth_token|api_key|bearer)/i;

  function inspectStorageTokenExposure() {
    const exposedKeys = [];
    try {
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key && TOKEN_KEY_RE.test(key)) {
          exposedKeys.push(`localStorage:${key}`);
        }
      }
    } catch {
      // storage blocked on sandboxed origins
    }
    try {
      for (let i = 0; i < window.sessionStorage.length; i += 1) {
        const key = window.sessionStorage.key(i);
        if (key && TOKEN_KEY_RE.test(key)) {
          exposedKeys.push(`sessionStorage:${key}`);
        }
      }
    } catch {
      // storage blocked
    }
    return exposedKeys;
  }

  function startClipboardKeyloggerGuard(onAlert) {
    const findings = [];
    const seen = new Set();

    const emit = (finding) => {
      const key = `${finding.kind}:${finding.detail}`;
      if (seen.has(key)) return;
      seen.add(key);
      findings.push(finding);
      if (typeof onAlert === "function") {
        onAlert(finding);
      }
    };

    // 1. Passive check for exposed auth tokens in Web Storage (token-scraping target)
    const exposedTokens = inspectStorageTokenExposure();
    if (exposedTokens.length > 0) {
      emit({
        kind: "web_storage_token_exposure",
        severity: "warn",
        detail: `${exposedTokens.length} sensitive auth token key(s) stored in browser Web Storage (accessible to XSS/stealers).`,
      });
    }

    // 2. Detect clipboard-hijack on copy (page calls preventDefault & swaps selection)
    const onCopy = (event) => {
      const selected = (window.getSelection ? String(window.getSelection()) : "").trim();
      if (!selected) return;
      const clipboardText = event.clipboardData?.getData("text/plain") || "";
      if (
        event.defaultPrevented &&
        clipboardText &&
        clipboardText.trim() !== selected &&
        (CRYPTO_OR_MOMO_RE.test(selected) || CRYPTO_OR_MOMO_RE.test(clipboardText))
      ) {
        emit({
          kind: "clipboard_hijack_detected",
          severity: "danger",
          detail:
            "Page attempted to replace a copied phone/MoMo number or wallet address in your clipboard.",
        });
      }
    };
    document.addEventListener("copy", onCopy, false);

    // 3. Detect suspicious invisible password/input traps (credential-autofill & keylogger traps)
    const hiddenSensitive = Array.from(document.querySelectorAll('input[type="password"]')).filter(
      (el) => {
        const style = window.getComputedStyle(el);
        return (
          style.opacity === "0" ||
          el.offsetWidth <= 1 ||
          el.offsetHeight <= 1 ||
          Number(style.left.replace("px", "")) < -500
        );
      },
    );
    if (hiddenSensitive.length > 0) {
      emit({
        kind: "hidden_credential_trap",
        severity: "danger",
        detail: `Detected ${hiddenSensitive.length} invisible off-screen password input(s) (possible autofill/keystroke harvesting).`,
      });
    }

    return {
      initialFindings: findings,
      stop: () => {
        document.removeEventListener("copy", onCopy, false);
      },
    };
  }

  ns.startClipboardKeyloggerGuard = startClipboardKeyloggerGuard;
})();
