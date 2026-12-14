import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as IntentLauncher from "expo-intent-launcher";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useRef, useState } from "react";
import {
  AppState,
  Image,
  Linking,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  Vibration,
  View,
} from "react-native";

import { ThreatAlertData, ThreatAlertModal } from "./src/components/ThreatAlertModal";
import { Lang } from "./src/i18n/translations";
import { AlertsScreen } from "./src/screens/AlertsScreen";
import { AttackPanicScreen } from "./src/screens/AttackPanicScreen";
import { HomeScreen } from "./src/screens/HomeScreen";
import { ReportScreen } from "./src/screens/ReportScreen";
import { ShieldsScreen } from "./src/screens/ShieldsScreen";
import {
  ApiConnectionInfo,
  flushOfflineReports,
  getCustomApiBase,
  LAN_API_BASE,
  probeApiConnection,
  setCustomApiBase,
} from "./src/services/api";
import {
  isDangerousNetwork,
  NetworkSecurityProbe,
  probeNetworkSecurity,
} from "./src/services/networkGuard";
import { DARK_THEME, LIGHT_THEME, ThemeMode } from "./src/theme/theme";

type TabId = "shields" | "guard" | "panic" | "report" | "alerts";

const THEME_KEY = "bcs_mobile_theme_v1";

const NAV_ITEMS: { id: TabId; label: string; icon: keyof typeof Ionicons.glyphMap; danger?: boolean }[] = [
  { id: "shields", label: "Shields", icon: "shield-checkmark" },
  { id: "guard", label: "Scanner", icon: "search" },
  { id: "panic", label: "SOS", icon: "alert-circle", danger: true },
  { id: "report", label: "Report", icon: "document-text" },
  { id: "alerts", label: "Alerts", icon: "notifications" },
];

