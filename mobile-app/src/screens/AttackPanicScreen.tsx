import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Linking,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { classifyAttackOffline, getOfflineGuidedFlow } from "../data/offlineBundle";
import { Lang } from "../i18n/translations";
import { classifyAttackEmergency, fetchGuidedFlow } from "../services/api";
import { AppTheme } from "../theme/theme";

const QUICK_ATTACKS: {
  id: string;
  label: string;
  sub: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  {
    id: "mobile_money_scam",
    label: "MoMo Wrong Transfer / PIN Trap",
    sub: "Fake reversal or *182* PIN prompt",
    icon: "cash-outline",
  },
  {
    id: "account_hijack",
    label: "SIM Swap / WhatsApp Hacked",
    sub: "Sudden 'No Service' or 6-digit OTPs",
    icon: "phone-portrait-outline",
  },
  {
    id: "phishing_link",
    label: "Clicked a Fake Bank / Irembo Link",
    sub: "Entered password or card on fake site",
    icon: "link-outline",
  },
  {
    id: "extortion_or_impersonation",
    label: "Blackmail / Impersonation Scam",
    sub: "Fake relative or threatening messages",
    icon: "warning-outline",
  },
];

interface FlowStep {
  id: string;
  title: string;
  instruction: string;
  warning?: string | null;
}

