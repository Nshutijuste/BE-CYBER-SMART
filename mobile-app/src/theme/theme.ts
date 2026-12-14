export type ThemeMode = "dark" | "light";

export interface AppTheme {
  mode: ThemeMode;
  bg: string;
  headerGradient: readonly [string, string, string];
  headerBorder: string;
  surface: string;
  surfaceAlt: string;
  cardBorder: string;
  divider: string;
  text: string;
  textMuted: string;
  textAccent: string;
  inputBg: string;
  inputBorder: string;
  placeholder: string;
  primaryGradient: readonly [string, string];
  secondaryBtnBg: string;
  secondaryBtnBorder: string;
  secondaryBtnText: string;
  bottomBarBg: string;
  bottomBarBorder: string;
  navInactive: string;
  navActive: string;
  safeBg: string;
  safeBorder: string;
  safeText: string;
  warnBg: string;
  warnBorder: string;
  warnText: string;
  dangerBg: string;
  dangerBorder: string;
  dangerText: string;
  brandBe: string;
  brandCyber: string;
  brandSmart: string;
}

export const DARK_THEME: AppTheme = {
  mode: "dark",
  bg: "#020817",
  headerGradient: ["#030B1C", "#071B44", "#0A2458"],
  headerBorder: "rgba(56, 139, 253, 0.24)",
  surface: "#081736",
  surfaceAlt: "#040E24",
  cardBorder: "rgba(56, 139, 253, 0.28)",
  divider: "rgba(148, 163, 184, 0.16)",
  text: "#F8FAFC",
  textMuted: "#94A3B8",
  textAccent: "#93C5FD",
  inputBg: "#030B1C",
  inputBorder: "#1E3A8A",
  placeholder: "#64748B",
  primaryGradient: ["#00357A", "#0066FF"],
  secondaryBtnBg: "#0B1B3D",
  secondaryBtnBorder: "#1E3A8A",
  secondaryBtnText: "#F8FAFC",
  bottomBarBg: "#061129",
  bottomBarBorder: "rgba(56, 139, 253, 0.25)",
  navInactive: "#64748B",
  navActive: "#60A5FA",
  safeBg: "#052E16",
  safeBorder: "#16A34A",
  safeText: "#DCFCE7",
  warnBg: "#431407",
  warnBorder: "#F5820D",
  warnText: "#FFEDD5",
  dangerBg: "#450A0A",
  dangerBorder: "#E53935",
  dangerText: "#FEE2E2",
  brandBe: "#22C55E",
  brandCyber: "#FFFFFF",
  brandSmart: "#22C55E",
};

export const LIGHT_THEME: AppTheme = {
  mode: "light",
  bg: "#F1F5FB",
  headerGradient: ["#FFFFFF", "#F8FAFC", "#EFF6FF"],
  headerBorder: "#DBEAFE",
  surface: "#FFFFFF",
  surfaceAlt: "#F8FAFC",
  cardBorder: "#DBEAFE",
  divider: "#E2E8F0",
  text: "#0B1C3D",
  textMuted: "#475569",
  textAccent: "#00357A",
  inputBg: "#F8FAFC",
  inputBorder: "#CBD5E1",
  placeholder: "#94A3B8",
  primaryGradient: ["#00357A", "#0066FF"],
  secondaryBtnBg: "#FFFFFF",
  secondaryBtnBorder: "#CBD5E1",
  secondaryBtnText: "#00357A",
  bottomBarBg: "#FFFFFF",
  bottomBarBorder: "#DBEAFE",
  navInactive: "#64748B",
  navActive: "#0066FF",
  safeBg: "#ECFDF5",
  safeBorder: "#16A34A",
  safeText: "#14532D",
  warnBg: "#FFF7ED",
  warnBorder: "#F5820D",
  warnText: "#7C2D12",
  dangerBg: "#FEF2F2",
  dangerBorder: "#E53935",
  dangerText: "#7F1D1D",
  brandBe: "#16A34A",
  brandCyber: "#0F172A",
  brandSmart: "#0066FF",
};
