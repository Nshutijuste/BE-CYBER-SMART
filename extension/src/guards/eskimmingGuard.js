/**
 * BeCyberSmart Safeguard — Client-Side E-Skimming (Magecart) & Form-Hijack Guard (w15-1)
 *
 * Uses MutationObserver to detect:
 *  1. Cross-origin <form action="..."> mutations on payment, PIN, OTP, or password forms.
 *  2. Dynamic third-party <script> injections onto pages containing sensitive inputs.
 *  3. Hidden/overlay iframe injections over checkout or login forms.
 * Zero PII is ever read or transmitted — only structural security signals.
 */

(() => {
  const ns = (globalThis.__BCS_GUARDS__ = globalThis.__BCS_GUARDS__ || {});

  const SENSITIVE_FIELD_RE =
    /(card|cvv|cvc|expir|pan|momo|pin|otp|pass(word)?|secret|account|iban)/i;
  const SUSPICIOUS_SCRIPT_HOST_RE = /\.(xyz|top|click|gq|tk|ml|cf|buzz)$/i;

  function isCrossOrigin(urlStr) {
    if (!urlStr) return false;
    try {
      const target = new URL(urlStr, window.location.href);
      return target.origin !== window.location.origin;
    } catch {
      return false;
    }
  }

  function hasSensitiveInputs(root = document) {
    const inputs = root.querySelectorAll("input, select");
    for (const el of inputs) {
      const type = (el.getAttribute("type") || "").toLowerCase();
      const name = (el.getAttribute("name") || "") + " " + (el.getAttribute("id") || "");
      const ac = (el.getAttribute("autocomplete") || "").toLowerCase();
      if (
        type === "password" ||
        ac.includes("cc-") ||
        ac === "one-time-code" ||
        SENSITIVE_FIELD_RE.test(name)
      ) {
        return true;
      }
    }
    return false;
  }

  function scanExistingForms(findings) {
    const forms = document.querySelectorAll("form");
    for (const form of forms) {
      if (!hasSensitiveInputs(form)) continue;
      const action = form.getAttribute("action");
      if (action && isCrossOrigin(action)) {
        try {
          const targetHost = new URL(action, window.location.href).hostname;
          findings.push({
            kind: "cross_origin_sensitive_form",
            severity: "danger",
            detail: `Sensitive form submits cross-origin to ${targetHost}.`,
          });
        } catch {
          findings.push({
            kind: "cross_origin_sensitive_form",
            severity: "danger",
            detail: "Sensitive form submits to an external origin.",
          });
        }
      }
    }
  }

  function startEskimmingGuard(onAlert) {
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

    scanExistingForms(findings);
    for (const f of findings) {
      seen.add(`${f.kind}:${f.detail}`);
    }

    const observer = new MutationObserver((mutations) => {
      const sensitivePage = hasSensitiveInputs(document);
      for (const m of mutations) {
        if (m.type === "attributes" && m.target instanceof HTMLFormElement) {
          if (m.attributeName === "action" && hasSensitiveInputs(m.target)) {
            const newAction = m.target.getAttribute("action");
            if (newAction && isCrossOrigin(newAction)) {
              emit({
                kind: "form_action_hijack",
                severity: "danger",
                detail: "Form action was dynamically mutated to a cross-origin destination.",
              });
            }
          }
        }

        if (m.type === "childList" && sensitivePage) {
          for (const node of m.addedNodes) {
            if (!(node instanceof Element)) continue;
            if (node.tagName === "SCRIPT") {
              const src = node.getAttribute("src") || "";
              if (src && isCrossOrigin(src)) {
                try {
                  const host = new URL(src, window.location.href).hostname;
                  if (SUSPICIOUS_SCRIPT_HOST_RE.test(host)) {
                    emit({
                      kind: "suspicious_dynamic_script",
                      severity: "danger",
                      detail: `Dynamic third-party script injected from high-risk host (${host}) on a sensitive page.`,
                    });
                  }
                } catch {
                  // ignore malformed src
                }
              }
            } else if (node.tagName === "IFRAME") {
              const src = node.getAttribute("src") || "";
              const style = window.getComputedStyle(node);
              const isOverlay =
                (style.position === "fixed" || style.position === "absolute") &&
                Number(style.zIndex || 0) >= 1000;
              if (src && isCrossOrigin(src) && isOverlay) {
                emit({
                  kind: "overlay_iframe_skimmer",
                  severity: "danger",
                  detail: "Cross-origin high-zIndex overlay iframe injected over a sensitive page.",
                });
              }
            }
          }
        }
      }
    });

    if (document.documentElement) {
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["action"],
      });
    }

    return {
      initialFindings: findings,
      stop: () => observer.disconnect(),
    };
  }

  ns.startEskimmingGuard = startEskimmingGuard;
})();
