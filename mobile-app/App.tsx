import React, { useState } from "react";
import { SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { Lang, TRANSLATIONS } from "./src/i18n/translations";
import { HomeScreen } from "./src/screens/HomeScreen";
import { ReportScreen } from "./src/screens/ReportScreen";

export default function App() {
  const [lang, setLang] = useState<Lang>("en");
  const [tab, setTab] = useState<"guard" | "emergency">("guard");
  const t = TRANSLATIONS[lang];

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <View>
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

      <View style={styles.tabs}>
        <TouchableOpacity
          style={[styles.tabBtn, tab === "guard" && styles.tabBtnActive]}
          onPress={() => setTab("guard")}
        >
          <Text style={styles.tabTxt}>{t.tabGuard}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, tab === "emergency" && styles.tabBtnActive]}
          onPress={() => setTab("emergency")}
        >
          <Text style={styles.tabTxt}>{t.tabEmergency}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {tab === "guard" ? <HomeScreen lang={lang} /> : <ReportScreen lang={lang} />}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#030B1C" },
  header: {
    backgroundColor: "#00357A",
    padding: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  title: { color: "#FFFFFF", fontSize: 18, fontWeight: "700" },
  sub: { color: "#BFDBFE", fontSize: 12, marginTop: 2 },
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
  tabs: { flexDirection: "row", padding: 12, gap: 8 },
  tabBtn: {
    flex: 1,
    backgroundColor: "#081736",
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: "center",
    borderColor: "#1E3A8A",
    borderWidth: 1,
  },
  tabBtnActive: { backgroundColor: "#0066FF", borderColor: "#0066FF" },
  tabTxt: { color: "#FFFFFF", fontWeight: "700", fontSize: 13 },
  body: { padding: 12 },
});
