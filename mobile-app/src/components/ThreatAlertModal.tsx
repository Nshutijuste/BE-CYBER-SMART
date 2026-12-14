import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { Image, Linking, Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { AppTheme } from "../theme/theme";

export interface ThreatAlertData {
  visible: boolean;
  title: string;
  target: string;
  score: number;
  reasons: string[];
}

export function ThreatAlertModal({
  data,
  theme,
  onClose,
}: {
  data: ThreatAlertData;
  theme: AppTheme;
  onClose: () => void;
}) {
  const isLight = theme.mode === "light";
  const cardColors: readonly [string, string] = isLight
    ? ["#FFFFFF", "#F8FBFF"]
    : ["#091A3C", "#030B1C"];

  return (
    <Modal visible={data.visible} transparent animationType="fade" onRequestClose={onClose}>
      <View
        style={[
          styles.backdrop,
          { backgroundColor: isLight ? "rgba(15, 23, 42, 0.58)" : "rgba(2, 8, 23, 0.88)" },
        ]}
      >
        <LinearGradient
          colors={cardColors}
          style={[styles.card, { borderColor: isLight ? "#CBD5E1" : "rgba(239, 68, 68, 0.55)" }]}
        >
          <LinearGradient
            colors={["#E53935", "#F5820D", "#0066FF"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.accentStrip}
          />

          <View
            style={[
              styles.topbar,
              {
                backgroundColor: isLight ? "#FFFFFF" : "#040E24",
                borderBottomColor: theme.headerBorder,
              },
            ]}
          >
            <View style={styles.brandRow}>
              <Image
                source={require("../../assets/logo-brain.png")}
                style={styles.logo}
                resizeMode="contain"
              />
              <Text style={styles.wordmark}>
                <Text style={{ color: theme.brandBe, fontStyle: "italic", fontSize: 12 }}>Be </Text>
                <Text style={{ color: theme.brandCyber }}>Cyber</Text>
                <Text style={{ color: theme.brandSmart }}>Smart</Text>
              </Text>
            </View>
            <View
              style={[
                styles.badge,
                { backgroundColor: theme.dangerBg, borderColor: theme.dangerBorder },
              ]}
            >
              <Text style={[styles.badgeTxt, { color: theme.dangerText }]}>
                HIGH RISK · {data.score}/100
              </Text>
            </View>
          </View>

          <View style={styles.body}>
            <View style={styles.hero}>
              <LinearGradient colors={["#B91C1C", "#EF4444"]} style={styles.orb}>
                <Ionicons name="shield-outline" size={26} color="#FFFFFF" />
              </LinearGradient>
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: theme.text }]}>{data.title}</Text>
                <Text style={[styles.sub, { color: theme.textMuted }]}>
                  Do NOT enter your MoMo PIN, OTP, password, or install unknown files.
                </Text>
              </View>
            </View>

            {data.target ? (
              <View
                style={[
                  styles.targetBox,
                  { backgroundColor: theme.dangerBg, borderColor: theme.dangerBorder },
                ]}
              >
                <Text style={[styles.targetTxt, { color: theme.dangerText }]} numberOfLines={2}>
                  {data.target}
                </Text>
              </View>
            ) : null}

            <View style={styles.reasons}>
              {data.reasons.slice(0, 4).map((r, i) => (
                <View
                  key={String(i)}
                  style={[
                    styles.reasonRow,
                    { backgroundColor: theme.surfaceAlt, borderColor: theme.divider },
                  ]}
                >
                  <Text style={[styles.reasonTxt, { color: theme.text }]}>{r}</Text>
                </View>
              ))}
            </View>

            <TouchableOpacity activeOpacity={0.85} onPress={onClose}>
              <LinearGradient
                colors={theme.primaryGradient}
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
    alignItems: "center",
    justifyContent: "center",
    padding: 18,
  },
  card: {
    width: "100%",
    borderRadius: 18,
    borderWidth: 1.5,
    overflow: "hidden",
    elevation: 16,
  },
  accentStrip: { height: 4, width: "100%" },
  topbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  logo: { width: 24, height: 24 },
  wordmark: { fontSize: 14, fontWeight: "800" },
  badge: {
    borderWidth: 1,
    borderRadius: 99,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  badgeTxt: { fontSize: 10, fontWeight: "800" },
  body: { padding: 18, gap: 12 },
  hero: { flexDirection: "row", alignItems: "center", gap: 12 },
  orb: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 16, fontWeight: "800" },
  sub: { fontSize: 12.5, marginTop: 2, lineHeight: 17 },
  targetBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  targetTxt: { fontSize: 12, fontWeight: "700" },
  reasons: { gap: 7 },
  reasonRow: {
    borderWidth: 1,
    borderLeftWidth: 4,
    borderLeftColor: "#E53935",
    borderRadius: 8,
    padding: 10,
  },
  reasonTxt: { fontSize: 12.5, lineHeight: 17, fontWeight: "500" },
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
