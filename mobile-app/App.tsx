import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useState } from "react";
import { Image, SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { Lang } from "./src/i18n/translations";
import { AlertsScreen } from "./src/screens/AlertsScreen";
import { AttackPanicScreen } from "./src/screens/AttackPanicScreen";
import { HomeScreen } from "./src/screens/HomeScreen";
import { ReportScreen } from "./src/screens/ReportScreen";
import { ShieldsScreen } from "./src/screens/ShieldsScreen";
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

  const theme = mode === "dark" ? DARK_THEME : LIGHT_THEME;

  useEffect(() => {
    void AsyncStorage.getItem(THEME_KEY).then((saved) => {
      if (saved === "light" || saved === "dark") setMode(saved);
    });
  }, []);

  async function toggleTheme() {
    const next: ThemeMode = mode === "dark" ? "light" : "dark";
    setMode(next);
    await AsyncStorage.setItem(THEME_KEY, next);
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]}>
      <StatusBar style={mode === "dark" ? "light" : "dark"} />

      {/* SIGNATURE BE CYBER SMART HEADER WITH LIGHT/DARK TOGGLE */}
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
            <Text style={[styles.sub, { color: theme.textMuted }]}>Mobile Safeguard</Text>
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
  sub: { fontSize: 10.5, marginTop: 1, fontWeight: "600" },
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
