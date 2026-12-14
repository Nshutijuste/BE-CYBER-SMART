import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useState } from "react";
import { Linking, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { getOfflineAlerts } from "../data/offlineBundle";
import { Lang, TRANSLATIONS } from "../i18n/translations";
import { fetchPublicAlerts } from "../services/api";
import { AppTheme } from "../theme/theme";

const CONTACTS = [
  { name: "Rwanda Investigation Bureau (RIB)", role: "Cybercrime & Fraud", number: "166" },
  { name: "RURA Telecom Protection", role: "SIM & Shortcode Abuse", number: "3988" },
  { name: "MTN Rwanda MoMo Fraud Desk", role: "24/7 Wallet Freeze", number: "100" },
  { name: "Airtel Rwanda Money Support", role: "24/7 Wallet Freeze", number: "100" },
];

interface AlertItem {
  id: string;
  title: string;
  severity?: string;
  summary?: string;
}

export function AlertsScreen({ lang, theme }: { lang: Lang; theme: AppTheme }) {
  const t = TRANSLATIONS[lang];
  const [alerts, setAlerts] = useState<AlertItem[]>(() => getOfflineAlerts(lang));
  const [loading, setLoading] = useState(false);

  async function loadAlerts() {
    setLoading(true);
    const bundled = getOfflineAlerts(lang);
    setAlerts(bundled);
    try {
      const data = await fetchPublicAlerts(lang);
      const items: AlertItem[] = Array.isArray(data) ? data : data?.items || [];
      if (items.length > 0) {
        setAlerts(items.slice(0, 8));
      }
    } catch {
      // Keep bundled on-device Rwanda advisories — 100% standalone!
      setAlerts(bundled);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAlerts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  return (
    <View style={styles.wrap}>
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
        <View style={styles.rowHeader}>
          <View style={styles.iconOrange}>
            <Ionicons name="notifications-outline" size={18} color="#F5820D" />
          </View>
          <Text style={[styles.title, { color: theme.text }]}>{t.alertsTitle}</Text>
          <TouchableOpacity activeOpacity={0.85} onPress={loadAlerts}>
            <LinearGradient
              colors={theme.primaryGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.refreshBtn}
            >
              <Ionicons name="refresh" size={13} color="#FFFFFF" />
              <Text style={styles.refreshTxt}>{loading ? "…" : t.refreshAlerts}</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>

        {alerts.length === 0 ? (
          <View
            style={[
              styles.emptyBox,
              { backgroundColor: theme.surfaceAlt, borderColor: theme.divider },
            ]}
          >
            <Ionicons name="checkmark-circle-outline" size={22} color="#16A34A" />
            <Text style={[styles.muted, { color: theme.textMuted }]}>{t.noAlerts}</Text>
          </View>
        ) : (
          alerts.map((a) => (
            <View
              key={a.id}
              style={[
                styles.alertRow,
                { backgroundColor: theme.warnBg, borderColor: theme.warnBorder },
              ]}
            >
              <Text style={[styles.alertTitle, { color: theme.warnText }]}>{a.title}</Text>
              {a.summary ? (
                <Text style={[styles.alertBody, { color: theme.warnText }]}>{a.summary}</Text>
              ) : null}
            </View>
          ))
        )}
      </View>

      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
        <View style={styles.rowHeader}>
          <View style={styles.iconGreen}>
            <Ionicons name="call-outline" size={18} color="#16A34A" />
          </View>
          <Text style={[styles.title, { color: theme.text }]}>{t.emergencyTitle}</Text>
        </View>
        <Text style={[styles.note, { color: theme.textMuted }]}>{t.emergencyNote}</Text>

        {CONTACTS.map((c) => (
          <TouchableOpacity
            key={c.name}
            activeOpacity={0.85}
            style={[
              styles.contactCard,
              { backgroundColor: theme.surfaceAlt, borderColor: theme.divider },
            ]}
            onPress={() => Linking.openURL(`tel:${c.number}`)}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.name, { color: theme.text }]}>{c.name}</Text>
              <Text style={[styles.role, { color: theme.textMuted }]}>{c.role}</Text>
            </View>
            <View style={styles.callPill}>
              <Ionicons name="call" size={13} color="#FFFFFF" />
              <Text style={styles.callPillTxt}>{c.number}</Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  card: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 11,
    elevation: 2,
  },
  rowHeader: { flexDirection: "row", alignItems: "center", gap: 9 },
  iconOrange: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: "rgba(245, 130, 13, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  iconGreen: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: "rgba(22, 163, 74, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 15, fontWeight: "700", flex: 1 },
  refreshBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  refreshTxt: { color: "#FFFFFF", fontSize: 11.5, fontWeight: "700" },
  emptyBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  muted: { fontSize: 12.5, flex: 1 },
  alertRow: {
    borderLeftWidth: 4,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    gap: 4,
  },
  alertTitle: { fontSize: 13.5, fontWeight: "700" },
  alertBody: { fontSize: 12, lineHeight: 17 },
  note: { fontSize: 12, lineHeight: 18 },
  contactCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  name: { fontSize: 13.5, fontWeight: "700" },
  role: { fontSize: 11.5, marginTop: 1 },
  callPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#16A34A",
    borderRadius: 99,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  callPillTxt: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
});
