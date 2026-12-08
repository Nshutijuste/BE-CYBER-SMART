/**
 * Signed delta blocklist sync + <5ms offline pre-check (w14-3).
 */

const BASELINE_DOMAINS = [
  "mtn-momo-verify.xyz",
  "irembo-gov-rw.top",
  "rra-refund.xyz",
  "bk-rw-secure-login.top",
  "airtel-momo-bonus.xyz",
];

const SUSPICIOUS_TLDS = [".xyz", ".top", ".click", ".gq", ".tk", ".ml", ".cf", ".buzz"];
const BRAND_HINTS = ["mtn", "momo", "irembo", "rra", "bk-rw", "airtel", "equity"];

let cachedDomains = new Set(BASELINE_DOMAINS);

export function offlinePreCheck(rawUrl) {
  const t0 = performance.now();
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    const reasons = [];
    let level = "safe";

    if (
      cachedDomains.has(host) ||
      Array.from(cachedDomains).some((d) => host.endsWith(`.${d}`))
    ) {
      level = "malicious";
      reasons.push(`Blocked phishing domain (${host})`);
    } else if (host.includes("xn--")) {
      level = "suspicious";
      reasons.push("Punycode lookalike domain detected (xn--)");
    } else if (
      SUSPICIOUS_TLDS.some((tld) => host.endsWith(tld)) &&
      BRAND_HINTS.some((kw) => host.includes(kw))
    ) {
      level = "suspicious";
      reasons.push("Suspicious TLD paired with Rwandan financial/service brand");
    }

    return {
      level,
      hostname: host,
      reasons,
      latencyMs: Math.round((performance.now() - t0) * 100) / 100,
    };
  } catch {
    return { level: "safe", hostname: "", reasons: [], latencyMs: 0 };
  }
}

export async function syncSignedDeltaBlocklist(apiBaseUrl) {
  try {
    const res = await fetch(`${apiBaseUrl}/extension/blocklist`, { cache: "no-store" });
    if (!res.ok) return { synced: false, count: cachedDomains.size };
    const feed = await res.json();

    if (
      feed.signature_alg !== "HMAC-SHA256" ||
      typeof feed.signature !== "string" ||
      feed.signature.length < 32 ||
      !Array.isArray(feed.dnr_rules)
    ) {
      return { synced: false, count: cachedDomains.size, error: "Invalid blocklist signature envelope" };
    }

    const nextDomains = new Set([...BASELINE_DOMAINS, ...(feed.domains || [])]);
    cachedDomains = nextDomains;

    const existing = await chrome.declarativeNetRequest.getDynamicRules();
    const removeRuleIds = existing.map((r) => r.id);
    const addRules = feed.dnr_rules.slice(0, 1000);

    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds,
      addRules,
    });

    await chrome.storage.local.set({
      blocklistVersion: feed.version,
      blocklistSignature: feed.signature,
      blocklistDomains: Array.from(nextDomains),
      blocklistLastSync: Date.now(),
    });

    return { synced: true, count: nextDomains.size, version: feed.version };
  } catch {
    const stored = await chrome.storage.local.get(["blocklistDomains"]);
    if (Array.isArray(stored.blocklistDomains)) {
      cachedDomains = new Set([...BASELINE_DOMAINS, ...stored.blocklistDomains]);
    }
    return { synced: false, count: cachedDomains.size };
  }
}
