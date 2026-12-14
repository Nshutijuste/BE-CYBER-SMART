import React, { useEffect, useState } from "react";
import { Linking, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { Lang, TRANSLATIONS } from "../i18n/translations";
import { fetchPublicAlerts } from "../services/api";

const CONTACTS = [
  { name: "Rwanda Investigation Bureau (RIB Cybercrime)", number: "166" },
  { name: "RURA Consumer & Telecom Protection", number: "3988" },
  { name: "MTN Rwanda MoMo Fraud Desk", number: "100" },
  { name: "Airtel Rwanda Money Support", number: "100" },
];

interface AlertItem {
  id: string;
  title: string;
  severity?: string;
  summary?: string;
}

export function AlertsScreen({ lang }: { lang: Lang }) {
  const t = TRANSLATIONS[lang];
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [loading, setLoading] = useState(false);

  async function loadAlerts() {
    setLoading(true);
    try {
      const data = await fetchPublicAlerts();
      const items = Array.isArray(data) ? data : data?.items || [];
      setAlerts(items.slice(0, 6));
    } catch {
      setAlerts([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAlerts();
  }, []);

  return (
    <View style={styles.wrap}>
      <View style={styles.card}>
        <View style={styles.rowHeader}>
          <Text style={styles.title}>{t.alertsTitle}</Text>
          <TouchableOpacity style={styles.refreshBtn} onPress={loadAlerts}>
            <Text style={styles.refreshTxt}>{loading ? "…" : t.refreshAlerts}</Text>
          </TouchableOpacity>
        </View>
        {alerts.length === 0 ? (
          <Text style={styles.muted}>{t.noAlerts}</Text>
        ) : (
          alerts.map((a) => (
            <View key={a.id} style={styles.alertRow}>
              <Text style={styles.alertTitle}>{a.title}</Text>
              {a.summary ? <Text style={styles.alertBody}>{a.summary}</Text> : null}
            </View>
          ))
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>{t.emergencyTitle}</Text>
        <Text style={styles.note}>{t.emergencyNote}</Text>
        {CONTACTS.map((c) => (
          <TouchableOpacity
            key={c.name}
            style={styles.row}
            onPress={() => Linking.openURL(`tel:${c.number}`)}
          >
            <Text style={styles.name}>{c.name}</Text>
            <Text style={styles.num}>Call {c.number}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  card: {
    backgroundColor: "#081736",
    borderColor: "#1E3A8A",
    borderWidth: 1,
    borderRadius: 8,
    padding: 16,
    gap: 10,
  },
  rowHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { color: "#F8FAFC", fontSize: 15, fontWeight: "700", flex: 1 },
  refreshBtn: {
    backgroundColor: "#1D64EC",
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  refreshTxt: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  muted: { color: "#94A3B8", fontSize: 12 },
  alertRow: {
    backgroundColor: "#030B1C",
    borderColor: "#F5820D",
    borderLeftWidth: 4,
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    gap: 4,
  },
  alertTitle: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  alertBody: { color: "#CBD5E1", fontSize: 12, lineHeight: 17 },
  note: { color: "#93C5FD", fontSize: 12, lineHeight: 18 },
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
  num: { color: "#16A34A", fontSize: 14, fontWeight: "700" },
});
