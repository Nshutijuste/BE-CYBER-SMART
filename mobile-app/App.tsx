import React, { useState } from "react";
import { SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { Lang, TRANSLATIONS } from "./src/i18n/translations";
import { AlertsScreen } from "./src/screens/AlertsScreen";
import { AttackPanicScreen } from "./src/screens/AttackPanicScreen";
import { HomeScreen } from "./src/screens/HomeScreen";
import { ReportScreen } from "./src/screens/ReportScreen";
import { ShieldsScreen } from "./src/screens/ShieldsScreen";

type TabId = "shields" | "guard" | "panic" | "report" | "alerts";

export default function App() {
  const [lang, setLang] = useState<Lang>("en");
  const [tab, setTab] = useState<TabId>("shields");
  const t = TRANSLATIONS[lang];

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{t.appTitle}</Text>
          <Text style={styles.sub}>{t.subtitle}</Text>
        </View>
        <View style={styles.langRow}>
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

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabStrip}
        contentContainerStyle={styles.tabs}
      >
        <TouchableOpacity
          style={[styles.tabBtn, tab === "shields" && styles.tabBtnActive]}
          onPress={() => setTab("shields")}
        >
          <Text style={styles.tabTxt}>Shields</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, tab === "guard" && styles.tabBtnActive]}
          onPress={() => setTab("guard")}
        >
          <Text style={styles.tabTxt}>{t.tabGuard}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, styles.panicTab, tab === "panic" && styles.panicTabActive]}
          onPress={() => setTab("panic")}
        >
          <Text style={styles.tabTxt}>SOS Attack</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, tab === "report" && styles.tabBtnActive]}
          onPress={() => setTab("report")}
        >
          <Text style={styles.tabTxt}>{t.tabReport}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, tab === "alerts" && styles.tabBtnActive]}
          onPress={() => setTab("alerts")}
        >
          <Text style={styles.tabTxt}>{t.tabAlerts}</Text>
        </TouchableOpacity>
      </ScrollView>

      <ScrollView contentContainerStyle={styles.body}>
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#030B1C" },
  header: {
    backgroundColor: "#00357A",
    padding: 16,
    paddingTop: 40,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  title: { color: "#FFFFFF", fontSize: 18, fontWeight: "700" },
  sub: { color: "#BFDBFE", fontSize: 11, marginTop: 2 },
  langRow: { flexDirection: "row", gap: 6 },
  langBtn: {
    borderColor: "#60A5FA",
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  langBtnActive: { backgroundColor: "#FFFFFF" },
  langTxt: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  langTxtActive: { color: "#00357A" },
  tabStrip: { maxHeight: 54 },
  tabs: { flexDirection: "row", paddingHorizontal: 10, paddingVertical: 8, gap: 6 },
  tabBtn: {
    backgroundColor: "#081736",
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    borderColor: "#1E3A8A",
    borderWidth: 1,
  },
  tabBtnActive: { backgroundColor: "#0066FF", borderColor: "#0066FF" },
  panicTab: { borderColor: "#E53935", backgroundColor: "#2A0A0A" },
  panicTabActive: { backgroundColor: "#E53935", borderColor: "#E53935" },
  tabTxt: { color: "#FFFFFF", fontWeight: "700", fontSize: 12 },
  body: { padding: 12, paddingBottom: 36 },
});
