import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { Lang, TRANSLATIONS } from "../i18n/translations";
import { queueOfflineReport, submitAnonymousScamReport } from "../services/api";
import { AppTheme } from "../theme/theme";

const CATEGORIES: { id: string; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: "mobile_money_scam", label: "MoMo / Airtel", icon: "cash-outline" },
  { id: "phishing_link", label: "Phishing Link", icon: "link-outline" },
  { id: "account_hijack", label: "Account / SIM", icon: "phone-portrait-outline" },
  { id: "impersonation", label: "Fake Bank / Gov", icon: "business-outline" },
];

export function ReportScreen({ lang, theme }: { lang: Lang; theme: AppTheme }) {
  const t = TRANSLATIONS[lang];
  const [category, setCategory] = useState("mobile_money_scam");
  const [suspect, setSuspect] = useState("");
  const [narrative, setNarrative] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  async function handleSubmit() {
    if (narrative.trim().length < 10) {
      setFeedback({ ok: false, msg: "Please describe the incident in at least 10 characters." });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await submitAnonymousScamReport({
        category,
        channel: "sms",
        suspect_identifier: suspect.trim() || "unknown",
        summary: narrative.trim(),
      });
      setSuspect("");
      setNarrative("");
      setFeedback({
        ok: true,
        msg: `${t.reportSuccess}${res?.reference_code ? ` (Ref: ${res.reference_code})` : ""}`,
      });
    } catch {
      const count = await queueOfflineReport({
        category,
        channel: "sms",
        suspect_identifier: suspect.trim() || "unknown",
        summary: narrative.trim(),
      });
      setSuspect("");
      setNarrative("");
      setFeedback({
        ok: true,
        msg: `Saved safely on-device (${count} queued). It will auto-submit to BeCyberSmart as soon as the server is reachable.`,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
      <View style={styles.headerRow}>
        <View style={styles.lockBadge}>
          <Ionicons name="lock-closed" size={18} color="#16A34A" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: theme.text }]}>{t.reportTitle}</Text>
          <Text style={[styles.sub, { color: theme.textMuted }]}>{t.reportSub}</Text>
        </View>
      </View>

      <Text style={[styles.label, { color: theme.textMuted }]}>{t.reportCategory}</Text>
      <View style={styles.catGrid}>
        {CATEGORIES.map((c) => {
          const active = category === c.id;
          return (
            <TouchableOpacity
              key={c.id}
              activeOpacity={0.85}
              style={styles.catTileWrap}
              onPress={() => setCategory(c.id)}
            >
              {active ? (
                <LinearGradient
                  colors={theme.primaryGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.catTile}
                >
                  <Ionicons name={c.icon} size={18} color="#FFFFFF" />
                  <Text style={styles.catTxtActive}>{c.label}</Text>
                </LinearGradient>
              ) : (
                <View
                  style={[
                    styles.catTile,
                    {
                      backgroundColor: theme.secondaryBtnBg,
                      borderColor: theme.secondaryBtnBorder,
                      borderWidth: 1,
                    },
                  ]}
                >
                  <Ionicons name={c.icon} size={18} color="#0066FF" />
                  <Text style={[styles.catTxt, { color: theme.secondaryBtnText }]}>{c.label}</Text>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      <TextInput
        style={[
          styles.input,
          { backgroundColor: theme.inputBg, borderColor: theme.inputBorder, color: theme.text },
        ]}
        placeholder={t.reportTarget}
        placeholderTextColor={theme.placeholder}
        value={suspect}
        onChangeText={setSuspect}
      />

      <TextInput
        style={[
          styles.input,
          styles.multiline,
          { backgroundColor: theme.inputBg, borderColor: theme.inputBorder, color: theme.text },
        ]}
        placeholder={t.reportDesc}
        placeholderTextColor={theme.placeholder}
        multiline
        value={narrative}
        onChangeText={setNarrative}
      />

      <TouchableOpacity activeOpacity={0.85} disabled={submitting} onPress={handleSubmit}>
        <LinearGradient
          colors={theme.primaryGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.btn}
        >
          {submitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="shield-checkmark-outline" size={18} color="#FFFFFF" />
              <Text style={styles.btnTxt}>{t.submitReport}</Text>
              <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
            </>
          )}
        </LinearGradient>
      </TouchableOpacity>

      {feedback && (
        <View
          style={[
            styles.banner,
            feedback.ok
              ? { backgroundColor: theme.safeBg, borderColor: theme.safeBorder }
              : { backgroundColor: theme.dangerBg, borderColor: theme.dangerBorder },
          ]}
        >
          <Text
            style={[
              styles.bannerTxt,
              { color: feedback.ok ? theme.safeText : theme.dangerText },
            ]}
          >
            {feedback.msg}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 12,
    elevation: 2,
  },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  lockBadge: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: "rgba(22, 163, 74, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 16, fontWeight: "800" },
  sub: { fontSize: 11.5, lineHeight: 17, marginTop: 2 },
  label: { fontSize: 12, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.4 },
  catGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  catTileWrap: { width: "48%" },
  catTile: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  catTxt: { fontSize: 12.5, fontWeight: "700" },
  catTxtActive: { color: "#FFFFFF", fontSize: 12.5, fontWeight: "700" },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 13,
    fontSize: 14,
  },
  multiline: { minHeight: 104, textAlignVertical: "top" },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 10,
    paddingVertical: 14,
    marginTop: 4,
    elevation: 4,
  },
  btnTxt: { color: "#FFFFFF", fontWeight: "700", fontSize: 14.5 },
  banner: { borderRadius: 10, padding: 12, borderWidth: 1 },
  bannerTxt: { fontSize: 12, lineHeight: 18, fontWeight: "600" },
});
