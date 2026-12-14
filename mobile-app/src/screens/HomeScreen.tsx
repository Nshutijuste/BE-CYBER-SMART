import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { ThreatAlertData, ThreatAlertModal } from "../components/ThreatAlertModal";
import { Lang, TRANSLATIONS } from "../i18n/translations";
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
    checkedTarget: string;
    title: string;
    body: string;
  } | null>(null);

  const [smsText, setSmsText] = useState("");
  const [smsCheckedPreview, setSmsCheckedPreview] = useState<string | null>(null);
  const [smsVerdict, setSmsVerdict] = useState<OfflineVerdict | null>(null);

  const [ussdCode, setUssdCode] = useState("");
  const [ussdCheckedTarget, setUssdCheckedTarget] = useState<string | null>(null);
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

  const mapOfflineLevel = (l: OfflineVerdict["riskLevel"]): "safe" | "warn" | "danger" =>
    l === "high" ? "danger" : l === "medium" || l === "unverified" ? "warn" : "safe";

  function switchMode(next: Mode) {
    Keyboard.dismiss();
    setMode(next);
    setLiveResult(null);
    setSmsVerdict(null);
    setSmsCheckedPreview(null);
    setUssdVerdict(null);
    setUssdCheckedTarget(null);
  }

  async function handleLiveCheck(override?: string) {
    const q = (override ?? liveQuery).trim();
    if (q.length < 2) {
      setLiveResult({
        level: "warn",
        checkedTarget: "",
        title: "ENTER A LINK OR SENDER",
        body: "Paste a website URL (e.g. https://...) or official sender name (e.g. bk.rw, MTN MoMo) first.",
      });
      return;
    }

    Keyboard.dismiss();
    setLiveLoading(true);
    setLiveResult(null);

    const isUrl = looksLikeUrl(q);
    const fullUrl = /^https?:\/\//i.test(q) ? q : `https://${q}`;

    // Always run honest on-device check first so we NEVER lie or miss obvious threats
    const offUrl = isUrl ? analyzeUrlOffline(q) : null;
    const offSender = lookupOfficialSenderOffline(q);

    try {
      if (isUrl) {
        const data = await checkUrlOnline(fullUrl);
        const onlineScore = Number(data.risk_score ?? 0);
        const offScore = offUrl?.riskScore ?? 0;
        const vtActive = data?.sources?.virustotal === "ok" || data?.sources?.virustotal === "checked";

        // Take the stricter (honest) verdict between Live API and On-Device Engine
        const finalScore = Math.max(onlineScore, offScore);
        let level: "safe" | "warn" | "danger";
        let label: string;
        let reasons: string[];

        if (data.risk_level === "high" || offUrl?.riskLevel === "high" || finalScore >= 60) {
          level = "danger";
          label = `HIGH RISK · ${finalScore}/100`;
          reasons =
            offUrl?.riskLevel === "high"
              ? offUrl.reasons
              : data.reasons || ["Flagged as high-risk phishing or malware."];
        } else if (data.risk_level === "medium" || offUrl?.riskLevel === "medium" || finalScore >= 25) {
          level = "warn";
          label = `CAUTION · ${finalScore}/100`;
          reasons =
            offUrl?.riskLevel === "medium"
              ? offUrl.reasons
              : data.reasons || ["Suspicious link indicators detected."];
        } else if (offUrl?.verifiedSafe || vtActive) {
          level = "safe";
          label = vtActive ? `VERIFIED SAFE (VIRUSTOTAL) · 0/100` : `VERIFIED OFFICIAL · 0/100`;
          reasons = offUrl?.verifiedSafe ? offUrl.reasons : data.reasons || ["Verified clean."];
        } else {
          // Honest: API reached, VirusTotal unavailable, domain not in official registry -> UNVERIFIED (AMBER)
          level = "warn";
          label = `UNVERIFIED DOMAIN · ${finalScore}/100`;
          reasons = offUrl?.reasons || [
            "No local malware flags, but domain is not in the verified official registry.",
          ];
        }

        setLiveResult({
          level,
          checkedTarget: q,
          title: label,
          body: reasons.join(" "),
        });
        if (level === "danger") {
          setThreatModal({
            visible: true,
            title: "Malicious Website Intercepted",
            target: fullUrl,
            score: finalScore,
            reasons,
          });
        }
      } else {
        const data = await lookupOfficialSender(q);
        const verified = Boolean(data.verified || offSender.verified);
        setLiveResult({
          level: verified ? "safe" : "warn",
          checkedTarget: q,
          title: verified ? "VERIFIED OFFICIAL SENDER" : "UNVERIFIED SENDER",
          body: data.verified
            ? data.message
            : offSender.verified
              ? offSender.message
              : data.message || offSender.message,
        });
      }
    } catch {
      // 100% Standalone On-Device Fallback
      if (isUrl && offUrl) {
        const level = mapOfflineLevel(offUrl.riskLevel);
        const label =
          offUrl.verifiedSafe
            ? `VERIFIED OFFICIAL · 0/100`
            : offUrl.riskLevel === "high"
              ? `HIGH RISK (ON-DEVICE) · ${offUrl.riskScore}/100`
              : offUrl.riskLevel === "medium"
                ? `SUSPICIOUS (ON-DEVICE) · ${offUrl.riskScore}/100`
                : `UNVERIFIED DOMAIN (ON-DEVICE)`;
        setLiveResult({
          level,
          checkedTarget: q,
          title: label,
          body: offUrl.reasons.join(" "),
        });
        if (level === "danger") {
          setThreatModal({
            visible: true,
            title: "High-Risk Phishing Link (On-Device Shield)",
            target: q,
            score: offUrl.riskScore,
            reasons: offUrl.reasons,
          });
        }
      } else {
        setLiveResult({
          level: offSender.verified ? "safe" : "warn",
          checkedTarget: q,
          title: offSender.verified
            ? "VERIFIED OFFICIAL (ON-DEVICE)"
            : "UNVERIFIED SENDER (ON-DEVICE)",
          body: offSender.message,
        });
      }
    } finally {
      // Refresh input box automatically so it's clean and ready for the next scan!
      setLiveQuery("");
      setLiveLoading(false);
    }
  }

  function handleAnalyzeSms() {
    const clean = smsText.trim();
    Keyboard.dismiss();
    if (!clean) {
      setSmsCheckedPreview(null);
      setSmsVerdict({
        riskLevel: "unverified",
        riskScore: 0,
        reasons: ["Paste an SMS or WhatsApp message first to analyze it."],
        engine: "offline",
      });
      return;
    }
    const v = analyzeMobileMessageOffline(clean);
    setSmsCheckedPreview(clean.length > 72 ? `${clean.slice(0, 72)}…` : clean);
    setSmsVerdict(v);
    setSmsText(""); // Refresh input box cleanly for next check
    if (v.riskLevel === "high") {
      setThreatModal({
        visible: true,
        title: "Scam Message Detected",
        target: clean.slice(0, 60),
        score: v.riskScore,
        reasons: v.reasons,
      });
    }
  }

  function handleCheckUssd(override?: string) {
    const clean = (override ?? ussdCode).trim();
    Keyboard.dismiss();
    if (!clean) {
      setUssdCheckedTarget(null);
      setUssdVerdict({
        riskLevel: "unverified",
        riskScore: 0,
        reasons: ["Enter a USSD code (e.g. *182# or *21*...) first."],
        engine: "offline",
      });
      return;
    }
    const v = checkUssdSafetyOffline(clean);
    setUssdCheckedTarget(clean);
    setUssdVerdict(v);
    setUssdCode(""); // Refresh input box cleanly for next check
    if (v.riskLevel === "high") {
      setThreatModal({
        visible: true,
        title: "Dangerous USSD Forwarding Code",
        target: clean,
        score: v.riskScore,
        reasons: v.reasons,
      });
    }
  }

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
              onPress={() => switchMode(m.id)}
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
                On-Device Phishing Engine + Official Rwanda Registry (+ VirusTotal when online)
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
            onChangeText={(txt) => {
              setLiveQuery(txt);
              if (liveResult) setLiveResult(null);
            }}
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
                onPress={() => void handleLiveCheck(sample)}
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
            onPress={() => void handleLiveCheck()}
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
              <View style={styles.resultTopRow}>
                <Text style={[styles.resultTitle, { color: verdictPalette(liveResult.level).txt, flex: 1 }]}>
                  {liveResult.title}
                </Text>
                <TouchableOpacity onPress={() => setLiveResult(null)} style={styles.clearBtn}>
                  <Ionicons name="refresh-outline" size={14} color={verdictPalette(liveResult.level).txt} />
                  <Text style={[styles.clearTxt, { color: verdictPalette(liveResult.level).txt }]}>
                    Clear
                  </Text>
                </TouchableOpacity>
              </View>
              {liveResult.checkedTarget ? (
                <Text
                  style={[styles.checkedTargetTxt, { color: verdictPalette(liveResult.level).txt }]}
                  numberOfLines={1}
                >
                  Checked: {liveResult.checkedTarget}
                </Text>
              ) : null}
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
            onChangeText={(txt) => {
              setSmsText(txt);
              if (smsVerdict) setSmsVerdict(null);
            }}
          />

          <TouchableOpacity activeOpacity={0.85} onPress={handleAnalyzeSms}>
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
              <View style={styles.resultTopRow}>
                <Text
                  style={[
                    styles.resultTitle,
                    { color: verdictPalette(mapOfflineLevel(smsVerdict.riskLevel)).txt, flex: 1 },
                  ]}
                >
                  {smsVerdict.riskLevel.toUpperCase()} RISK · {smsVerdict.riskScore}/100
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    setSmsVerdict(null);
                    setSmsCheckedPreview(null);
                  }}
                  style={styles.clearBtn}
                >
                  <Ionicons
                    name="refresh-outline"
                    size={14}
                    color={verdictPalette(mapOfflineLevel(smsVerdict.riskLevel)).txt}
                  />
                  <Text
                    style={[
                      styles.clearTxt,
                      { color: verdictPalette(mapOfflineLevel(smsVerdict.riskLevel)).txt },
                    ]}
                  >
                    Clear
                  </Text>
                </TouchableOpacity>
              </View>
              {smsCheckedPreview ? (
                <Text
                  style={[
                    styles.checkedTargetTxt,
                    { color: verdictPalette(mapOfflineLevel(smsVerdict.riskLevel)).txt },
                  ]}
                  numberOfLines={2}
                >
                  Checked: &ldquo;{smsCheckedPreview}&rdquo;
                </Text>
              ) : null}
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
            onChangeText={(txt) => {
              setUssdCode(txt);
              if (ussdVerdict) setUssdVerdict(null);
            }}
          />

          <View style={styles.chipRow}>
            {["*182#", "*21*0788123456#", "##002#"].map((sample) => (
              <TouchableOpacity
                key={sample}
                style={[
                  styles.sampleChip,
                  { backgroundColor: theme.secondaryBtnBg, borderColor: theme.secondaryBtnBorder },
                ]}
                onPress={() => handleCheckUssd(sample)}
              >
                <Text style={[styles.sampleTxt, { color: theme.secondaryBtnText }]}>{sample}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity activeOpacity={0.85} onPress={() => handleCheckUssd()}>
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
              <View style={styles.resultTopRow}>
                <Text
                  style={[
                    styles.resultTitle,
                    { color: verdictPalette(mapOfflineLevel(ussdVerdict.riskLevel)).txt, flex: 1 },
                  ]}
                >
                  {ussdVerdict.riskLevel.toUpperCase()} · {ussdVerdict.riskScore}/100
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    setUssdVerdict(null);
                    setUssdCheckedTarget(null);
                  }}
                  style={styles.clearBtn}
                >
                  <Ionicons
                    name="refresh-outline"
                    size={14}
                    color={verdictPalette(mapOfflineLevel(ussdVerdict.riskLevel)).txt}
                  />
                  <Text
                    style={[
                      styles.clearTxt,
                      { color: verdictPalette(mapOfflineLevel(ussdVerdict.riskLevel)).txt },
                    ]}
                  >
                    Clear
                  </Text>
                </TouchableOpacity>
              </View>
              {ussdCheckedTarget ? (
                <Text
                  style={[
                    styles.checkedTargetTxt,
                    { color: verdictPalette(mapOfflineLevel(ussdVerdict.riskLevel)).txt },
                  ]}
                >
                  Checked: {ussdCheckedTarget}
                </Text>
              ) : null}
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
  multiline: { minHeight: 94, textAlignVertical: "top" },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  sampleChip: {
    borderWidth: 1,
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: "100%",
  },
  sampleTxt: { fontSize: 11, fontWeight: "700" },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 10,
    paddingVertical: 13,
    elevation: 4,
  },
  btnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },
  resultBox: { borderRadius: 10, padding: 12, borderWidth: 1, gap: 5 },
  resultTopRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  resultTitle: { fontSize: 12.5, fontWeight: "800" },
  clearBtn: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 6, paddingVertical: 2 },
  clearTxt: { fontSize: 11, fontWeight: "700" },
  checkedTargetTxt: { fontSize: 11, fontWeight: "700", opacity: 0.9 },
  resultBody: { fontSize: 12, lineHeight: 18 },
});
