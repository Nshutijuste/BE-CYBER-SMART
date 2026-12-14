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
import { ThreatAlertData, ThreatAlertModal } from "../components/ThreatAlertModal";
import { checkUrlOnline, lookupOfficialSender } from "../services/api";
import {
  analyzeMobileMessageOffline,
  analyzeUrlOffline,
  checkUssdSafetyOffline,
  looksLikeUrl,
  lookupOfficialSenderOffline,
  OfflineVerdict,
} from "../services/offlineGuard";
import { AppTheme } from "../theme/theme";

type Mode = "link" | "sms" | "ussd";

export function HomeScreen({ lang, theme }: { lang: Lang; theme: AppTheme }) {
  const t = TRANSLATIONS[lang];
  const [mode, setMode] = useState<Mode>("link");

  const [liveQuery, setLiveQuery] = useState("");
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveResult, setLiveResult] = useState<{
    level: "safe" | "warn" | "danger";
    title: string;
    body: string;
  } | null>(null);

  const [smsText, setSmsText] = useState("");
  const [smsVerdict, setSmsVerdict] = useState<OfflineVerdict | null>(null);

  const [ussdCode, setUssdCode] = useState("");
  const [ussdVerdict, setUssdVerdict] = useState<OfflineVerdict | null>(null);
  const [threatModal, setThreatModal] = useState<ThreatAlertData>({
    visible: false,
    title: "",
    target: "",
    score: 0,
    reasons: [],
  });

  function verdictPalette(level: "safe" | "warn" | "danger") {
    if (level === "safe") return { bg: theme.safeBg, border: theme.safeBorder, txt: theme.safeText };
    if (level === "warn") return { bg: theme.warnBg, border: theme.warnBorder, txt: theme.warnText };
    return { bg: theme.dangerBg, border: theme.dangerBorder, txt: theme.dangerText };
  }

  async function handleLiveCheck(override?: string) {
    const q = (override ?? liveQuery).trim();
    if (q.length < 2) return;
    if (override) setLiveQuery(override);
    setLiveLoading(true);
    setLiveResult(null);

    const isUrl = looksLikeUrl(q);
    const fullUrl = /^https?:\/\//i.test(q) ? q : `https://${q}`;

    try {
      if (isUrl) {
        const data = await checkUrlOnline(fullUrl);
        const level =
          data.risk_level === "high" ? "danger" : data.risk_level === "medium" ? "warn" : "safe";
        setLiveResult({
          level,
          title: `LIVE API · ${String(data.verdict || "checked").toUpperCase()} (${data.risk_score ?? 0}/100)`,
          body: (data.reasons || []).join(" "),
        });
        if (level === "danger") {
          setThreatModal({
            visible: true,
            title: "Malicious Website Intercepted",
            target: fullUrl,
            score: Number(data.risk_score ?? 90),
            reasons: data.reasons || ["Flagged as high-risk phishing or malware."],
          });
        }
      } else {
        const data = await lookupOfficialSender(q);
        setLiveResult({
          level: data.verified ? "safe" : "warn",
          title: data.verified ? "LIVE API · VERIFIED OFFICIAL SENDER" : "LIVE API · UNVERIFIED SENDER",
          body: data.message || "Check official institution channels before trusting.",
        });
      }
    } catch {
      // Automatic On-Device Offline Engine Fallback (works 100% without PC/API!)
      if (isUrl) {
        const off = analyzeUrlOffline(q);
        const level =
          off.riskLevel === "high" ? "danger" : off.riskLevel === "medium" ? "warn" : "safe";
        setLiveResult({
          level,
          title: `OFFLINE ENGINE · ${off.riskLevel.toUpperCase()} RISK (${off.riskScore}/100)`,
          body: off.reasons.join(" "),
        });
        if (level === "danger") {
          setThreatModal({
            visible: true,
            title: "High-Risk Phishing Link (Offline Shield)",
            target: q,
            score: off.riskScore,
            reasons: off.reasons,
          });
        }
      } else {
        const offSender = lookupOfficialSenderOffline(q);
        setLiveResult({
          level: offSender.verified ? "safe" : "warn",
          title: offSender.verified
            ? "OFFLINE REGISTRY · VERIFIED OFFICIAL"
            : "OFFLINE REGISTRY · UNVERIFIED SENDER",
          body: offSender.message,
        });
      }
    } finally {
      setLiveLoading(false);
    }
  }

  const mapOfflineLevel = (l: OfflineVerdict["riskLevel"]) =>
    l === "high" ? "danger" : l === "medium" ? "warn" : "safe";

  return (
    <View style={styles.container}>
      <ThreatAlertModal
        data={threatModal}
        theme={theme}
        onClose={() => setThreatModal((prev) => ({ ...prev, visible: false }))}
      />
      {/* SLEEK 3-MODE SEGMENTED PILL SWITCHER */}
      <View
        style={[
          styles.segmentWrap,
          { backgroundColor: theme.surface, borderColor: theme.cardBorder },
        ]}
      >
        {(
          [
            { id: "link", label: "Link / Sender", icon: "globe-outline" },
            { id: "sms", label: "SMS / MoMo", icon: "chatbubble-ellipses-outline" },
            { id: "ussd", label: "USSD Guard", icon: "keypad-outline" },
          ] as { id: Mode; label: string; icon: keyof typeof Ionicons.glyphMap }[]
        ).map((m) => {
          const active = mode === m.id;
          return (
            <TouchableOpacity
              key={m.id}
              style={styles.segBtnWrap}
              onPress={() => setMode(m.id)}
              activeOpacity={0.85}
            >
              {active ? (
                <LinearGradient
                  colors={theme.primaryGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.segBtn}
                >
                  <Ionicons name={m.icon} size={15} color="#FFFFFF" />
                  <Text style={styles.segTxtActive}>{m.label}</Text>
                </LinearGradient>
              ) : (
                <View style={styles.segBtn}>
                  <Ionicons name={m.icon} size={15} color={theme.textMuted} />
                  <Text style={[styles.segTxt, { color: theme.textMuted }]}>{m.label}</Text>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      {mode === "link" && (
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
          <View style={styles.cardHeader}>
            <View style={styles.iconBadge}>
              <Ionicons name="shield-checkmark-outline" size={18} color="#0066FF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitle, { color: theme.text }]}>{t.linkTitle}</Text>
              <Text style={[styles.cardSub, { color: theme.textMuted }]}>
                Checks VirusTotal + BeCyberSmart Official Sender Registry
              </Text>
            </View>
          </View>

          <TextInput
            style={[
              styles.input,
              { backgroundColor: theme.inputBg, borderColor: theme.inputBorder, color: theme.text },
            ]}
            placeholder={t.linkPlaceholder}
            placeholderTextColor={theme.placeholder}
            autoCapitalize="none"
            autoCorrect={false}
            value={liveQuery}
            onChangeText={setLiveQuery}
          />

          {/* QUICK TEST CHIPS */}
          <View style={styles.chipRow}>
            {["https://mtn-momo-verify.xyz/login", "https://irembo.gov.rw", "bk.rw"].map((sample) => (
              <TouchableOpacity
                key={sample}
                style={[
                  styles.sampleChip,
                  { backgroundColor: theme.secondaryBtnBg, borderColor: theme.secondaryBtnBorder },
                ]}
                onPress={() => handleLiveCheck(sample)}
              >
                <Text style={[styles.sampleTxt, { color: theme.secondaryBtnText }]} numberOfLines={1}>
                  {sample.replace("https://", "")}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity
            activeOpacity={0.85}
            disabled={liveLoading}
            onPress={() => handleLiveCheck()}
          >
            <LinearGradient
              colors={theme.primaryGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.primaryBtn}
            >
              {liveLoading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Text style={styles.btnText}>{t.checkLinkBtn}</Text>
                  <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
                </>
              )}
            </LinearGradient>
          </TouchableOpacity>

          {liveResult && (
            <View
              style={[
                styles.resultBox,
                {
                  backgroundColor: verdictPalette(liveResult.level).bg,
                  borderColor: verdictPalette(liveResult.level).border,
                },
              ]}
            >
              <Text style={[styles.resultTitle, { color: verdictPalette(liveResult.level).txt }]}>
                {liveResult.title}
              </Text>
              <Text style={[styles.resultBody, { color: verdictPalette(liveResult.level).txt }]}>
                {liveResult.body}
              </Text>
            </View>
          )}
        </View>
      )}

      {mode === "sms" && (
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
          <View style={styles.cardHeader}>
            <View style={styles.iconBadge}>
              <Ionicons name="chatbox-ellipses-outline" size={18} color="#0066FF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitle, { color: theme.text }]}>{t.smsTitle}</Text>
              <Text style={[styles.cardSub, { color: theme.textMuted }]}>
                Runs 100% on-device (&lt;5ms) · Zero message text uploaded
              </Text>
            </View>
          </View>

          <TextInput
            style={[
              styles.input,
              styles.multiline,
              { backgroundColor: theme.inputBg, borderColor: theme.inputBorder, color: theme.text },
            ]}
            placeholder={t.smsPlaceholder}
            placeholderTextColor={theme.placeholder}
            multiline
            value={smsText}
            onChangeText={setSmsText}
          />

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => setSmsVerdict(analyzeMobileMessageOffline(smsText))}
          >
            <LinearGradient
              colors={theme.primaryGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.primaryBtn}
            >
              <Text style={styles.btnText}>{t.analyzeBtn}</Text>
              <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
            </LinearGradient>
          </TouchableOpacity>

          {smsVerdict && (
            <View
              style={[
                styles.resultBox,
                {
                  backgroundColor: verdictPalette(mapOfflineLevel(smsVerdict.riskLevel)).bg,
                  borderColor: verdictPalette(mapOfflineLevel(smsVerdict.riskLevel)).border,
                },
              ]}
            >
              <Text
                style={[
                  styles.resultTitle,
                  { color: verdictPalette(mapOfflineLevel(smsVerdict.riskLevel)).txt },
                ]}
              >
                {smsVerdict.riskLevel.toUpperCase()} RISK · {smsVerdict.riskScore}/100
              </Text>
              <Text
                style={[
                  styles.resultBody,
                  { color: verdictPalette(mapOfflineLevel(smsVerdict.riskLevel)).txt },
                ]}
              >
                {smsVerdict.reasons.join(" ")}
              </Text>
            </View>
          )}
        </View>
      )}

      {mode === "ussd" && (
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
          <View style={styles.cardHeader}>
            <View style={styles.iconBadge}>
              <Ionicons name="keypad-outline" size={18} color="#0066FF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitle, { color: theme.text }]}>{t.ussdTitle}</Text>
              <Text style={[styles.cardSub, { color: theme.textMuted }]}>
                Blocks *21*/*61*/*62*/*67* call-forwarding OTP theft lures
              </Text>
            </View>
          </View>

          <TextInput
            style={[
              styles.input,
              { backgroundColor: theme.inputBg, borderColor: theme.inputBorder, color: theme.text },
            ]}
            placeholder={t.ussdPlaceholder}
            placeholderTextColor={theme.placeholder}
            autoCapitalize="none"
            value={ussdCode}
            onChangeText={setUssdCode}
          />

          <View style={styles.chipRow}>
            {["*182#", "*21*0788123456#"].map((sample) => (
              <TouchableOpacity
                key={sample}
                style={[
                  styles.sampleChip,
                  { backgroundColor: theme.secondaryBtnBg, borderColor: theme.secondaryBtnBorder },
                ]}
                onPress={() => {
                  setUssdCode(sample);
                  setUssdVerdict(checkUssdSafetyOffline(sample));
                }}
              >
                <Text style={[styles.sampleTxt, { color: theme.secondaryBtnText }]}>{sample}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => {
              const v = checkUssdSafetyOffline(ussdCode);
              setUssdVerdict(v);
              if (v.riskLevel === "high") {
                setThreatModal({
                  visible: true,
                  title: "Dangerous USSD Forwarding Code",
                  target: ussdCode,
                  score: v.riskScore,
                  reasons: v.reasons,
                });
              }
            }}
          >
            <LinearGradient
              colors={theme.primaryGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.primaryBtn}
            >
              <Text style={styles.btnText}>{t.checkUssdBtn}</Text>
              <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
            </LinearGradient>
          </TouchableOpacity>

          {ussdVerdict && (
            <View
              style={[
                styles.resultBox,
                {
                  backgroundColor: verdictPalette(mapOfflineLevel(ussdVerdict.riskLevel)).bg,
                  borderColor: verdictPalette(mapOfflineLevel(ussdVerdict.riskLevel)).border,
                },
              ]}
            >
              <Text
                style={[
                  styles.resultTitle,
                  { color: verdictPalette(mapOfflineLevel(ussdVerdict.riskLevel)).txt },
                ]}
              >
                {ussdVerdict.riskLevel.toUpperCase()} RISK · {ussdVerdict.riskScore}/100
              </Text>
              <Text
                style={[
                  styles.resultBody,
                  { color: verdictPalette(mapOfflineLevel(ussdVerdict.riskLevel)).txt },
                ]}
              >
                {ussdVerdict.reasons.join(" ")}
              </Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  segmentWrap: {
    flexDirection: "row",
    borderRadius: 12,
    borderWidth: 1,
    padding: 4,
    gap: 4,
    elevation: 2,
  },
  segBtnWrap: { flex: 1 },
  segBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 9,
    borderRadius: 9,
  },
  segTxt: { fontSize: 11.5, fontWeight: "700" },
  segTxtActive: { color: "#FFFFFF", fontSize: 11.5, fontWeight: "700" },
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    gap: 12,
    elevation: 2,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "rgba(0, 102, 255, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: { fontSize: 15, fontWeight: "700" },
  cardSub: { fontSize: 11.5, marginTop: 1 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 13,
    fontSize: 14,
  },
  multiline: { minHeight: 96, textAlignVertical: "top" },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  sampleChip: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  sampleTxt: { fontSize: 11, fontWeight: "600" },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 10,
    paddingVertical: 14,
    elevation: 4,
  },
  btnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14.5 },
  resultBox: { borderRadius: 10, padding: 12, borderWidth: 1, gap: 4 },
  resultTitle: { fontWeight: "700", fontSize: 13 },
  resultBody: { fontSize: 12, lineHeight: 18 },
});
