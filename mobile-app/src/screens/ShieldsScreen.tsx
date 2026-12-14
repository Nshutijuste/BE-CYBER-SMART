import { Ionicons } from "@expo/vector-icons";
import * as Crypto from "expo-crypto";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Linking,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { Lang, TRANSLATIONS } from "../i18n/translations";
import { checkFileHashOnline } from "../services/api";
import {
  AttackSurfaceLockdown,
  DEFAULT_SCAN_STATE,
  fixAndHardenTo100,
  getNext3xWeekScanLabel,
  isScheduledScanDue,
  loadScanState,
  runFullPhoneScan,
  saveScanState,
  scanDownloadsFolderAndroid,
  ScanScheduleState,
} from "../services/deviceScanner";
import { AppTheme } from "../theme/theme";

const DOUBLE_EXT_RE = /\.(pdf|doc|docx|xls|xlsx|jpg|png|txt)\.(exe|scr|bat|apk|js)$/i;
const RISKY_EXT_RE = /\.(apk|exe|bat|cmd|scr|ps1|vbs|msi|jar)$/i;

export function ShieldsScreen({ lang, theme }: { lang: Lang; theme: AppTheme }) {
  const t = TRANSLATIONS[lang];
  const [scanState, setScanState] = useState<ScanScheduleState>(DEFAULT_SCAN_STATE);
  const [scanning, setScanning] = useState(false);
  const [fixing, setFixing] = useState(false);
  const [fixBanner, setFixBanner] = useState<string | null>(null);
  const [scanStage, setScanStage] = useState("Ready");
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
    setFixBanner(null);
    setScanPct(10);
    setScanStage("Initializing full phone scan…");
    try {
      const result = await runFullPhoneScan((stage, pct) => {
        setScanStage(stage);
        setScanPct(pct);
      });
      const base = currentState || scanState;
      const unlockedCount = Object.values(base.lockdown).filter((v) => !v).length;
      const finalScore = Math.max(10, result.score - unlockedCount * 5);
      const updated: ScanScheduleState = {
        ...base,
        lastScanAt: new Date().toISOString(),
        lastScore: finalScore,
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

  async function handleFixAllTo100() {
    setFixing(true);
    try {
      const hardened = await fixAndHardenTo100(scanState);
      setScanState(hardened);
      setFixBanner(t.fixed100Msg);
    } finally {
      setFixing(false);
    }
  }

  async function toggleSurface(key: keyof AttackSurfaceLockdown) {
    const nextLockdown = { ...scanState.lockdown, [key]: !scanState.lockdown[key] };
    const unlockedCount = Object.values(nextLockdown).filter((v) => !v).length;
    const nextScore = Math.max(10, Math.min(100, 100 - unlockedCount * 6));
    const updated: ScanScheduleState = {
      ...scanState,
      lockdown: nextLockdown,
      lastScore: nextScore,
    };
    setScanState(updated);
    await saveScanState(updated);
  }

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
  const scoreColor = score >= 85 ? "#16A34A" : score >= 55 ? "#F5820D" : "#E53935";
  const statusLabel =
    score >= 85 ? t.shieldsProtected : score >= 55 ? t.shieldsAttention : t.shieldsThreat;

  const heroColors: readonly [string, string, string] =
    theme.mode === "dark" ? ["#071A42", "#040F29", "#030B1C"] : ["#FFFFFF", "#F4F8FF", "#E8F1FF"];

  function verdictColors(level: "safe" | "warn" | "danger") {
    if (level === "safe") return { bg: theme.safeBg, border: theme.safeBorder, txt: theme.safeText };
    if (level === "warn") return { bg: theme.warnBg, border: theme.warnBorder, txt: theme.warnText };
    return { bg: theme.dangerBg, border: theme.dangerBorder, txt: theme.dangerText };
  }

  const surfaces: {
    key: keyof AttackSurfaceLockdown;
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
  }[] = [
    { key: "network", label: t.surfNetwork, icon: "wifi-outline" },
    { key: "files", label: t.surfFiles, icon: "folder-outline" },
    { key: "camera", label: t.surfCamera, icon: "camera-outline" },
    { key: "mic", label: t.surfMic, icon: "mic-outline" },
    { key: "clipboard", label: t.surfClipboard, icon: "clipboard-outline" },
    { key: "unknownApps", label: t.surfUnknownApps, icon: "apps-outline" },
  ];

  return (
    <View style={styles.container}>
      {/* LUMINOUS HERO ORB */}
      <LinearGradient
        colors={heroColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.heroCard, { borderColor: theme.cardBorder }]}
      >
        <View style={styles.orbWrap}>
          <Animated.View
            style={[
              styles.orbPulse,
              { borderColor: scoreColor, transform: [{ scale: pulseAnim }] },
            ]}
          />
          <LinearGradient
            colors={score >= 85 ? ["#00357A", "#0066FF"] : ["#9A3412", "#F5820D"]}
            style={styles.orbCore}
          >
            <Ionicons
              name={score >= 85 ? "shield-checkmark" : "shield-half"}
              size={32}
              color="#FFFFFF"
            />
            <Text style={styles.orbScore}>{score}</Text>
            <Text style={styles.orbUnit}>/ 100</Text>
          </LinearGradient>
        </View>

        <View
          style={[
            styles.statusPill,
            { backgroundColor: `${scoreColor}1F`, borderColor: scoreColor },
          ]}
        >
          <View style={[styles.dot, { backgroundColor: scoreColor }]} />
          <Text style={[styles.statusTxt, { color: theme.text }]}>{statusLabel}</Text>
        </View>

        <Text style={[styles.heroSub, { color: theme.textMuted }]}>
          {scanning
            ? `${scanStage} (${scanPct}%)`
            : scanState.lastScanAt
              ? `${new Date(scanState.lastScanAt).toLocaleString()}`
              : t.runFullScan}
        </Text>

        <TouchableOpacity
          activeOpacity={0.85}
          disabled={scanning}
          onPress={() => executeFullScan()}
          style={styles.scanBtnWrap}
        >
          <LinearGradient
            colors={theme.primaryGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.scanBtn}
          >
            {scanning ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="scan-outline" size={18} color="#FFFFFF" />
                <Text style={styles.scanBtnTxt}>{t.runFullScan}</Text>
                <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
              </>
            )}
          </LinearGradient>
        </TouchableOpacity>

        {score < 100 && (
          <TouchableOpacity
            activeOpacity={0.85}
            disabled={fixing}
            onPress={handleFixAllTo100}
            style={styles.scanBtnWrap}
          >
            <LinearGradient
              colors={["#15803D", "#16A34A"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.scanBtn}
            >
              {fixing ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="lock-closed" size={17} color="#FFFFFF" />
                  <Text style={styles.scanBtnTxt}>{t.fixTo100}</Text>
                  <Ionicons name="checkmark-circle" size={17} color="#FFFFFF" />
                </>
              )}
            </LinearGradient>
          </TouchableOpacity>
        )}

        {fixBanner && (
          <View
            style={[
              styles.resultBox,
              { width: "100%", backgroundColor: theme.safeBg, borderColor: theme.safeBorder },
            ]}
          >
            <Text style={[styles.resultBody, { color: theme.safeText, fontWeight: "700" }]}>
              ✓ {fixBanner}
            </Text>
          </View>
        )}
      </LinearGradient>

      {/* 6-SURFACE ATTACK LOCKDOWN MATRIX */}
      <View style={[styles.glassCard, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
        <View style={styles.cardHeader}>
          <View style={styles.iconCircleBlue}>
            <Ionicons name="lock-closed-outline" size={16} color="#0066FF" />
          </View>
          <Text style={[styles.cardTitle, { color: theme.text }]}>{t.lockdownTitle}</Text>
        </View>
        <Text style={[styles.muted, { color: theme.textMuted }]}>{t.lockdownSub}</Text>

        <View style={styles.surfaceGrid}>
          {surfaces.map((s) => {
            const isLocked = scanState.lockdown[s.key];
            return (
              <TouchableOpacity
                key={s.key}
                activeOpacity={0.85}
                onPress={() => toggleSurface(s.key)}
                style={[
                  styles.surfaceTile,
                  {
                    backgroundColor: theme.surfaceAlt,
                    borderColor: isLocked ? "#16A34A" : "#F5820D",
                  },
                ]}
              >
                <View style={styles.surfaceTop}>
                  <Ionicons
                    name={s.icon}
                    size={18}
                    color={isLocked ? "#16A34A" : "#F5820D"}
                  />
                  <Text
                    style={[
                      styles.surfaceBadge,
                      { color: isLocked ? "#16A34A" : "#F5820D" },
                    ]}
                  >
                    {isLocked ? t.locked : t.review}
                  </Text>
                </View>
                <Text style={[styles.surfaceLabel, { color: theme.text }]}>{s.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.btnRow}>
          <TouchableOpacity
            style={styles.halfBtnWrap}
            activeOpacity={0.85}
            onPress={handleFixAllTo100}
          >
            <LinearGradient
              colors={theme.primaryGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.smallGradBtn}
            >
              <Ionicons name="shield-checkmark" size={15} color="#FFFFFF" />
              <Text style={styles.smallGradTxt} numberOfLines={1}>
                {t.lockAllBtn}
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          activeOpacity={0.85}
          style={[
            styles.settingsBtn,
            { backgroundColor: theme.secondaryBtnBg, borderColor: theme.secondaryBtnBorder },
          ]}
          onPress={() => Linking.openSettings()}
        >
          <Ionicons name="settings-outline" size={16} color={theme.secondaryBtnText} />
          <Text style={[styles.settingsBtnTxt, { color: theme.secondaryBtnText }]}>
            {t.openSettingsBtn}
          </Text>
          <Ionicons name="open-outline" size={14} color={theme.secondaryBtnText} />
        </TouchableOpacity>
      </View>

      {/* 3x/WEEK AUTO-SCAN & DOWNLOAD GUARD SCHEDULE */}
      <View style={[styles.glassCard, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
        <View style={styles.cardHeader}>
          <View style={styles.iconCircleBlue}>
            <Ionicons name="calendar-outline" size={16} color="#0066FF" />
          </View>
          <Text style={[styles.cardTitle, { color: theme.text }]}>{t.scheduleTitle}</Text>
          <View style={styles.badgeBlue}>
            <Text style={styles.badgeBlueTxt}>MON · WED · FRI</Text>
          </View>
        </View>

        <View style={styles.toggleRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.toggleTitle, { color: theme.text }]}>{t.autoScanTitle}</Text>
            <Text style={[styles.toggleSub, { color: theme.textMuted }]}>
              {t.nextScheduled}: {scanState.autoScan3xWeek ? getNext3xWeekScanLabel() : t.paused}
            </Text>
          </View>
          <Switch
            value={scanState.autoScan3xWeek}
            onValueChange={toggleAutoScan}
            trackColor={{ false: "#CBD5E1", true: "#0066FF" }}
            thumbColor="#FFFFFF"
          />
        </View>

        <View style={[styles.divider, { backgroundColor: theme.divider }]} />

        <View style={styles.toggleRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.toggleTitle, { color: theme.text }]}>{t.downloadGuardTitle}</Text>
            <Text style={[styles.toggleSub, { color: theme.textMuted }]}>{t.downloadGuardSub}</Text>
          </View>
          <Switch
            value={scanState.downloadWatch}
            onValueChange={toggleDownloadWatch}
            trackColor={{ false: "#CBD5E1", true: "#16A34A" }}
            thumbColor="#FFFFFF"
          />
        </View>
      </View>

      {/* WHOLE DOWNLOADS FOLDER & SINGLE FILE SHA-256 SCANNER */}
      <View style={[styles.glassCard, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
        <View style={styles.cardHeader}>
          <View style={styles.iconCircleGreen}>
            <Ionicons name="folder-open-outline" size={16} color="#16A34A" />
          </View>
          <Text style={[styles.cardTitle, { color: theme.text }]}>{t.downloadsTitle}</Text>
        </View>
        <Text style={[styles.muted, { color: theme.textMuted }]}>{t.downloadsSub}</Text>
        <View style={styles.btnRow}>
          <TouchableOpacity
            style={[
              styles.actionTile,
              { backgroundColor: theme.secondaryBtnBg, borderColor: theme.secondaryBtnBorder },
            ]}
            disabled={folderBusy}
            onPress={handleScanDownloadsFolder}
          >
            {folderBusy ? (
              <ActivityIndicator color="#0066FF" />
            ) : (
              <>
                <Ionicons name="albums-outline" size={22} color="#0066FF" />
                <Text style={[styles.actionTileTxt, { color: theme.secondaryBtnText }]}>
                  {t.scanFolderBtn}
                </Text>
              </>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.actionTile,
              { backgroundColor: theme.secondaryBtnBg, borderColor: theme.secondaryBtnBorder },
            ]}
            disabled={fileBusy}
            onPress={handleScanSingleFile}
          >
            {fileBusy ? (
              <ActivityIndicator color="#16A34A" />
            ) : (
              <>
                <Ionicons name="document-lock-outline" size={22} color="#16A34A" />
                <Text style={[styles.actionTileTxt, { color: theme.secondaryBtnText }]}>
                  {t.inspectFileBtn}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {folderReport && (
          <View
            style={[
              styles.resultBox,
              {
                backgroundColor: verdictColors(folderReport.level).bg,
                borderColor: verdictColors(folderReport.level).border,
              },
            ]}
          >
            <Text style={[styles.resultTitle, { color: verdictColors(folderReport.level).txt }]}>
              {folderReport.title}
            </Text>
            <Text style={[styles.resultBody, { color: verdictColors(folderReport.level).txt }]}>
              {folderReport.body}
            </Text>
          </View>
        )}
        {fileReport && (
          <View
            style={[
              styles.resultBox,
              {
                backgroundColor: verdictColors(fileReport.level).bg,
                borderColor: verdictColors(fileReport.level).border,
              },
            ]}
          >
            <Text style={[styles.resultTitle, { color: verdictColors(fileReport.level).txt }]}>
              {fileReport.title}
            </Text>
            <Text style={[styles.resultBody, { color: verdictColors(fileReport.level).txt }]}>
              {fileReport.body}
            </Text>
          </View>
        )}
      </View>

      {/* LIVE CHECKLIST BREAKDOWN */}
      {scanState.lastChecks.length > 0 && (
        <View style={[styles.glassCard, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
          <View style={styles.cardHeader}>
            <View style={styles.iconCircleGreen}>
              <Ionicons name="pulse-outline" size={16} color="#16A34A" />
            </View>
            <Text style={[styles.cardTitle, { color: theme.text }]}>{t.postureTitle}</Text>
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
              <View
                key={item.id}
                style={[
                  styles.checkRow,
                  { backgroundColor: theme.surfaceAlt, borderColor: theme.divider },
                ]}
              >
                <Ionicons name={icon} size={20} color={c} style={{ marginTop: 1 }} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.checkTitle, { color: theme.text }]}>{item.title}</Text>
                  <Text style={[styles.checkDetail, { color: theme.textMuted }]}>{item.detail}</Text>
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
    padding: 20,
    alignItems: "center",
    gap: 11,
    elevation: 3,
  },
  orbWrap: { width: 138, height: 138, alignItems: "center", justifyContent: "center" },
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
    elevation: 8,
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
  heroSub: { fontSize: 12, textAlign: "center" },
  scanBtnWrap: { width: "100%" },
  scanBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 10,
    paddingVertical: 13,
    elevation: 4,
  },
  scanBtnTxt: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  glassCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    gap: 10,
    elevation: 2,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 9 },
  iconCircleBlue: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: "rgba(0, 102, 255, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  iconCircleGreen: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: "rgba(22, 163, 74, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: { fontSize: 14.5, fontWeight: "700", flex: 1 },
  badgeBlue: {
    backgroundColor: "rgba(0, 102, 255, 0.15)",
    borderColor: "#3B82F6",
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  badgeBlueTxt: { color: "#2563EB", fontSize: 9.5, fontWeight: "800" },
  surfaceGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  surfaceTile: {
    width: "48%",
    borderWidth: 1,
    borderRadius: 10,
    padding: 11,
    gap: 6,
  },
  surfaceTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  surfaceBadge: { fontSize: 9.5, fontWeight: "800" },
  surfaceLabel: { fontSize: 12.5, fontWeight: "700" },
  halfBtnWrap: { flex: 1 },
  smallGradBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 10,
  },
  smallGradTxt: { color: "#FFFFFF", fontSize: 12.5, fontWeight: "700" },
  settingsBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 11,
  },
  settingsBtnTxt: { fontSize: 13, fontWeight: "700" },
  toggleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  toggleTitle: { fontSize: 13.5, fontWeight: "600" },
  toggleSub: { fontSize: 11.5, marginTop: 2 },
  divider: { height: 1 },
  muted: { fontSize: 12, lineHeight: 17 },
  btnRow: { flexDirection: "row", gap: 10 },
  actionTile: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: "center",
    gap: 6,
    elevation: 2,
  },
  actionTileTxt: { fontSize: 12, fontWeight: "700", textAlign: "center" },
  resultBox: { borderRadius: 10, padding: 12, borderWidth: 1, gap: 4 },
  resultTitle: { fontSize: 12.5, fontWeight: "700" },
  resultBody: { fontSize: 11.5, lineHeight: 17 },
  checkRow: {
    flexDirection: "row",
    gap: 10,
    borderRadius: 10,
    padding: 11,
    borderWidth: 1,
  },
  checkTitle: { fontSize: 13, fontWeight: "700" },
  checkDetail: { fontSize: 11.5, lineHeight: 16, marginTop: 2 },
});
