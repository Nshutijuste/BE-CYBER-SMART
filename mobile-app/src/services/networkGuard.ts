import * as Network from "expo-network";

export type NetworkHealthStatus =
  | "offline"
  | "captive_or_hijacked"
  | "wifi_no_internet"
  | "wifi_verified"
  | "cellular_verified"
  | "unknown";

export interface NetworkSecurityProbe {
  status: NetworkHealthStatus;
  severity: "safe" | "warn" | "danger";
  networkType: string;
  ipAddress: string;
  httpsVerified: boolean;
  captivePortalDetected: boolean;
  latencyMs: number | null;
  title: string;
  detail: string;
  checkedAt: string;
}

async function fetchWithTimeout(url: string, timeoutMs = 3500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      method: "GET",
      redirect: "manual",
      cache: "no-store",
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * REAL active network & wrong-internet probe:
 * 1. Reads Android transport type (Wi-Fi / Cellular / None) & IP.
 * 2. Tests HTTP captive-portal redirect (connectivitycheck.gstatic.com/generate_204).
 * 3. Tests real HTTPS TLS connectivity (https://connectivitycheck.gstatic.com/generate_204).
 * Detects: captive portals, open public Wi-Fi login hijacks, DNS/SSL interception, and dead Wi-Fi.
 */
export async function probeNetworkSecurity(): Promise<NetworkSecurityProbe> {
  const checkedAt = new Date().toISOString();
  let ipAddress = "0.0.0.0";
  let net: Network.NetworkState;

  try {
    net = await Network.getNetworkStateAsync();
    ipAddress = await Network.getIpAddressAsync().catch(() => "0.0.0.0");
  } catch {
    return {
      status: "unknown",
      severity: "warn",
      networkType: "UNKNOWN",
      ipAddress,
      httpsVerified: false,
      captivePortalDetected: false,
      latencyMs: null,
      title: "Network State Unavailable",
      detail: "Android did not return network interface details.",
      checkedAt,
    };
  }

  const networkType = String(net.type || "UNKNOWN");

  if (!net.isConnected) {
    return {
      status: "offline",
      severity: "warn",
      networkType: "OFFLINE",
      ipAddress: "none",
      httpsVerified: false,
      captivePortalDetected: false,
      latencyMs: null,
      title: "Offline (No Network)",
      detail: "No Wi-Fi or mobile data connection. On-device URL, SMS & USSD shields remain active.",
      checkedAt,
    };
  }

  // Probe 1: Real HTTPS TLS verification
  const start = Date.now();
  let httpsOk = false;
  let httpsLatency: number | null = null;
  let httpsIntercepted = false;
  try {
    const res = await fetchWithTimeout("https://connectivitycheck.gstatic.com/generate_204", 3500);
    httpsLatency = Date.now() - start;
    if (res.status === 204) {
      httpsOk = true;
    } else if (res.status >= 300 && res.status < 400) {
      httpsIntercepted = true;
    } else if (res.status === 200) {
      // A captive portal or proxy returned HTML instead of 204 No Content
      httpsIntercepted = true;
    }
  } catch {
    httpsOk = false;
  }

  // Probe 2: HTTP captive-portal check (if on Wi-Fi or HTTPS failed)
  let captiveDetected = httpsIntercepted;
  if (!captiveDetected && (net.type === Network.NetworkStateType.WIFI || !httpsOk)) {
    try {
      const httpRes = await fetchWithTimeout("http://connectivitycheck.gstatic.com/generate_204", 3000);
      if (httpRes.status !== 204) {
        captiveDetected = true;
      }
    } catch {
      // HTTP probe failed — handled below
    }
  }

  if (captiveDetected) {
    return {
      status: "captive_or_hijacked",
      severity: "danger",
      networkType,
      ipAddress,
      httpsVerified: httpsOk,
      captivePortalDetected: true,
      latencyMs: httpsLatency,
      title: "UNSAFE / CAPTIVE WI-FI DETECTED",
      detail: `Traffic on ${networkType} (${ipAddress}) is being redirected or intercepted (captive portal / MITM risk). Do NOT open banking, MoMo, or enter passwords on this network.`,
      checkedAt,
    };
  }

  if (!httpsOk) {
    return {
      status: "wifi_no_internet",
      severity: "danger",
      networkType,
      ipAddress,
      httpsVerified: false,
      captivePortalDetected: false,
      latencyMs: null,
      title: `Wrong Internet / HTTPS Blocked (${networkType})`,
      detail: `Connected to ${networkType} (${ipAddress}), but encrypted HTTPS verification failed. This network has no real internet or is blocking/intercepting TLS traffic.`,
      checkedAt,
    };
  }

  if (net.type === Network.NetworkStateType.WIFI) {
    return {
      status: "wifi_verified",
      severity: "safe",
      networkType: "WIFI",
      ipAddress,
      httpsVerified: true,
      captivePortalDetected: false,
      latencyMs: httpsLatency,
      title: `Wi-Fi HTTPS Verified (${ipAddress})`,
      detail: `Real TLS probe passed (${httpsLatency}ms) with no captive portal or HTTP redirect detected. Still avoid banking on unknown public hotspots.`,
      checkedAt,
    };
  }

  return {
    status: "cellular_verified",
    severity: "safe",
    networkType: "CELLULAR",
    ipAddress,
    httpsVerified: true,
    captivePortalDetected: false,
    latencyMs: httpsLatency,
    title: `Cellular HTTPS Verified (${httpsLatency}ms)`,
    detail: `Encrypted mobile carrier link verified (${ipAddress}) — isolated from local Wi-Fi sniffing.`,
    checkedAt,
  };
}

export function isDangerousNetwork(probe: NetworkSecurityProbe): boolean {
  return probe.status === "captive_or_hijacked" || probe.status === "wifi_no_internet";
}
