import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { Lang, TRANSLATIONS } from "../i18n/translations";

const CONTACTS = [
  { name: "Rwanda Investigation Bureau (RIB Cybercrime)", number: "166" },
  { name: "RURA Consumer & Telecom Protection", number: "3988" },
  { name: "MTN Rwanda MoMo Fraud Desk", number: "100" },
  { name: "Airtel Rwanda Money Support", number: "100" },
];

export function ReportScreen({ lang }: { lang: Lang }) {
  const t = TRANSLATIONS[lang];
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{t.emergencyTitle}</Text>
      <Text style={styles.note}>{t.emergencyNote}</Text>
      {CONTACTS.map((c) => (
        <View key={c.name} style={styles.row}>
          <Text style={styles.name}>{c.name}</Text>
          <Text style={styles.num}>{c.number}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#081736",
    borderColor: "#1E3A8A",
    borderWidth: 1,
    borderRadius: 8,
    padding: 16,
    gap: 12,
  },
  title: { color: "#F8FAFC", fontSize: 16, fontWeight: "700" },
  note: { color: "#93C5FD", fontSize: 13, lineHeight: 19 },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#030B1C",
    padding: 12,
    borderRadius: 8,
    borderColor: "#1E293B",
    borderWidth: 1,
  },
  name: { color: "#E2E8F0", fontSize: 13, flex: 1, paddingRight: 8 },
  num: { color: "#16A34A", fontSize: 15, fontWeight: "700" },
});
