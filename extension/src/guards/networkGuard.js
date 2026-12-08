/**
 * Bad-internet, HTTP-downgrade & untrusted network/MITM detector (w14-4).
 */

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

export async function evaluateNetworkSafety(rawUrl, pageTelemetry = {}) {
  const warnings = [];
  let severity = "safe";

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { severity: "safe", warnings: [], downgradeDetected: false };
  }

  const host = parsed.hostname.toLowerCase();
  if (!["http:", "https:"].includes(parsed.protocol) || LOCAL_HOSTS.has(host)) {
    return { severity: "safe", warnings: [], downgradeDetected: false };
  }

  const stored = await chrome.storage.local.get(["httpsSeenHosts"]);
  const seen = new Set(Array.isArray(stored.httpsSeenHosts) ? stored.httpsSeenHosts : []);

  let downgradeDetected = false;

  if (parsed.protocol === "https:") {
    if (!seen.has(host)) {
      seen.add(host);
      // Keep bounded to last 500 hosts
      const trimmed = Array.from(seen).slice(-500);
      await chrome.storage.local.set({ httpsSeenHosts: trimmed });
    }
  } else if (parsed.protocol === "http:") {
    if (seen.has(host)) {
      downgradeDetected = true;
      severity = "danger";
      warnings.push(
        `Possible MITM / HTTP Downgrade: ${host} previously used HTTPS but loaded over unencrypted HTTP.`,
      );
    } else {
      severity = "warn";
      warnings.push(
        `Unencrypted HTTP connection on ${host}. Traffic on public Wi-Fi can be read or modified.`,
      );
    }

    if ((pageTelemetry.passwordForms || 0) > 0) {
      severity = "danger";
      warnings.push(
        "Password or PIN input detected on an unencrypted HTTP page — do NOT enter credentials here.",
      );
    }
  }

  if (parsed.port && !["80", "443"].includes(parsed.port)) {
    if (severity === "safe") severity = "warn";
    warnings.push(`Non-standard web port (:${parsed.port}) detected.`);
  }

  return { severity, warnings, downgradeDetected, hostname: host, protocol: parsed.protocol };
}
