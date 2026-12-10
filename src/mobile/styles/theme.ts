import { Platform } from "react-native";

// Shared mobile theme tokens.
// Palette: deep slate workspace + indigo brand, neutral slate greys for content.
export const colors = {
  primary: "#4F46E5",
  primaryDark: "#4338CA",
  primarySoft: "#EEF2FF",
  primaryBorder: "#C7D2FE",
  accent: "#6366F1",
  accentSoft: "#E0E7FF",
  background: "#F5F7FB",
  surface: "#FFFFFF",
  surfaceMuted: "#F1F5F9",
  text: "#0F172A",
  textSoft: "#5B6B80",
  border: "#E2E8F0",
  borderStrong: "#CBD5E1",
  danger: "#CF2222",
  dangerDark: "#B91C1C",
  dangerSoft: "#FEF2F2",
  warning: "#B45309",
  warningSoft: "#FEF3C7",
  success: "#047857",
  shadow: "#0F172A",
  workspace: "#111827",
  workspaceRaised: "#1F2937",
  workspaceBorder: "#374151",
  onWorkspace: "#FFFFFF",
  onWorkspaceMuted: "#CBD5E1",
  highlight: "#C7D2FE",
  overlay: "rgba(15, 23, 42, 0.55)",
} as const;

export const tones = {
  leaf: { ink: "#047857", paper: "#D1FAE5" },
  plum: { ink: "#A21CAF", paper: "#FAE8FF" },
  ochre: { ink: "#B45309", paper: "#FEF3C7" },
  clay: { ink: "#BE123C", paper: "#FFE4E6" },
} as const;

// Clean system sans-serif for headings (replaces the old serif display face).
export const displayFont = Platform.OS === "ios" ? "System" : "sans-serif";
export const radius = { small: 10, control: 12, card: 18, panel: 24, pill: 99 } as const;
export const spacing = { gutter: 16, section: 18, row: 12, control: 48 } as const;

export const cardShadow = {
  shadowColor: colors.shadow,
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.06,
  shadowRadius: 14,
  elevation: 2,
} as const;
