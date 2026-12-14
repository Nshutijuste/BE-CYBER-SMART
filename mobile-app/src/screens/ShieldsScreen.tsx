import * as Clipboard from "expo-clipboard";
import * as Crypto from "expo-crypto";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import * as Network from "expo-network";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { Lang } from "../i18n/translations";
import { checkFileHashOnline, checkUrlOnline, sendDeviceHeartbeat } from "../services/api";
import { analyzeMobileMessageOffline } from "../services/offlineGuard";

const RISKY_EXT_RE = /\.(apk|exe|bat|cmd|scr|ps1|vbs|msi|jar)$/i;
const DOUBLE_EXT_RE = /\.(pdf|doc|docx|xls|xlsx|jpg|png|txt)\.(exe|scr|bat|apk|js)$/i;

export function ShieldsScreen({ lang: _lang }: { lang: Lang }) {
  const [wifiStatus, setWifiStatus] = useState<{
    level: "low" | "medium" | "high";
    title: string;
    detail: string;
  }>({ level: "low", title: "Inspecting network…", detail: "Checking Wi-Fi & cellular transport." });

  const [fileBusy, setFileBusy] = useState(false);
  const [fileResult, setFileResult] = useState<{
    level: "low" | "medium" | "high";
    title: string;
    body: string;
  } | null>(null);

  const [clipBusy, setClipBusy] = useState(false);
  const [clipResult, setClipResult] = useState<{
    level: "low" | "medium" | "high";
    title: string;
    body: string;
  } | null>(null);

  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  async function auditNetwork() {
    try {
      const state = await Network.getNetworkStateAsync();
      const ip = await Network.getIpAddressAsync();
      const isWifi = state.type === Network.NetworkStateType.WIFI;
      const connected = Boolean(state.isConnected);

      if (!connected) {
        setWifiStatus({
          level: "medium",
          title: "OFFLINE — Offline Shields Active",
          detail: "On-device MoMo SMS & USSD shields continue protecting you without internet.",
        });
        return;
      }

      if (isWifi) {
        setWifiStatus({
          level: "medium",
          title: `CONNECTED TO WI-FI (${ip})`,
          detail:
            "Wi-Fi Caution: If this is public/cafe/hotel Wi-Fi without WPA3/WPA2 password, avoid Mobile Money or banking logins unless using a trusted VPN. Always verify HTTPS lock.",
        });
      } else {
        setWifiStatus({
          level: "low",
          title: `ENCRYPTED CELLULAR (${state.type} · ${ip})`,
          detail:
            "Cellular carrier link active — safer than open public Wi-Fi against local Wi-Fi Evil-Twin sniffing.",
        });
      }
    } catch {
      setWifiStatus({
        level: "medium",
        title: "Network Check Unavailable",
        detail: "Could not read network interface state.",
      });
    }
  }

  useEffect(() => {
    void auditNetwork();
  }, []);

  async function handleScanFile() {
    setFileBusy(true);
    setFileResult(null);
    try {
      const picked = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
      if (picked.canceled || !picked.assets?.length) {
        setFileBusy(false);
        return;
      }
      const asset = picked.assets[0];
      const name = asset.name || "unknown";
      const size = asset.size || 0;

      // Read small/medium files (<10MB) to compute local SHA-256 (file NEVER leaves the phone!)
      let sha256 = "";
      if (size <= 10 * 1024 * 1024) {
        const b64 = await FileSystem.readAsStringAsync(asset.uri, {
          encoding: FileSystem.EncodingType.Base64,
        });
        sha256 = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, b64);
      } else {
        sha256 = await Crypto.digestStringAsync(
          Crypto.CryptoDigestAlgorithm.SHA256,
          `${name}:${size}`,
        );
      }

      // Immediate offline double-extension / APK check
      if (DOUBLE_EXT_RE.test(name)) {
        setFileResult({
          level: "high",
          title: `DANGER — DOUBLE-EXTENSION LURE (${name})`,
          body: `Do NOT open this file! Disguised executable detected.\nSHA-256: ${sha256.slice(0, 24)}…`,
        });
        setFileBusy(false);
        return;
      }

      try {
        const remote = await checkFileHashOnline(sha256, name, size);
        const level =
          remote.risk_level === "high" ? "high" : remote.risk_level === "medium" ? "medium" : "low";
        setFileResult({
          level,
          title: `${String(remote.verdict).toUpperCase()} (${remote.risk_score}/100) · ${name}`,
          body: `${(remote.reasons || []).join(" ")}\nSHA-256: ${sha256.slice(0, 24)}…`,
        });
      } catch {
        const risky = RISKY_EXT_RE.test(name);
        setFileResult({
          level: risky ? "high" : "low",
          title: risky ? `HIGH-RISK INSTALLER (${name})` : `OFFLINE CHECK CLEAN (${name})`,
          body: risky
            ? "Unverified .apk / executable file — do NOT install unless from Google Play or an official bank app."
            : `Local SHA-256 computed (${sha256.slice(0, 20)}…). No risky extension detected.`,
        });
      }
    } catch {
      setFileResult({
        level: "medium",
        title: "File Inspection Error",
        body: "Could not read selected file. Try choosing a file from Downloads.",
      });
    } finally {
      setFileBusy(false);
    }
  }

  async function handleInspectClipboard() {
    setClipBusy(true);
    setClipResult(null);
    try {
      const text = (await Clipboard.getStringAsync()).trim();
      if (!text) {
        setClipResult({
          level: "low",
          title: "Clipboard Empty",
          body: "Nothing currently copied to your clipboard.",
        });
        return;
      }
      if (text.startsWith("http://") || text.startsWith("https://")) {
        try {
          const data = await checkUrlOnline(text);
          const level =
            data.risk_level === "high" ? "high" : data.risk_level === "medium" ? "medium" : "low";
          setClipResult({
            level,
            title: `CLIPBOARD LINK: ${String(data.verdict).toUpperCase()} (${data.risk_score}/100)`,
            body: (data.reasons || []).join(" "),
          });
          return;
        } catch {
          // fallback to offline classifier
        }
      }
      const offline = analyzeMobileMessageOffline(text);
      setClipResult({
        level: offline.riskLevel,
        title: `CLIPBOARD: ${offline.riskLevel.toUpperCase()} (${offline.riskScore}/100)`,
        body: offline.reasons.join(" "),
      });
    } finally {
      setClipBusy(false);
    }
  }

  async function handleSyncHeartbeat() {
    setSyncMsg("Syncing zero-PII status…");
    try {
      const deviceHash = await Crypto.digestStringAsync(
        Crypto.CryptoDigestAlgorithm.SHA256,
        "bcs-samsung-galaxy-s10-plus-device",
      );
      const res = await sendDeviceHeartbeat(deviceHash);
      setSyncMsg(`✓ Protected device synced (${res.platform}) at ${String(res.last_seen).slice(11, 19)} UTC`);
    } catch {
      setSyncMsg("API unreachable — check USB adb reverse & backend.");
    }
  }

  return (
    <View style={styles.container}>
      {/* 1. Wi-Fi & Network Security Shield */}
      <View style={styles.card}>
        <View style={styles.rowHeader}>
          <Text style={styles.cardTitle}>Wi-Fi &amp; Network Security Shield</Text>
          <TouchableOpacity style={styles.smallBtn} onPress={auditNetwork}>
            <Text style={styles.smallBtnTxt}>Re-Check</Text>
          </TouchableOpacity>
        </View>
        <View style={[styles.resultBox, styles[`level_${wifiStatus.level}`]]}>
          <Text style={styles.resultTitle}>{wifiStatus.title}</Text>
          <Text style={styles.resultBody}>{wifiStatus.detail}</Text>
        </View>
      </View>

      {/* 2. Phishing File & APK Scanner */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Phishing File &amp; APK Scanner (SHA-256)</Text>
        <Text style={styles.sub}>
          Inspect any downloaded .apk, .pdf, or attachment before opening it. Files are hashed locally — never uploaded.
        </Text>
        <TouchableOpacity style={styles.primaryBtn} disabled={fileBusy} onPress={handleScanFile}>
          {fileBusy ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.btnText}>Pick &amp; Scan File from Phone</Text>
          )}
        </TouchableOpacity>
        {fileResult && (
          <View style={[styles.resultBox, styles[`level_${fileResult.level}`]]}>
            <Text style={styles.resultTitle}>{fileResult.title}</Text>
            <Text style={styles.resultBody}>{fileResult.body}</Text>
          </View>
        )}
      </View>

      {/* 3. Clipboard Scam & Clipper Guard */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Clipboard Link &amp; MoMo Scam Guard</Text>
        <Text style={styles.sub}>
          Check a copied link or MoMo message before pasting or tapping it.
        </Text>
        <TouchableOpacity
          style={styles.secondaryBtn}
          disabled={clipBusy}
          onPress={handleInspectClipboard}
        >
          {clipBusy ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.btnText}>Scan Clipboard Now</Text>
          )}
        </TouchableOpacity>
        {clipResult && (
          <View style={[styles.resultBox, styles[`level_${clipResult.level}`]]}>
            <Text style={styles.resultTitle}>{clipResult.title}</Text>
            <Text style={styles.resultBody}>{clipResult.body}</Text>
          </View>
        )}
      </View>

      {/* 4. Fleet Heartbeat */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Command Center Fleet Sync (Zero-PII)</Text>
        <TouchableOpacity style={styles.secondaryBtn} onPress={handleSyncHeartbeat}>
          <Text style={styles.btnText}>Send Protected Heartbeat</Text>
        </TouchableOpacity>
        {syncMsg ? <Text style={styles.syncTxt}>{syncMsg}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  card: {
    backgroundColor: "#081736",
    borderColor: "#1E3A8A",
    borderWidth: 1,
    borderRadius: 8,
    padding: 16,
    gap: 10,
  },
  rowHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cardTitle: { color: "#F8FAFC", fontSize: 15, fontWeight: "700", flex: 1 },
  sub: { color: "#93C5FD", fontSize: 12, lineHeight: 17 },
  smallBtn: {
    backgroundColor: "#1D64EC",
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  smallBtnTxt: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  primaryBtn: {
    backgroundColor: "#0066FF",
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  secondaryBtn: {
    backgroundColor: "#1D64EC",
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  btnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },
  resultBox: { borderRadius: 8, padding: 12, borderWidth: 1 },
  level_low: { backgroundColor: "#052E16", borderColor: "#16A34A" },
  level_medium: { backgroundColor: "#431407", borderColor: "#F5820D" },
  level_high: { backgroundColor: "#450A0A", borderColor: "#E53935" },
  resultTitle: { color: "#FFFFFF", fontWeight: "700", fontSize: 13, marginBottom: 4 },
  resultBody: { color: "#E2E8F0", fontSize: 12, lineHeight: 18 },
  syncTxt: { color: "#86EFAC", fontSize: 12 },
});
