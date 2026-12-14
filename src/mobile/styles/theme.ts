import { Platform } from "react-native";

// DayMate design tokens (DayMate-UI/01-THIET-KE.md §2).
// Role-based palette: flat white canvas, ink text, indigo accent for actions.
// The dark "workspace" family is reserved for the project drawer only.
export const palette = {
  light: {
    canvas: "#FFFFFF",
    surfaceSubtle: "#F5F6F9",
    ink: "#191B24",
    muted: "#606574",
    divider: "#E6E8EE",
    accent: "#473AC9",
    onAccent: "#FFFFFF",
    selected: "#EFEEFF",
    success: "#146650",
    warning: "#904909",
    danger: "#B42318",
    workspace: "#1C1D3B",
    workspaceSelected: "#363962",
    workspaceText: "#F5F5FF",
  },
  // Dark values are kept for the architecture; the dark theme is not wired up yet.
  dark: {
    canvas: "#13151D",
    surfaceSubtle: "#1E212C",
    ink: "#F4F5FA",
    muted: "#B7BDCC",
    divider: "#333746",
    accent: "#BDB6FF",
    onAccent: "#20194F",
    selected: "#312E52",
    success: "#84E0BD",
    warning: "#FFCA88",
    danger: "#FFA99F",
    workspace: "#14162B",
    workspaceSelected: "#2B2F51",
    workspaceText: "#F5F5FF",
  },
} as const;

const p = palette.light;

// Legacy token names used across the app, mapped onto the new roles so every
// screen picks up the same visual language.
export const colors = {
  primary: p.accent,
  primaryDark: "#3A2EB0",
  primarySoft: p.selected,
  primaryBorder: "#D4D0FA",
  accent: p.accent,
  accentSoft: p.selected,
  background: p.canvas,
  surface: p.canvas,
  surfaceMuted: p.surfaceSubtle,
  text: p.ink,
  textSoft: p.muted,
  border: p.divider,
  borderStrong: "#D2D5DE",
  danger: p.danger,
  dangerDark: "#912018",
  dangerSoft: "#FEF3F2",
  warning: p.warning,
  warningSoft: "#FFF4E5",
  success: p.success,
  shadow: "#0F172A",
  workspace: p.workspace,
  workspaceRaised: p.workspaceSelected,
  workspaceBorder: "#2E3160",
  onWorkspace: p.workspaceText,
  onWorkspaceMuted: "#B9BCDA",
  onAccent: p.onAccent,
  highlight: p.selected,
  overlay: "rgba(25, 27, 36, 0.5)",
  // Agenda accent bars: events vs. task deadlines (meaning, not position).
  eventBar: p.accent,
  taskBar: "#E8913A",
} as const;

export const tones = {
  leaf: { ink: "#146650", paper: "#E3F4EC" },
  plum: { ink: "#3A2EB0", paper: "#EFEEFF" },
  ochre: { ink: "#904909", paper: "#FFF4E5" },
  clay: { ink: "#B42318", paper: "#FEF3F2" },
} as const;

export const displayFont = Platform.OS === "ios" ? "System" : "sans-serif";
export const radius = { small: 10, control: 12, card: 16, panel: 24, pill: 99 } as const;
export const spacing = { gutter: 16, section: 20, row: 12, control: 48 } as const;

/** Type scale (size / line height) from the design hand-off. */
export const type = {
  display: { fontSize: 30, lineHeight: 38, fontWeight: "700" },
  appBar: { fontSize: 20, lineHeight: 26, fontWeight: "600" },
  group: { fontSize: 17, lineHeight: 24, fontWeight: "600" },
  item: { fontSize: 16, lineHeight: 22, fontWeight: "500" },
  body: { fontSize: 16, lineHeight: 24, fontWeight: "400" },
  meta: { fontSize: 14, lineHeight: 20, fontWeight: "400" },
  tab: { fontSize: 12, lineHeight: 16, fontWeight: "500" },
} as const;

// Flat surfaces: only things that truly float (sheets, FAB) get elevation.
export const cardShadow = {
  shadowColor: colors.shadow,
  shadowOffset: { width: 0, height: 0 },
  shadowOpacity: 0,
  shadowRadius: 0,
  elevation: 0,
} as const;

export const floatingShadow = {
  shadowColor: colors.shadow,
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.16,
  shadowRadius: 10,
  elevation: 4,
} as const;
