import { Platform } from "react-native";

// Shared mobile theme tokens.
export const colors = {
  primary: "#285C48",
  primaryDark: "#204A3C",
  primarySoft: "#E2EBDF",
  primaryBorder: "#C2D4C0",
  accent: "#2E745F",
  accentSoft: "#DDEFE6",
  background: "#F4F1E9",
  surface: "#FFFCF7",
  surfaceMuted: "#EDE9DE",
  text: "#242923",
  textSoft: "#595C51",
  border: "#DDDACC",
  borderStrong: "#C7C7B8",
  danger: "#A73E35",
  dangerDark: "#852D29",
  dangerSoft: "#F8E5DF",
  warning: "#845116",
  warningSoft: "#F7ECD2",
  success: "#2B694F",
  shadow: "#172B23",
  workspace: "#202F29",
  workspaceRaised: "#34483D",
  workspaceBorder: "#4C6154",
  onWorkspace: "#FFFCF3",
  onWorkspaceMuted: "#CCD9CF",
  highlight: "#D2E5AB",
  overlay: "rgba(27, 38, 33, 0.56)",
} as const;

export const tones = {
  leaf: { ink: "#295440", paper: "#E1EDD8" },
  plum: { ink: "#644260", paper: "#EEE1EF" },
  ochre: { ink: "#785121", paper: "#F5E6C7" },
  clay: { ink: "#8B3F33", paper: "#F7E0D6" },
} as const;

export const displayFont = Platform.OS === "ios" ? "Georgia" : "serif";
export const radius = { small: 8, control: 10, card: 14, panel: 20, pill: 99 } as const;
export const spacing = { gutter: 16, section: 16, row: 12, control: Platform.OS === "android" ? 48 : 44 } as const;

export const cardShadow = {
  shadowColor: colors.shadow,
  shadowOffset: { width: 0, height: 3 },
  shadowOpacity: 0.05,
  shadowRadius: 8,
  elevation: 1,
} as const;
