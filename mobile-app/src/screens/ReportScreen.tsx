import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  Linking,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { Lang, TRANSLATIONS } from "../i18n/translations";
import { queueOfflineReport, submitAnonymousScamReport } from "../services/api";
import { AppTheme } from "../theme/theme";

const LOCAL_VAULT_KEY = "bcs_mobile_report_vault_v1";

interface LocalSavedReport {
  ref: string;
  category: string;
  suspect: string;
  summary: string;
  synced: boolean;
  createdAt: string;
}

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
  const [savedReports, setSavedReports] = useState<LocalSavedReport[]>([]);

  useEffect(() => {
    void AsyncStorage.getItem(LOCAL_VAULT_KEY).then((raw) => {
      if (raw) {
        try {
          setSavedReports(JSON.parse(raw));
        } catch {
          // ignore
        }
      }
    });
  }, []);

  async function saveToVault(entry: LocalSavedReport) {
    const next = [entry, ...savedReports].slice(0, 10);
    setSavedReports(next);
    await AsyncStorage.setItem(LOCAL_VAULT_KEY, JSON.stringify(next));
  }

  async function handleSubmit() {
    Keyboard.dismiss();
    if (narrative.trim().length < 10) {
      setFeedback({ ok: false, msg: "Please describe the incident in at least 10 characters." });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    const cleanSuspect = suspect.trim() || "unknown";
    const cleanSummary = narrative.trim();
    const localRef = `BCS-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

    try {
      const res = await submitAnonymousScamReport({
        category,
        channel: "sms",
        suspect_identifier: cleanSuspect,
        summary: cleanSummary,
      });
      const finalRef = res?.reference_code || localRef;
      await saveToVault({
        ref: finalRef,
        category,
        suspect: cleanSuspect,
        summary: cleanSummary,
        synced: true,
        createdAt: new Date().toISOString(),
      });
      setSuspect("");
      setNarrative("");
      setFeedback({
        ok: true,
        msg: `${t.reportSuccess} (Ref: ${finalRef})`,
      });
    } catch {
      await queueOfflineReport({
        category,
        channel: "sms",
        suspect_identifier: cleanSuspect,
        summary: cleanSummary,
      });
      await saveToVault({
        ref: localRef,
        category,
        suspect: cleanSuspect,
        summary: cleanSummary,
        synced: false,
        createdAt: new Date().toISOString(),
      });
      setSuspect("");
      setNarrative("");
      setFeedback({
        ok: true,
        msg: `Saved in On-Device Evidence Vault (Ref: ${localRef}). Works 100% offline — will also auto-sync if a server connects, or tap Call RIB 166 below.`,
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

      <TouchableOpacity
        activeOpacity={0.85}
        style={[
          styles.ribBtn,
          { backgroundColor: theme.secondaryBtnBg, borderColor: theme.secondaryBtnBorder },
        ]}
        onPress={() => void Linking.openURL("tel:166")}
      >
        <Ionicons name="call-outline" size={16} color="#0066FF" />
        <Text style={[styles.ribTxt, { color: theme.secondaryBtnText }]}>
          Call RIB Cybercrime Hotline (166 · Free)
        </Text>
      </TouchableOpacity>

      {savedReports.length > 0 && (
        <View style={styles.vaultWrap}>
          <Text style={[styles.label, { color: theme.textMuted }]}>
            Saved on This Device ({savedReports.length})
          </Text>
          {savedReports.slice(0, 4).map((r) => (
            <View
              key={r.ref}
              style={[
                styles.vaultRow,
                { backgroundColor: theme.surfaceAlt, borderColor: theme.divider },
              ]}
            >
              <View style={styles.vaultTop}>
                <Text style={[styles.vaultRef, { color: theme.text }]}>{r.ref}</Text>
                <Text
                  style={[
                    styles.vaultBadge,
                    { color: r.synced ? "#16A34A" : "#0066FF" },
                  ]}
                >
                  {r.synced ? "SYNCED" : "SAVED ON PHONE"}
                </Text>
              </View>
              <Text style={[styles.vaultBody, { color: theme.textMuted }]} numberOfLines={2}>
                {r.suspect} · {r.summary}
              </Text>
            </View>
          ))}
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
  ribBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 11,
  },
  ribTxt: { fontSize: 12.5, fontWeight: "700" },
  vaultWrap: { gap: 8, marginTop: 4 },
  vaultRow: { borderWidth: 1, borderRadius: 10, padding: 10, gap: 4 },
  vaultTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  vaultRef: { fontSize: 12, fontWeight: "800" },
  vaultBadge: { fontSize: 10, fontWeight: "800" },
  vaultBody: { fontSize: 11.5, lineHeight: 16 },
});
