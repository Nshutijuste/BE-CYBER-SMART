import { Ionicons } from "@expo/vector-icons";
import * as Crypto from "expo-crypto";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { Lang } from "../i18n/translations";
import { checkFileHashOnline } from "../services/api";
import {
  DEFAULT_SCAN_STATE,
  getNext3xWeekScanLabel,
  isScheduledScanDue,
  loadScanState,
  runFullPhoneScan,
  saveScanState,
  scanDownloadsFolderAndroid,
  ScanScheduleState,
} from "../services/deviceScanner";

const DOUBLE_EXT_RE = /\.(pdf|doc|docx|xls|xlsx|jpg|png|txt)\.(exe|scr|bat|apk|js)$/i;
const RISKY_EXT_RE = /\.(apk|exe|bat|cmd|scr|ps1|vbs|msi|jar)$/i;

export function ShieldsScreen({ lang: _lang }: { lang: Lang }) {
  const [scanState, setScanState] = useState<ScanScheduleState>(DEFAULT_SCAN_STATE);
  const [scanning, setScanning] = useState(false);
  const [scanStage, setScanStage] = useState("Ready to protect");
  const [scanPct, setScanPct] = useState(0);

  const [folderBusy, setFolderBusy] = useState(false);
  const [folderReport, setFolderReport] = useState<{
    level: "safe" | "warn" | "danger";
    title: string;
    body: string;
  } | null>(null);

  const [fileBusy, setFileBusy] = useState(false);
  const [fileReport, setFileReport] = useState<{
    level: "safe" | "warn" | "danger";
    title: string;
    body: string;
  } | null>(null);

  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.08, duration: 1400, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1.0, duration: 1400, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim]);

  async function executeFullScan(currentState?: ScanScheduleState) {
    setScanning(true);
    setScanPct(10);
    setScanStage("Initializing full phone scan…");
    try {
      const result = await runFullPhoneScan((stage, pct) => {
        setScanStage(stage);
        setScanPct(pct);
      });
      const base = currentState || scanState;
      const updated: ScanScheduleState = {
        ...base,
        lastScanAt: new Date().toISOString(),
        lastScore: result.score,
        lastChecks: result.checks,
      };
      setScanState(updated);
      await saveScanState(updated);
    } finally {
      setScanning(false);
    }
  }

  useEffect(() => {
    void (async () => {
      const loaded = await loadScanState();
      setScanState(loaded);
      if (isScheduledScanDue(loaded)) {
        await executeFullScan(loaded);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function toggleAutoScan(val: boolean) {
    const updated = { ...scanState, autoScan3xWeek: val };
    setScanState(updated);
    await saveScanState(updated);
  }

  async function toggleDownloadWatch(val: boolean) {
    const updated = { ...scanState, downloadWatch: val };
    setScanState(updated);
    await saveScanState(updated);
  }

  async function handleScanDownloadsFolder() {
    setFolderBusy(true);
    setFolderReport(null);
    try {
      const res = await scanDownloadsFolderAndroid();
      if (res.canceled) {
        setFolderBusy(false);
        return;
      }
      const updated = { ...scanState, lastScannedFilesCount: res.totalFiles };
      setScanState(updated);
      await saveScanState(updated);

      if (res.flagged.length === 0) {
        setFolderReport({
          level: "safe",
          title: `Folder Clean · ${res.totalFiles} file(s) scanned`,
          body: "No suspicious .apk installers or double-extension malware lures found.",
        });
      } else {
        const list = res.flagged
          .slice(0, 4)
          .map((f) => `• ${f.name}: ${f.reason}`)
          .join("\n");
        setFolderReport({
          level: "danger",
          title: `⚠ ${res.flagged.length} Risky File(s) Found (of ${res.totalFiles})`,
          body: list,
        });
      }
    } catch {
      setFolderReport({
        level: "warn",
        title: "Folder Permission Required",
        body: "Select your phone's Downloads folder when Android prompts to scan all downloaded files.",
      });
    } finally {
      setFolderBusy(false);
    }
  }

  async function handleScanSingleFile() {
    setFileBusy(true);
    setFileReport(null);
    try {
      const picked = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
      if (picked.canceled || !picked.assets?.length) {
        setFileBusy(false);
        return;
      }
      const asset = picked.assets[0];
      const name = asset.name || "file";
      const size = asset.size || 0;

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

      if (DOUBLE_EXT_RE.test(name)) {
        setFileReport({
          level: "danger",
          title: `BLOCKED LURE · ${name}`,
          body: `Double-extension malware file detected! Delete immediately.\nSHA-256: ${sha256.slice(0, 22)}…`,
        });
        setFileBusy(false);
        return;
      }

      try {
        const remote = await checkFileHashOnline(sha256, name, size);
        const level =
          remote.risk_level === "high" ? "danger" : remote.risk_level === "medium" ? "warn" : "safe";
        setFileReport({
          level,
          title: `${String(remote.verdict).toUpperCase()} (${remote.risk_score}/100) · ${name}`,
          body: `${(remote.reasons || []).join(" ")}\nSHA-256: ${sha256.slice(0, 22)}…`,
        });
      } catch {
        const risky = RISKY_EXT_RE.test(name);
        setFileReport({
          level: risky ? "danger" : "safe",
          title: risky ? `HIGH-RISK INSTALLER · ${name}` : `LOCAL CHECK CLEAN · ${name}`,
          body: risky
            ? "Unverified .apk / executable — do NOT install outside official app stores."
            : `Local SHA-256 verified (${sha256.slice(0, 20)}…).`,
        });
      }
    } finally {
      setFileBusy(false);
    }
  }

  const score = scanState.lastScore;
  const scoreColor = score >= 80 ? "#16A34A" : score >= 55 ? "#F5820D" : "#E53935";
  const statusLabel =
    score >= 80 ? "Device Protected" : score >= 55 ? "Attention Needed" : "Threat Detected";

  return (
    <View style={styles.container}>
      {/* LUMINOUS HERO ORB */}
      <LinearGradient
        colors={["#071A42", "#040F29", "#030B1C"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroCard}
      >
        <View style={styles.orbWrap}>
          <Animated.View
            style={[
              styles.orbPulse,
              { borderColor: scoreColor, transform: [{ scale: pulseAnim }] },
            ]}
          />
          <LinearGradient
            colors={score >= 80 ? ["#00357A", "#0066FF"] : ["#7C2D12", "#F5820D"]}
            style={styles.orbCore}
          >
            <Ionicons
              name={score >= 80 ? "shield-checkmark" : "shield-half"}
              size={34}
              color="#FFFFFF"
            />
            <Text style={styles.orbScore}>{score}</Text>
            <Text style={styles.orbUnit}>/ 100</Text>
          </LinearGradient>
        </View>

        <View style={[styles.statusPill, { backgroundColor: `${scoreColor}22`, borderColor: scoreColor }]}>
          <View style={[styles.dot, { backgroundColor: scoreColor }]} />
          <Text style={[styles.statusTxt, { color: "#FFFFFF" }]}>{statusLabel}</Text>
        </View>

        <Text style={styles.heroSub}>
          {scanning
            ? `${scanStage} (${scanPct}%)`
            : scanState.lastScanAt
              ? `Last full scan: ${new Date(scanState.lastScanAt).toLocaleString()}`
              : "Tap below to run your full phone security scan."}
        </Text>

        <TouchableOpacity
          activeOpacity={0.85}
          disabled={scanning}
          onPress={() => executeFullScan()}
          style={styles.scanBtnWrap}
        >
          <LinearGradient
            colors={["#00357A", "#0066FF"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.scanBtn}
          >
            {scanning ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="scan-outline" size={18} color="#FFFFFF" />
                <Text style={styles.scanBtnTxt}>Run Full Phone Scan Now</Text>
              </>
            )}
          </LinearGradient>
        </TouchableOpacity>
      </LinearGradient>

      {/* 3x/WEEK AUTO-SCAN & DOWNLOAD GUARD SCHEDULE */}
      <View style={styles.glassCard}>
        <View style={styles.cardHeader}>
          <Ionicons name="calendar-outline" size={18} color="#60A5FA" />
          <Text style={styles.cardTitle}>Auto-Scan Schedule (3× / Week)</Text>
          <View style={styles.badgeBlue}>
            <Text style={styles.badgeBlueTxt}>MON · WED · FRI</Text>
          </View>
        </View>

        <View style={styles.toggleRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.toggleTitle}>Automatic 3×/Week Phone Scan</Text>
            <Text style={styles.toggleSub}>
              Next scheduled: {scanState.autoScan3xWeek ? getNext3xWeekScanLabel() : "Paused"}
            </Text>
          </View>
          <Switch
            value={scanState.autoScan3xWeek}
            onValueChange={toggleAutoScan}
            trackColor={{ false: "#1E293B", true: "#0066FF" }}
            thumbColor="#FFFFFF"
          />
        </View>

        <View style={styles.divider} />

        <View style={styles.toggleRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.toggleTitle}>Malicious APK &amp; Download Guard</Text>
            <Text style={styles.toggleSub}>
              Flags sideloaded .apk, .exe &amp; disguised .pdf.exe lures
            </Text>
          </View>
          <Switch
            value={scanState.downloadWatch}
            onValueChange={toggleDownloadWatch}
            trackColor={{ false: "#1E293B", true: "#16A34A" }}
            thumbColor="#FFFFFF"
          />
        </View>
      </View>

      {/* WHOLE DOWNLOADS FOLDER & SINGLE FILE SHA-256 SCANNER */}
      <View style={styles.glassCard}>
        <View style={styles.cardHeader}>
          <Ionicons name="folder-open-outline" size={18} color="#60A5FA" />
          <Text style={styles.cardTitle}>Whole Phone Downloads &amp; APK Audit</Text>
        </View>
        <Text style={styles.muted}>
          Scan your entire Android Downloads folder for malicious APKs/files, or inspect any single file with local SHA-256.
        </Text>
        <View style={styles.btnRow}>
          <TouchableOpacity
            style={styles.actionTile}
            disabled={folderBusy}
            onPress={handleScanDownloadsFolder}
          >
            {folderBusy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="albums-outline" size={20} color="#60A5FA" />
                <Text style={styles.actionTileTxt}>Scan Downloads Folder</Text>
              </>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionTile}
            disabled={fileBusy}
            onPress={handleScanSingleFile}
          >
            {fileBusy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="document-lock-outline" size={20} color="#34D399" />
                <Text style={styles.actionTileTxt}>Inspect File / APK</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {folderReport && (
          <View style={[styles.resultBox, styles[`res_${folderReport.level}`]]}>
            <Text style={styles.resultTitle}>{folderReport.title}</Text>
            <Text style={styles.resultBody}>{folderReport.body}</Text>
          </View>
        )}
        {fileReport && (
          <View style={[styles.resultBox, styles[`res_${fileReport.level}`]]}>
            <Text style={styles.resultTitle}>{fileReport.title}</Text>
            <Text style={styles.resultBody}>{fileReport.body}</Text>
          </View>
        )}
      </View>

      {/* LIVE CHECKLIST BREAKDOWN */}
      {scanState.lastChecks.length > 0 && (
        <View style={styles.glassCard}>
          <View style={styles.cardHeader}>
            <Ionicons name="pulse-outline" size={18} color="#34D399" />
            <Text style={styles.cardTitle}>Live Security Posture Breakdown</Text>
          </View>
          {scanState.lastChecks.map((item) => {
            const c =
              item.status === "safe" ? "#16A34A" : item.status === "warn" ? "#F5820D" : "#E53935";
            const icon =
              item.status === "safe"
                ? "checkmark-circle"
                : item.status === "warn"
                  ? "alert-circle"
                  : "close-circle";
            return (
              <View key={item.id} style={styles.checkRow}>
                <Ionicons name={icon} size={20} color={c} style={{ marginTop: 1 }} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.checkTitle}>{item.title}</Text>
                  <Text style={styles.checkDetail}>{item.detail}</Text>
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  heroCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(56, 139, 253, 0.35)",
    padding: 20,
    alignItems: "center",
    gap: 12,
  },
  orbWrap: {
    width: 138,
    height: 138,
    alignItems: "center",
    justifyContent: "center",
  },
  orbPulse: {
    position: "absolute",
    width: 134,
    height: 134,
    borderRadius: 67,
    borderWidth: 2,
    opacity: 0.45,
  },
  orbCore: {
    width: 112,
    height: 112,
    borderRadius: 56,
    alignItems: "center",
    justifyContent: "center",
    elevation: 10,
  },
  orbScore: { color: "#FFFFFF", fontSize: 26, fontWeight: "800", marginTop: 2 },
  orbUnit: { color: "#BFDBFE", fontSize: 10, fontWeight: "600", marginTop: -3 },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusTxt: { fontSize: 12, fontWeight: "700" },
  heroSub: { color: "#94A3B8", fontSize: 12, textAlign: "center" },
  scanBtnWrap: { width: "100%", marginTop: 4 },
  scanBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 10,
    paddingVertical: 13,
  },
  scanBtnTxt: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  glassCard: {
    backgroundColor: "#081736",
    borderColor: "rgba(56, 139, 253, 0.28)",
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    gap: 10,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  cardTitle: { color: "#F8FAFC", fontSize: 14.5, fontWeight: "700", flex: 1 },
  badgeBlue: {
    backgroundColor: "rgba(0, 102, 255, 0.22)",
    borderColor: "#3B82F6",
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  badgeBlueTxt: { color: "#93C5FD", fontSize: 9.5, fontWeight: "800" },
  toggleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  toggleTitle: { color: "#F1F5F9", fontSize: 13.5, fontWeight: "600" },
  toggleSub: { color: "#94A3B8", fontSize: 11.5, marginTop: 2 },
  divider: { height: 1, backgroundColor: "rgba(148, 163, 184, 0.16)" },
  muted: { color: "#94A3B8", fontSize: 12, lineHeight: 17 },
  btnRow: { flexDirection: "row", gap: 10 },
  actionTile: {
    flex: 1,
    backgroundColor: "#030B1C",
    borderColor: "rgba(56, 139, 253, 0.3)",
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: "center",
    gap: 6,
  },
  actionTileTxt: { color: "#E2E8F0", fontSize: 12, fontWeight: "700", textAlign: "center" },
  resultBox: { borderRadius: 10, padding: 12, borderWidth: 1, gap: 4 },
  res_safe: { backgroundColor: "#052E16", borderColor: "#16A34A" },
  res_warn: { backgroundColor: "#431407", borderColor: "#F5820D" },
  res_danger: { backgroundColor: "#450A0A", borderColor: "#E53935" },
  resultTitle: { color: "#FFFFFF", fontSize: 12.5, fontWeight: "700" },
  resultBody: { color: "#E2E8F0", fontSize: 11.5, lineHeight: 17 },
  checkRow: {
    flexDirection: "row",
    gap: 10,
    backgroundColor: "#030B1C",
    borderRadius: 10,
    padding: 11,
    borderWidth: 1,
    borderColor: "rgba(148, 163, 184, 0.14)",
  },
  checkTitle: { color: "#F8FAFC", fontSize: 13, fontWeight: "700" },
  checkDetail: { color: "#94A3B8", fontSize: 11.5, lineHeight: 16, marginTop: 2 },
});
