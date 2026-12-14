import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import React, { useState } from "react";
import { SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { Lang, TRANSLATIONS } from "./src/i18n/translations";
import { AlertsScreen } from "./src/screens/AlertsScreen";
import { AttackPanicScreen } from "./src/screens/AttackPanicScreen";
import { HomeScreen } from "./src/screens/HomeScreen";
import { ReportScreen } from "./src/screens/ReportScreen";
import { ShieldsScreen } from "./src/screens/ShieldsScreen";

type TabId = "shields" | "guard" | "panic" | "report" | "alerts";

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
  const t = TRANSLATIONS[lang];

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />

      {/* PREMIUM GRADIENT TOP BAR */}
      <LinearGradient
        colors={["#030B1C", "#071B44", "#00357A"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.header}
      >
        <View style={styles.brandRow}>
          <LinearGradient colors={["#0066FF", "#16A34A"]} style={styles.logoCircle}>
            <Ionicons name="shield" size={18} color="#FFFFFF" />
          </LinearGradient>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{t.appTitle}</Text>
            <Text style={styles.sub}>{t.subtitle}</Text>
          </View>
          <View style={styles.langPill}>
            {(["en", "rw", "fr"] as Lang[]).map((code) => (
              <TouchableOpacity
                key={code}
                style={[styles.langBtn, lang === code && styles.langBtnActive]}
                onPress={() => setLang(code)}
              >
                <Text style={[styles.langTxt, lang === code && styles.langTxtActive]}>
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
          <ShieldsScreen lang={lang} />
        ) : tab === "guard" ? (
          <HomeScreen lang={lang} />
        ) : tab === "panic" ? (
          <AttackPanicScreen lang={lang} />
        ) : tab === "report" ? (
          <ReportScreen lang={lang} />
        ) : (
          <AlertsScreen lang={lang} />
        )}
      </ScrollView>

      {/* NATIVE-STYLE FLOATING BOTTOM NAVIGATION BAR */}
      <View style={styles.bottomBar}>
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
                color={active ? "#60A5FA" : "#64748B"}
              />
              <Text style={[styles.navTxt, active && styles.navTxtActive]}>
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
  safe: { flex: 1, backgroundColor: "#020817" },
  header: {
    paddingHorizontal: 16,
    paddingTop: 42,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(56, 139, 253, 0.22)",
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  logoCircle: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { color: "#FFFFFF", fontSize: 16.5, fontWeight: "800", letterSpacing: 0.2 },
  sub: { color: "#93C5FD", fontSize: 10.5, marginTop: 1 },
  langPill: {
    flexDirection: "row",
    backgroundColor: "rgba(3, 11, 28, 0.7)",
    borderRadius: 8,
    padding: 2,
    borderWidth: 1,
    borderColor: "rgba(96, 165, 250, 0.3)",
  },
  langBtn: { paddingHorizontal: 7, paddingVertical: 4, borderRadius: 6 },
  langBtnActive: { backgroundColor: "#0066FF" },
  langTxt: { color: "#94A3B8", fontSize: 10.5, fontWeight: "700" },
  langTxtActive: { color: "#FFFFFF" },
  scroll: { flex: 1 },
  body: { padding: 14, paddingBottom: 28 },
  bottomBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    backgroundColor: "#061129",
    borderTopWidth: 1,
    borderTopColor: "rgba(56, 139, 253, 0.25)",
    paddingVertical: 8,
    paddingBottom: 14,
  },
  navItem: { alignItems: "center", justifyContent: "center", gap: 3, minWidth: 56 },
  navTxt: { color: "#64748B", fontSize: 10.5, fontWeight: "600" },
  navTxtActive: { color: "#60A5FA", fontWeight: "700" },
  sosBtn: {
    backgroundColor: "#991B1B",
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