export default function App() {
  const [lang, setLang] = useState<Lang>("en");
  const [tab, setTab] = useState<TabId>("shields");
  const [mode, setMode] = useState<ThemeMode>("dark");

  const [netProbe, setNetProbe] = useState<NetworkSecurityProbe | null>(null);
  const [apiInfo, setApiInfo] = useState<ApiConnectionInfo>({
    online: false,
    activeBase: null,
    mode: "offline",
    latencyMs: null,
  });

  // Server URL settings modal
  const [serverModalVisible, setServerModalVisible] = useState(false);
  const [customUrlInput, setCustomUrlInput] = useState("");
  const [serverStatusNote, setServerStatusNote] = useState<string | null>(null);

  // Live Wrong-Internet Threat Modal
  const [netAlertModal, setNetAlertModal] = useState<ThreatAlertData>({
    visible: false,
    title: "",
    target: "",
    score: 0,
    reasons: [],
  });
  const lastAlertedNetSig = useRef<string>("");

  const theme = mode === "dark" ? DARK_THEME : LIGHT_THEME;

  async function runLiveGuards(forceApiRefresh = false) {
    const [probe, api] = await Promise.all([
      probeNetworkSecurity(),
      probeApiConnection(forceApiRefresh),
    ]);
    setNetProbe(probe);
    setApiInfo(api);

    if (api.online) {
      void flushOfflineReports();
    }

    if (isDangerousNetwork(probe)) {
      const sig = `${probe.status}:${probe.ipAddress}`;
      if (lastAlertedNetSig.current !== sig) {
        lastAlertedNetSig.current = sig;
        Vibration.vibrate([0, 260, 120, 260]);
        setNetAlertModal({
          visible: true,
          title: probe.title,
          target: `${probe.networkType} · ${probe.ipAddress}`,
          score: 92,
          reasons: [
            probe.detail,
            "Disconnect from this Wi-Fi or switch to Mobile Data before opening banking or MoMo apps.",
          ],
        });
      }
    } else {
      lastAlertedNetSig.current = "";
    }
  }

  useEffect(() => {
    void AsyncStorage.getItem(THEME_KEY).then((saved) => {
      if (saved === "light" || saved === "dark") setMode(saved);
    });
    void getCustomApiBase().then((u) => setCustomUrlInput(u));
    void runLiveGuards(true);

    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        void runLiveGuards(true);
      }
    });
    const timer = setInterval(() => {
      void runLiveGuards(false);
    }, 20_000);

    return () => {
      sub.remove();
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function toggleTheme() {
    const next: ThemeMode = mode === "dark" ? "light" : "dark";
    setMode(next);
    await AsyncStorage.setItem(THEME_KEY, next);
  }

  async function openWifiSettings() {
    if (Platform.OS === "android") {
      try {
        await IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.WIFI_SETTINGS);
        return;
      } catch {
        // fallback below
      }
    }
    await Linking.openSettings();
  }

  async function handleSaveServerUrl() {
    const saved = await setCustomApiBase(customUrlInput);
    setCustomUrlInput(saved);
    const check = await probeApiConnection(true);
    setApiInfo(check);
    setServerStatusNote(
      check.online
        ? `Connected to ${check.activeBase} (${check.latencyMs ?? 0}ms)`
        : "Server unreachable right now. On-device offline shields remain active.",
    );
  }

  const wrongInternet = netProbe ? isDangerousNetwork(netProbe) : false;
  const apiBadgeLabel = apiInfo.online
    ? apiInfo.mode === "cloud"
      ? "CLOUD LIVE"
      : apiInfo.mode === "wifi_lan"
        ? "WI-FI LIVE"
        : "USB LIVE"
    : "OFFLINE GUARD";

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]}>
      <StatusBar style={mode === "dark" ? "light" : "dark"} />

      <ThreatAlertModal
        data={netAlertModal}
        theme={theme}
        onClose={() => setNetAlertModal((prev) => ({ ...prev, visible: false }))}
      />

      {/* SERVER / CLOUD URL CONFIGURATION MODAL */}
      <Modal
        visible={serverModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setServerModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: theme.surface, borderColor: theme.cardBorder },
            ]}
          >
            <View style={styles.modalHeader}>
              <Ionicons name="server-outline" size={20} color="#0066FF" />
              <Text style={[styles.modalTitle, { color: theme.text }]}>
                BeCyberSmart Server Connection
              </Text>
              <TouchableOpacity onPress={() => setServerModalVisible(false)}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.modalSub, { color: theme.textMuted }]}>
              Active:{" "}
              <Text style={{ color: apiInfo.online ? "#16A34A" : "#F5820D", fontWeight: "700" }}>
                {apiInfo.online ? apiInfo.activeBase : "Offline (On-Device Engine Active)"}
              </Text>
            </Text>

            <Text style={[styles.modalSub, { color: theme.textMuted }]}>
              Works automatically on Wi-Fi LAN ({LAN_API_BASE}) without USB. To use Live Cloud
              Threat-Intel anywhere on 4G/5G without your PC, paste your hosted HTTPS backend URL
              below:
            </Text>

            <TextInput
              style={[
                styles.modalInput,
                { backgroundColor: theme.inputBg, borderColor: theme.inputBorder, color: theme.text },
              ]}
              placeholder="https://your-server.example.com"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              value={customUrlInput}
              onChangeText={setCustomUrlInput}
            />

            {serverStatusNote && (
              <Text style={[styles.modalNote, { color: apiInfo.online ? "#16A34A" : "#F5820D" }]}>
                {serverStatusNote}
              </Text>
            )}

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={[
                  styles.modalSecBtn,
                  { backgroundColor: theme.secondaryBtnBg, borderColor: theme.secondaryBtnBorder },
                ]}
                onPress={() => {
                  setCustomUrlInput("");
                  void setCustomApiBase("").then(() => runLiveGuards(true));
                  setServerStatusNote("Reset to auto-detect (Wi-Fi LAN / USB).");
                }}
              >
                <Text style={[styles.modalSecTxt, { color: theme.secondaryBtnText }]}>
                  Auto-Detect
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalPriBtn}
                onPress={() => void handleSaveServerUrl()}
              >
                <Text style={styles.modalPriTxt}>Save &amp; Test</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* SIGNATURE BE CYBER SMART HEADER WITH LIGHT/DARK + SERVER STATUS */}
      <LinearGradient
        colors={theme.headerGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.header, { borderBottomColor: theme.headerBorder }]}
      >
        <View style={styles.brandRow}>
          <View style={styles.logoTile}>
            <Image
              source={require("./assets/logo-brain.png")}
              style={styles.logoImg}
              resizeMode="contain"
            />
          </View>

          <View style={{ flex: 1 }}>
            <Text style={styles.wordmark}>
              <Text style={{ color: theme.brandBe, fontStyle: "italic", fontSize: 13 }}>Be </Text>
              <Text style={{ color: theme.brandCyber }}>Cyber</Text>
              <Text style={{ color: theme.brandSmart }}>Smart</Text>
            </Text>
            <TouchableOpacity
              style={styles.connPill}
              activeOpacity={0.8}
              onPress={() => {
                setServerStatusNote(null);
                setServerModalVisible(true);
              }}
            >
              <View
                style={[
                  styles.connDot,
                  { backgroundColor: apiInfo.online ? "#16A34A" : "#F5820D" },
                ]}
              />
              <Text style={[styles.sub, { color: theme.textMuted }]}>{apiBadgeLabel} ▾</Text>
            </TouchableOpacity>
          </View>

          {/* THEME TOGGLE (SUN / MOON) */}
          <TouchableOpacity
            style={[
              styles.themeBtn,
              { backgroundColor: theme.secondaryBtnBg, borderColor: theme.secondaryBtnBorder },
            ]}
            onPress={toggleTheme}
            activeOpacity={0.8}
          >
            <Ionicons
              name={mode === "dark" ? "sunny" : "moon"}
              size={16}
              color={mode === "dark" ? "#FBBF24" : "#00357A"}
            />
          </TouchableOpacity>

          {/* LANGUAGE PILL */}
          <View
            style={[
              styles.langPill,
              { backgroundColor: theme.secondaryBtnBg, borderColor: theme.secondaryBtnBorder },
            ]}
          >
            {(["en", "rw", "fr"] as Lang[]).map((code) => (
              <TouchableOpacity
                key={code}
                style={[styles.langBtn, lang === code && styles.langBtnActive]}
                onPress={() => setLang(code)}
              >
                <Text
                  style={[
                    styles.langTxt,
                    { color: theme.textMuted },
                    lang === code && styles.langTxtActive,
                  ]}
                >
                  {code.toUpperCase()}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </LinearGradient>

      {/* LIVE WRONG-INTERNET / UNSAFE WI-FI ALERT BANNER */}
      {wrongInternet && netProbe && (
        <View style={styles.wrongNetBanner}>
          <Ionicons name="warning" size={20} color="#FFFFFF" />
          <View style={{ flex: 1 }}>
            <Text style={styles.wrongNetTitle}>{netProbe.title}</Text>
            <Text style={styles.wrongNetSub} numberOfLines={2}>
              {netProbe.detail}
            </Text>
          </View>
          <TouchableOpacity style={styles.wrongNetBtn} onPress={() => void openWifiSettings()}>
            <Text style={styles.wrongNetBtnTxt}>Wi-Fi</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* MAIN CONTENT */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
      >
        {tab === "shields" ? (
          <ShieldsScreen lang={lang} theme={theme} />
        ) : tab === "guard" ? (
          <HomeScreen lang={lang} theme={theme} />
        ) : tab === "panic" ? (
          <AttackPanicScreen lang={lang} theme={theme} />
        ) : tab === "report" ? (
          <ReportScreen lang={lang} theme={theme} />
        ) : (
          <AlertsScreen lang={lang} theme={theme} />
        )}
      </ScrollView>

      {/* NATIVE-STYLE FLOATING BOTTOM NAVIGATION BAR */}
      <View
        style={[
          styles.bottomBar,
          { backgroundColor: theme.bottomBarBg, borderTopColor: theme.bottomBarBorder },
        ]}
      >
        {NAV_ITEMS.map((item) => {
          const active = tab === item.id;
          if (item.danger) {
            return (
              <TouchableOpacity
                key={item.id}
                style={[styles.sosBtn, active && styles.sosBtnActive]}
                onPress={() => setTab(item.id)}
              >
                <Ionicons name={item.icon} size={22} color="#FFFFFF" />
                <Text style={styles.sosTxt}>{item.label}</Text>
              </TouchableOpacity>
            );
          }
          return (
            <TouchableOpacity
              key={item.id}
              style={styles.navItem}
              onPress={() => setTab(item.id)}
            >
              <Ionicons
                name={item.icon}
                size={21}
                color={active ? theme.navActive : theme.navInactive}
              />
              <Text
                style={[
                  styles.navTxt,
                  { color: active ? theme.navActive : theme.navInactive },
                  active && styles.navTxtActive,
                ]}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    paddingHorizontal: 14,
    paddingTop: 42,
    paddingBottom: 13,
    borderBottomWidth: 1,
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 9 },
  logoTile: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
    borderWidth: 1,
    borderColor: "#DBEAFE",
    padding: 4,
  },
  logoImg: { width: 28, height: 28 },
  wordmark: { fontSize: 17, fontWeight: "800", letterSpacing: -0.2 },
  connPill: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2 },
  connDot: { width: 7, height: 7, borderRadius: 4 },
  sub: { fontSize: 10, fontWeight: "700" },
  themeBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  langPill: {
    flexDirection: "row",
    borderRadius: 9,
    padding: 2,
    borderWidth: 1,
  },
  langBtn: { paddingHorizontal: 6, paddingVertical: 4, borderRadius: 6 },
  langBtnActive: { backgroundColor: "#0066FF" },
  langTxt: { fontSize: 10, fontWeight: "700" },
  langTxtActive: { color: "#FFFFFF" },
  wrongNetBanner: {
    backgroundColor: "#B91C1C",
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  wrongNetTitle: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  wrongNetSub: { color: "#FEE2E2", fontSize: 10.5, lineHeight: 14, marginTop: 1 },
  wrongNetBtn: {
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  wrongNetBtnTxt: { color: "#B91C1C", fontSize: 11, fontWeight: "800" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(2, 6, 23, 0.72)",
    justifyContent: "center",
    padding: 18,
  },
  modalCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  modalHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  modalTitle: { flex: 1, fontSize: 15, fontWeight: "800" },
  modalSub: { fontSize: 12, lineHeight: 17 },
  modalInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  modalNote: { fontSize: 12, fontWeight: "700" },
  modalBtnRow: { flexDirection: "row", gap: 10, marginTop: 4 },
  modalSecBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: "center",
  },
  modalSecTxt: { fontSize: 13, fontWeight: "700" },
  modalPriBtn: {
    flex: 1,
    backgroundColor: "#0066FF",
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: "center",
  },
  modalPriTxt: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  scroll: { flex: 1 },
  body: { padding: 14, paddingBottom: 28 },
  bottomBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    borderTopWidth: 1,
    paddingVertical: 8,
    paddingBottom: 14,
    elevation: 8,
  },
  navItem: { alignItems: "center", justifyContent: "center", gap: 3, minWidth: 56 },
  navTxt: { fontSize: 10.5, fontWeight: "600" },
  navTxtActive: { fontWeight: "800" },
  sosBtn: {
    backgroundColor: "#B91C1C",
    borderColor: "#EF4444",
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 6,
    alignItems: "center",
    justifyContent: "center",
    marginTop: -10,
    elevation: 6,
  },
  sosBtnActive: { backgroundColor: "#E53935" },
  sosTxt: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
});
