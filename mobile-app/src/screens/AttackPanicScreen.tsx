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

import { Lang } from "../i18n/translations";
import { classifyAttackEmergency, fetchGuidedFlow } from "../services/api";

const QUICK_ATTACKS = [
  {
    id: "mobile_money_scam",
    label: "MoMo Wrong Transfer / PIN Trap",
    prompt: "Someone sent a fake MoMo message asking me to refund or dial *182* with my PIN",
  },
  {
    id: "account_hijack",
    label: "SIM Swap / Sudden No Service / WhatsApp Hacked",
    prompt: "My phone suddenly lost signal No Service and I got 6-digit OTP login codes",
  },
  {
    id: "phishing_link",
    label: "I Clicked a Fake Bank / Irembo Link",
    prompt: "I clicked a suspicious link and entered my password on a fake website",
  },
  {
    id: "extortion_or_impersonation",
    label: "Blackmail / Impersonation Scam",
    prompt: "Someone is impersonating a relative or threatening me with edited photos",
  },
];

interface FlowStep {
  id: string;
  title: string;
  instruction: string;
  warning?: string | null;
}

export function AttackPanicScreen({ lang }: { lang: Lang }) {
  const [customMsg, setCustomMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [flowTitle, setFlowTitle] = useState<string | null>(null);
  const [flowUrgency, setFlowUrgency] = useState<string | null>(null);
  const [steps, setSteps] = useState<FlowStep[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function runGuidedResponse(category?: string, message?: string) {
    setLoading(true);
    setErrorMsg(null);
    try {
      let targetCat = category || "mobile_money_scam";
      if (!category && message) {
        const cls = await classifyAttackEmergency(message, lang);
        targetCat = cls.category || "mobile_money_scam";
      }
      const flow = await fetchGuidedFlow(targetCat, lang);
      setFlowTitle(flow.title);
      setFlowUrgency(flow.urgency);
      setSteps(flow.steps || []);
    } catch {
      setErrorMsg(
        "Offline emergency fallback: (1) Do NOT enter any PIN/OTP, (2) Disconnect Wi-Fi/Data if malware was opened, (3) Call RIB 166 or MTN/Airtel 100 immediately.",
      );
      setSteps([]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.panicCard}>
        <Text style={styles.panicTitle}>UNDER ATTACK? GET INSTANT LOCKDOWN STEPS</Text>
        <Text style={styles.panicSub}>
          Tap what is happening right now for verified emergency steps (powered by BeCyberSmart Triage):
        </Text>

        {QUICK_ATTACKS.map((item) => (
          <TouchableOpacity
            key={item.id}
            style={styles.scenarioBtn}
            onPress={() => runGuidedResponse(item.id)}
          >
            <Text style={styles.scenarioTxt}>{item.label}</Text>
          </TouchableOpacity>
        ))}

        <TextInput
          style={styles.input}
          placeholder="Or describe what is happening right now…"
          placeholderTextColor="#94A3B8"
          value={customMsg}
          onChangeText={setCustomMsg}
        />
        <TouchableOpacity
          style={styles.redBtn}
          disabled={loading}
          onPress={() => {
            if (customMsg.trim().length >= 5) void runGuidedResponse(undefined, customMsg.trim());
          }}
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.redBtnTxt}>Analyze Attack &amp; Get Lockdown Plan</Text>
          )}
        </TouchableOpacity>

        <View style={styles.callRow}>
          <TouchableOpacity style={styles.callBtn} onPress={() => Linking.openURL("tel:166")}>
            <Text style={styles.callTxt}>Call RIB 166</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.callBtn} onPress={() => Linking.openURL("tel:100")}>
            <Text style={styles.callTxt}>MTN / Airtel 100</Text>
          </TouchableOpacity>
        </View>
      </View>

      {errorMsg ? (
        <View style={styles.errBox}>
          <Text style={styles.errTxt}>{errorMsg}</Text>
        </View>
      ) : null}

      {steps.length > 0 ? (
        <View style={styles.stepsCard}>
          <Text style={styles.stepsHeader}>
            {flowTitle} {flowUrgency ? `(${flowUrgency.toUpperCase()})` : ""}
          </Text>
          {steps.map((s, idx) => (
            <View key={s.id || String(idx)} style={styles.stepItem}>
              <Text style={styles.stepTitle}>
                {idx + 1}. {s.title}
              </Text>
              <Text style={styles.stepBody}>{s.instruction}</Text>
              {s.warning ? <Text style={styles.stepWarn}>⚠ {s.warning}</Text> : null}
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
    backgroundColor: "#2A0A0A",
    borderColor: "#E53935",
    borderWidth: 1.5,
    borderRadius: 8,
    padding: 16,
    gap: 10,
  },
  panicTitle: { color: "#FCA5A5", fontSize: 14, fontWeight: "800", letterSpacing: 0.4 },
  panicSub: { color: "#FECACA", fontSize: 12, lineHeight: 17 },
  scenarioBtn: {
    backgroundColor: "#450A0A",
    borderColor: "#EF4444",
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
  },
  scenarioTxt: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  input: {
    backgroundColor: "#030B1C",
    color: "#FFFFFF",
    borderColor: "#7F1D1D",
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    fontSize: 13,
  },
  redBtn: {
    backgroundColor: "#E53935",
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  redBtnTxt: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
  callRow: { flexDirection: "row", gap: 8, marginTop: 4 },
  callBtn: {
    flex: 1,
    backgroundColor: "#16A34A",
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: "center",
  },
  callTxt: { color: "#FFFFFF", fontWeight: "700", fontSize: 13 },
  errBox: {
    backgroundColor: "#431407",
    borderColor: "#F5820D",
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
  },
  errTxt: { color: "#FED7AA", fontSize: 12, lineHeight: 18 },
  stepsCard: {
    backgroundColor: "#081736",
    borderColor: "#1E3A8A",
    borderWidth: 1,
    borderRadius: 8,
    padding: 16,
    gap: 10,
  },
  stepsHeader: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  stepItem: {
    backgroundColor: "#030B1C",
    borderColor: "#1E293B",
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    gap: 4,
  },
  stepTitle: { color: "#93C5FD", fontSize: 13, fontWeight: "700" },
  stepBody: { color: "#E2E8F0", fontSize: 12, lineHeight: 18 },
  stepWarn: { color: "#FDBA74", fontSize: 11.5, marginTop: 2 },
});
