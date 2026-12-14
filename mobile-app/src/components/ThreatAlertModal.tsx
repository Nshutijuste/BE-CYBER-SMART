import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { Linking, Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";

export interface ThreatAlertData {
  visible: boolean;
  title: string;
  target: string;
  score: number;
  reasons: string[];
}

export function ThreatAlertModal({
  data,
  onClose,
}: {
  data: ThreatAlertData;
  onClose: () => void;
}) {
  return (
    <Modal visible={data.visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <LinearGradient
          colors={["#081736", "#030B1C"]}
          style={styles.card}
        >
          <View style={styles.topbar}>
            <Text style={styles.brand}>BeCyberSmart Safeguard</Text>
            <View style={styles.badge}>
              <Text style={styles.badgeTxt}>HIGH RISK · {data.score}/100</Text>
            </View>
          </View>

          <View style={styles.body}>
            <View style={styles.hero}>
              <LinearGradient colors={["#B91C1C", "#EF4444"]} style={styles.orb}>
                <Ionicons name="shield-outline" size={26} color="#FFFFFF" />
              </LinearGradient>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{data.title}</Text>
                <Text style={styles.sub}>
                  Do NOT enter your MoMo PIN, OTP, password, or install unknown files.
                </Text>
              </View>
            </View>

            {data.target ? (
              <View style={styles.targetBox}>
                <Text style={styles.targetTxt} numberOfLines={2}>
                  {data.target}
                </Text>
              </View>
            ) : null}

            <View style={styles.reasons}>
              {data.reasons.slice(0, 4).map((r, i) => (
                <View key={String(i)} style={styles.reasonRow}>
                  <Text style={styles.reasonTxt}>{r}</Text>
                </View>
              ))}
            </View>

            <TouchableOpacity activeOpacity={0.85} onPress={onClose}>
              <LinearGradient
                colors={["#00357A", "#0066FF"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.primaryBtn}
              >
                <Text style={styles.primaryTxt}>Stay Safe &amp; Close</Text>
                <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.callBtn}
              onPress={() => Linking.openURL("tel:166")}
            >
              <Ionicons name="call" size={15} color="#FFFFFF" />
              <Text style={styles.callTxt}>Call RIB Cybercrime (166)</Text>
            </TouchableOpacity>
          </View>
        </LinearGradient>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(2, 8, 23, 0.88)",
    alignItems: "center",
    justifyContent: "center",
    padding: 18,
  },
  card: {
    width: "100%",
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: "rgba(239, 68, 68, 0.65)",
    overflow: "hidden",
    elevation: 16,
  },
  topbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#040E24",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(56, 139, 253, 0.25)",
  },
  brand: { color: "#FFFFFF", fontSize: 12.5, fontWeight: "800" },
  badge: {
    backgroundColor: "rgba(229, 57, 53, 0.22)",
    borderColor: "#EF4444",
    borderWidth: 1,
    borderRadius: 99,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  badgeTxt: { color: "#FCA5A5", fontSize: 10, fontWeight: "800" },
  body: { padding: 18, gap: 12 },
  hero: { flexDirection: "row", alignItems: "center", gap: 12 },
  orb: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  sub: { color: "#94A3B8", fontSize: 12, marginTop: 2, lineHeight: 17 },
  targetBox: {
    backgroundColor: "#020817",
    borderColor: "rgba(239, 68, 68, 0.4)",
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  targetTxt: { color: "#FCA5A5", fontSize: 12, fontWeight: "600" },
  reasons: { gap: 7 },
  reasonRow: {
    backgroundColor: "rgba(15, 23, 42, 0.85)",
    borderLeftWidth: 3,
    borderLeftColor: "#EF4444",
    borderRadius: 8,
    padding: 10,
  },
  reasonTxt: { color: "#E2E8F0", fontSize: 12.5, lineHeight: 17 },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 10,
    paddingVertical: 13,
  },
  primaryTxt: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  callBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#16A34A",
    borderRadius: 10,
    paddingVertical: 11,
  },
  callTxt: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
});
