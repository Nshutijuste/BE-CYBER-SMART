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
import { checkUrlOnline, lookupOfficialSender } from "../services/api";
import {
  analyzeMobileMessageOffline,
  checkUssdSafetyOffline,
  OfflineVerdict,
} from "../services/offlineGuard";

export function HomeScreen({ lang }: { lang: Lang }) {
  const t = TRANSLATIONS[lang];
  const [smsText, setSmsText] = useState("");
  const [smsVerdict, setSmsVerdict] = useState<OfflineVerdict | null>(null);

  const [liveQuery, setLiveQuery] = useState("");
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveResult, setLiveResult] = useState<{
    level: "low" | "medium" | "high";
    title: string;
    body: string;
  } | null>(null);

  const [ussdCode, setUssdCode] = useState("");
  const [ussdVerdict, setUssdVerdict] = useState<OfflineVerdict | null>(null);

  async function handleLiveCheck() {
    const q = liveQuery.trim();
    if (q.length < 2) return;
    setLiveLoading(true);
    setLiveResult(null);
    try {
      if (q.startsWith("http://") || q.startsWith("https://")) {
        const data = await checkUrlOnline(q);
        const level =
          data.risk_level === "high" ? "high" : data.risk_level === "medium" ? "medium" : "low";
        setLiveResult({
          level,
          title: `${String(data.verdict || "checked").toUpperCase()} (${data.risk_score ?? 0}/100)`,
          body: (data.reasons || []).join(" "),
        });
      } else {
        const data = await lookupOfficialSender(q);
        setLiveResult({
          level: data.verified ? "low" : "medium",
          title: data.verified ? "VERIFIED OFFICIAL SENDER" : "UNVERIFIED SENDER",
          body: data.message || "Check official institution channels before trusting.",
        });
      }
    } catch {
      setLiveResult({
        level: "medium",
        title: "OFFLINE / API UNREACHABLE",
        body: "Could not reach BeCyberSmart API (127.0.0.1:8001). Ensure USB adb reverse & backend are running.",
      });
    } finally {
      setLiveLoading(false);
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t.linkTitle}</Text>
        <TextInput
          style={styles.input}
          placeholder={t.linkPlaceholder}
          placeholderTextColor="#64748B"
          autoCapitalize="none"
          autoCorrect={false}
          value={liveQuery}
          onChangeText={setLiveQuery}
        />
        <TouchableOpacity
          style={styles.primaryBtn}
          disabled={liveLoading}
          onPress={handleLiveCheck}
        >
          {liveLoading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.btnText}>{t.checkLinkBtn}</Text>
          )}
        </TouchableOpacity>
        {liveResult && (
          <View style={[styles.resultBox, styles[`level_${liveResult.level}`]]}>
            <Text style={styles.resultTitle}>{liveResult.title}</Text>
            <Text style={styles.resultBody}>{liveResult.body}</Text>
          </View>
        )}
      </View>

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
          style={styles.secondaryBtn}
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
          autoCapitalize="none"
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
  container: { gap: 14 },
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
