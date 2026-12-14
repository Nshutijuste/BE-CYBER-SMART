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
import { submitAnonymousScamReport } from "../services/api";

const CATEGORIES = [
  { id: "mobile_money_scam", label: "MoMo / Airtel Scam" },
  { id: "phishing_link", label: "Phishing Link" },
  { id: "account_hijack", label: "Account / SIM Hijack" },
  { id: "impersonation", label: "Fake Bank / Gov" },
];

export function ReportScreen({ lang }: { lang: Lang }) {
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
        narrative: narrative.trim(),
      });
      setSuspect("");
      setNarrative("");
      setFeedback({
        ok: true,
        msg: `${t.reportSuccess}${res?.id ? ` (Ref: ${String(res.id).slice(0, 8)})` : ""}`,
      });
    } catch {
      setFeedback({
        ok: false,
        msg: "Could not reach BeCyberSmart API. Check USB adb reverse & backend status.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{t.reportTitle}</Text>
      <Text style={styles.sub}>{t.reportSub}</Text>

      <Text style={styles.label}>{t.reportCategory}</Text>
      <View style={styles.chips}>
        {CATEGORIES.map((c) => (
          <TouchableOpacity
            key={c.id}
            style={[styles.chip, category === c.id && styles.chipActive]}
            onPress={() => setCategory(c.id)}
          >
            <Text style={[styles.chipTxt, category === c.id && styles.chipTxtActive]}>
              {c.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <TextInput
        style={styles.input}
        placeholder={t.reportTarget}
        placeholderTextColor="#64748B"
        value={suspect}
        onChangeText={setSuspect}
      />

      <TextInput
        style={[styles.input, styles.multiline]}
        placeholder={t.reportDesc}
        placeholderTextColor="#64748B"
        multiline
        value={narrative}
        onChangeText={setNarrative}
      />

      <TouchableOpacity style={styles.btn} disabled={submitting} onPress={handleSubmit}>
        {submitting ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.btnTxt}>{t.submitReport}</Text>
        )}
      </TouchableOpacity>

      {feedback && (
        <View style={[styles.banner, feedback.ok ? styles.bannerOk : styles.bannerErr]}>
          <Text style={styles.bannerTxt}>{feedback.msg}</Text>
        </View>
      )}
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
    gap: 10,
  },
  title: { color: "#F8FAFC", fontSize: 16, fontWeight: "700" },
  sub: { color: "#93C5FD", fontSize: 12, lineHeight: 18 },
  label: { color: "#CBD5E1", fontSize: 12, fontWeight: "600", marginTop: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    backgroundColor: "#030B1C",
    borderColor: "#1E3A8A",
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  chipActive: { backgroundColor: "#0066FF", borderColor: "#0066FF" },
  chipTxt: { color: "#CBD5E1", fontSize: 12, fontWeight: "600" },
  chipTxtActive: { color: "#FFFFFF" },
  input: {
    backgroundColor: "#030B1C",
    color: "#F8FAFC",
    borderColor: "#1E3A8A",
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
  },
  multiline: { minHeight: 100, textAlignVertical: "top" },
  btn: {
    backgroundColor: "#0066FF",
    borderRadius: 8,
    paddingVertical: 13,
    alignItems: "center",
    marginTop: 4,
  },
  btnTxt: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },
  banner: { borderRadius: 8, padding: 12, borderWidth: 1 },
  bannerOk: { backgroundColor: "#052E16", borderColor: "#16A34A" },
  bannerErr: { backgroundColor: "#450A0A", borderColor: "#E53935" },
  bannerTxt: { color: "#FFFFFF", fontSize: 12, lineHeight: 18 },
});
