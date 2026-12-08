import React, { useState } from "react";
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";

import { Lang, TRANSLATIONS } from "../i18n/translations";
import {
  analyzeMobileMessageOffline,
  checkUssdSafetyOffline,
  OfflineVerdict,
} from "../services/offlineGuard";

export function HomeScreen({ lang }: { lang: Lang }) {
  const t = TRANSLATIONS[lang];
  const [smsText, setSmsText] = useState("");
  const [smsVerdict, setSmsVerdict] = useState<OfflineVerdict | null>(null);
  const [ussdCode, setUssdCode] = useState("");
  const [ussdVerdict, setUssdVerdict] = useState<OfflineVerdict | null>(null);

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t.smsTitle}</Text>
        <TextInput
          style={[styles.input, styles.multiline]}
          placeholder={t.smsPlaceholder}
          placeholderTextColor="#64748B"
          multiline
          value={smsText}
          onChangeText={setSmsText}
        />
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => setSmsVerdict(analyzeMobileMessageOffline(smsText))}
        >
          <Text style={styles.btnText}>{t.analyzeBtn}</Text>
        </TouchableOpacity>
        {smsVerdict && (
          <View style={[styles.resultBox, styles[`level_${smsVerdict.riskLevel}`]]}>
            <Text style={styles.resultTitle}>
              {smsVerdict.riskLevel.toUpperCase()} ({smsVerdict.riskScore}/100)
            </Text>
            <Text style={styles.resultBody}>{smsVerdict.reasons.join(" ")}</Text>
          </View>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t.ussdTitle}</Text>
        <TextInput
          style={styles.input}
          placeholder={t.ussdPlaceholder}
          placeholderTextColor="#64748B"
          value={ussdCode}
          onChangeText={setUssdCode}
        />
        <TouchableOpacity
          style={styles.secondaryBtn}
          onPress={() => setUssdVerdict(checkUssdSafetyOffline(ussdCode))}
        >
          <Text style={styles.btnText}>{t.checkUssdBtn}</Text>
        </TouchableOpacity>
        {ussdVerdict && (
          <View style={[styles.resultBox, styles[`level_${ussdVerdict.riskLevel}`]]}>
            <Text style={styles.resultTitle}>
              {ussdVerdict.riskLevel.toUpperCase()} ({ussdVerdict.riskScore}/100)
            </Text>
            <Text style={styles.resultBody}>{ussdVerdict.reasons.join(" ")}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 16 },
  card: {
    backgroundColor: "#081736",
    borderColor: "#1E3A8A",
    borderWidth: 1,
    borderRadius: 8,
    padding: 16,
    gap: 10,
  },
  cardTitle: { color: "#F8FAFC", fontSize: 15, fontWeight: "700" },
  input: {
    backgroundColor: "#030B1C",
    color: "#F8FAFC",
    borderColor: "#1E3A8A",
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
  },
  multiline: { minHeight: 84, textAlignVertical: "top" },
  primaryBtn: {
    backgroundColor: "#0066FF",
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  secondaryBtn: {
    backgroundColor: "#1D64EC",
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  btnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },
  resultBox: { borderRadius: 8, padding: 12, borderWidth: 1 },
  level_low: { backgroundColor: "#052E16", borderColor: "#16A34A" },
  level_medium: { backgroundColor: "#431407", borderColor: "#F5820D" },
  level_high: { backgroundColor: "#450A0A", borderColor: "#E53935" },
  resultTitle: { color: "#FFFFFF", fontWeight: "700", fontSize: 13, marginBottom: 4 },
  resultBody: { color: "#E2E8F0", fontSize: 12, lineHeight: 18 },
});