export function AttackPanicScreen({ lang, theme }: { lang: Lang; theme: AppTheme }) {
  const [customMsg, setCustomMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [flowTitle, setFlowTitle] = useState<string | null>(null);
  const [flowUrgency, setFlowUrgency] = useState<string | null>(null);
  const [steps, setSteps] = useState<FlowStep[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function runGuidedResponse(category?: string, message?: string) {
    setLoading(true);
    setErrorMsg(null);
    const localCat = category || (message ? classifyAttackOffline(message) : "mobile_money_scam");
    // Show full bundled on-device guided flow immediately (zero cable/PC dependency!)
    const localFlow = getOfflineGuidedFlow(localCat, lang);
    setFlowTitle(localFlow.title);
    setFlowUrgency(localFlow.urgency);
    setSteps(localFlow.steps);

    // Optional live server upgrade if reachable (silent fallback — never breaks offline)
    try {
      let targetCat = category || localCat;
      if (!category && message) {
        const cls = await classifyAttackEmergency(message, lang);
        if (cls?.category) targetCat = cls.category;
      }
      const flow = await fetchGuidedFlow(targetCat, lang);
      if (flow?.steps?.length) {
        setFlowTitle(flow.title);
        setFlowUrgency(flow.urgency);
        setSteps(flow.steps);
      }
    } catch {
      // Already showing full bundled on-device guided flow — no error!
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.panicCard,
          { backgroundColor: theme.dangerBg, borderColor: theme.dangerBorder },
        ]}
      >
        <View style={styles.panicHeader}>
          <View style={styles.panicIcon}>
            <Ionicons name="alert-circle" size={22} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.panicTitle, { color: theme.dangerText }]}>
              UNDER ATTACK? INSTANT LOCKDOWN
            </Text>
            <Text style={[styles.panicSub, { color: theme.dangerText }]}>
              Tap what is happening right now for verified emergency steps
            </Text>
          </View>
        </View>

        <View style={styles.scenarioList}>
          {QUICK_ATTACKS.map((item) => (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.85}
              style={[
                styles.scenarioBtn,
                { backgroundColor: theme.surface, borderColor: theme.cardBorder },
              ]}
              onPress={() => runGuidedResponse(item.id)}
            >
              <View style={styles.scenarioIcon}>
                <Ionicons name={item.icon} size={18} color="#E53935" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.scenarioTxt, { color: theme.text }]}>{item.label}</Text>
                <Text style={[styles.scenarioSub, { color: theme.textMuted }]}>{item.sub}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
            </TouchableOpacity>
          ))}
        </View>

        <TextInput
          style={[
            styles.input,
            { backgroundColor: theme.surface, borderColor: theme.inputBorder, color: theme.text },
          ]}
          placeholder="Or describe what is happening right now…"
          placeholderTextColor={theme.placeholder}
          value={customMsg}
          onChangeText={setCustomMsg}
        />

        <TouchableOpacity
          activeOpacity={0.85}
          disabled={loading}
          onPress={() => {
            if (customMsg.trim().length >= 5) void runGuidedResponse(undefined, customMsg.trim());
          }}
        >
          <LinearGradient
            colors={["#B91C1C", "#EF4444"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.redBtn}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Text style={styles.redBtnTxt}>Get Lockdown Plan</Text>
                <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
              </>
            )}
          </LinearGradient>
        </TouchableOpacity>

        <View style={styles.callRow}>
          <TouchableOpacity style={styles.callBtn} onPress={() => Linking.openURL("tel:166")}>
            <Ionicons name="call" size={15} color="#FFFFFF" />
            <Text style={styles.callTxt}>Call RIB 166</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.callBtn} onPress={() => Linking.openURL("tel:100")}>
            <Ionicons name="call" size={15} color="#FFFFFF" />
            <Text style={styles.callTxt}>MTN / Airtel 100</Text>
          </TouchableOpacity>
        </View>
      </View>

      {errorMsg ? (
        <View
          style={[
            styles.errBox,
            { backgroundColor: theme.warnBg, borderColor: theme.warnBorder },
          ]}
        >
          <Text style={[styles.errTxt, { color: theme.warnText }]}>{errorMsg}</Text>
        </View>
      ) : null}

      {steps.length > 0 ? (
        <View
          style={[
            styles.stepsCard,
            { backgroundColor: theme.surface, borderColor: theme.cardBorder },
          ]}
        >
          <View style={styles.stepsHeaderRow}>
            <Ionicons name="shield-checkmark" size={20} color="#16A34A" />
            <Text style={[styles.stepsHeader, { color: theme.text }]}>
              {flowTitle} {flowUrgency ? `(${flowUrgency.toUpperCase()})` : ""}
            </Text>
          </View>
          {steps.map((s, idx) => (
            <View
              key={s.id || String(idx)}
              style={[
                styles.stepItem,
                { backgroundColor: theme.surfaceAlt, borderColor: theme.divider },
              ]}
            >
              <View style={styles.stepNum}>
                <Text style={styles.stepNumTxt}>{idx + 1}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.stepTitle, { color: theme.text }]}>{s.title}</Text>
                <Text style={[styles.stepBody, { color: theme.textMuted }]}>{s.instruction}</Text>
                {s.warning ? <Text style={styles.stepWarn}>⚠ {s.warning}</Text> : null}
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  panicCard: {
    borderWidth: 1.5,
    borderRadius: 16,
    padding: 16,
    gap: 12,
    elevation: 3,
  },
  panicHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  panicIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: "#E53935",
    alignItems: "center",
    justifyContent: "center",
  },
  panicTitle: { fontSize: 13.5, fontWeight: "800", letterSpacing: 0.3 },
  panicSub: { fontSize: 11.5, opacity: 0.9, marginTop: 2 },
  scenarioList: { gap: 8 },
  scenarioBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    elevation: 1,
  },
  scenarioIcon: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: "rgba(229, 57, 53, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  scenarioTxt: { fontSize: 13, fontWeight: "700" },
  scenarioSub: { fontSize: 11, marginTop: 1 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    fontSize: 13.5,
  },
  redBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 10,
    paddingVertical: 13,
    elevation: 3,
  },
  redBtnTxt: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
  callRow: { flexDirection: "row", gap: 10 },
  callBtn: {
    flex: 1,
    flexDirection: "row",
    gap: 6,
    backgroundColor: "#16A34A",
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: "center",
    justifyContent: "center",
    elevation: 2,
  },
  callTxt: { color: "#FFFFFF", fontWeight: "700", fontSize: 13 },
  errBox: { borderWidth: 1, borderRadius: 12, padding: 12 },
  errTxt: { fontSize: 12, lineHeight: 18 },
  stepsCard: { borderWidth: 1, borderRadius: 14, padding: 16, gap: 10, elevation: 2 },
  stepsHeaderRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepsHeader: { fontSize: 15, fontWeight: "800", flex: 1 },
  stepItem: {
    flexDirection: "row",
    gap: 10,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  stepNum: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#0066FF",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  stepNumTxt: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  stepTitle: { fontSize: 13, fontWeight: "700" },
  stepBody: { fontSize: 12, lineHeight: 18, marginTop: 2 },
  stepWarn: { color: "#F5820D", fontSize: 11.5, fontWeight: "600", marginTop: 4 },
});
