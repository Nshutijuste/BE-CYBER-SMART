/**
 * BeCyberSmart Safeguard — Passive Developer Vulnerability Advisor (w15-5)
 *
 * Strictly passive DOM & transport posture audit for developers and security reviewers:
 *  - Checks HTTPS transport & mixed-content subresources
 *  - Checks external <script>/<link> Subresource Integrity (SRI) attributes
 *  - Checks CSP meta tag & unsafe inline script surface
 *  - Checks target="_blank" links missing rel="noopener"
 *  - Checks Web Storage sensitive token exposure
 * Produces a structured JSON report (zero PII) exportable from the popup.
 */

(() => {
  const ns = (globalThis.__BCS_GUARDS__ = globalThis.__BCS_GUARDS__ || {});

  const TOKEN_KEY_RE = /(access_token|refresh_token|jwt|id_token|auth_token|api_key|bearer)/i;

  function runDevAdvisorAudit() {
    const findings = [];
    const origin = window.location.origin;
    const isHttps = window.location.protocol === "https:";

    if (!isHttps && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
      findings.push({
        id: "transport-no-https",
        severity: "high",
        title: "Page served over unencrypted HTTP",
        remediation: "Enforce HTTPS with HTTP->HTTPS redirect and Strict-Transport-Security (HSTS).",
      });
    }

    // 1. Mixed content check
    if (isHttps) {
      const mixed = [];
      for (const el of document.querySelectorAll("script[src], img[src], iframe[src], link[href]")) {
        const attr = el.getAttribute("src") || el.getAttribute("href") || "";
        if (attr.startsWith("http://")) {
          mixed.push(attr.split("?")[0]);
        }
      }
      if (mixed.length > 0) {
        findings.push({
          id: "mixed-content",
          severity: "high",
          title: `${mixed.length} mixed-content HTTP subresource(s) on HTTPS page`,
          remediation: "Upgrade all subresource URLs to https:// and add upgrade-insecure-requests to CSP.",
        });
      }
    }

    // 2. External scripts without Subresource Integrity (SRI)
    let missingSriCount = 0;
    for (const s of document.querySelectorAll("script[src]")) {
      const src = s.getAttribute("src") || "";
      try {
        const u = new URL(src, window.location.href);
        if (u.origin !== origin && !s.getAttribute("integrity")) {
          missingSriCount += 1;
        }
      } catch {
        // ignore
      }
    }
    if (missingSriCount > 0) {
      findings.push({
        id: "missing-sri",
        severity: "medium",
        title: `${missingSriCount} third-party script(s) missing Subresource Integrity (SRI)`,
        remediation: "Add integrity='sha384-...' and crossorigin='anonymous' to third-party scripts.",
      });
    }

    // 3. CSP meta presence (note: HTTP header CSP may still exist server-side)
    const cspMeta = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
    const inlineScripts = Array.from(document.querySelectorAll("script:not([src])")).length;
    if (!cspMeta && inlineScripts > 3) {
      findings.push({
        id: "inline-script-surface",
        severity: "low",
        title: `${inlineScripts} inline <script> blocks detected without meta CSP`,
        remediation: "Serve a strict HTTP Content-Security-Policy header using nonces or hashes (avoid unsafe-inline).",
      });
    }

    // 4. Reverse tabnabbing links
    let unsafeBlank = 0;
    for (const a of document.querySelectorAll('a[target="_blank"]')) {
      const rel = (a.getAttribute("rel") || "").toLowerCase();
      if (!rel.includes("noopener")) {
        unsafeBlank += 1;
      }
    }
    if (unsafeBlank > 0) {
      findings.push({
        id: "missing-noopener",
        severity: "low",
        title: `${unsafeBlank} target='_blank' link(s) missing rel='noopener'`,
        remediation: "Add rel='noopener noreferrer' to external target='_blank' anchors.",
      });
    }

    // 5. Sensitive token keys in Web Storage
    const storageKeys = [];
    try {
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const k = window.localStorage.key(i);
        if (k && TOKEN_KEY_RE.test(k)) storageKeys.push(k);
      }
    } catch {
      // ignore
    }
    if (storageKeys.length > 0) {
      findings.push({
        id: "storage-token-leak",
        severity: "high",
        title: `Auth token key(s) in localStorage (${storageKeys.slice(0, 3).join(", ")})`,
        remediation: "Move session/refresh tokens to HttpOnly, Secure, SameSite cookies.",
      });
    }

    const penalty = findings.reduce(
      (acc, f) => acc + (f.severity === "high" ? 25 : f.severity === "medium" ? 12 : 5),
      0,
    );

    return {
      hostname: window.location.hostname,
      protocol: window.location.protocol,
      score: Math.max(0, 100 - penalty),
      findingsCount: findings.length,
      findings,
      auditedAt: new Date().toISOString(),
    };
  }

  ns.runDevAdvisorAudit = runDevAdvisorAudit;
})();
