import { Platform } from "react-native";

// Warm surfaces for reading and evergreen accents for selection and scheduling.
export const palette = {
  light: {
    canvas: "#FAF9F6",
    surfaceSubtle: "#EFEEE8",
    ink: "#1B2623",
    muted: "#58655F",
    divider: "#DFE2DB",
    accent: "#126651",
    onAccent: "#FFFFFF",
    selected: "#E4EFE8",
    success: "#146650",
    warning: "#904909",
    danger: "#B42318",
    workspace: "#182F29",
    workspaceSelected: "#29483D",
    workspaceText: "#F1F6F1",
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
  primaryDark: "#124F40",
  primarySoft: p.selected,
  primaryBorder: "#BED2C6",
  accent: p.accent,
  accentSoft: p.selected,
  background: p.canvas,
  surface: "#FFFEFA",
  surfaceMuted: p.surfaceSubtle,
  text: p.ink,
  textSoft: p.muted,
  border: p.divider,
  borderStrong: "#C8D0C8",
  danger: p.danger,
  dangerDark: "#912018",
  dangerSoft: "#FEF3F2",
  warning: p.warning,
  warningSoft: "#FFF4E5",
  success: p.success,
  shadow: "#0F172A",
  workspace: p.workspace,
  workspaceRaised: p.workspaceSelected,
  workspaceBorder: "#34574B",
  workspaceBranch: "#73988A",
  workspaceBadge: "#406357",
  workspaceAccent: "#9DD0B7",
  onWorkspace: p.workspaceText,
  onWorkspaceMuted: "#B8CFC4",
  onAccent: p.onAccent,
  highlight: p.selected,
  overlay: "rgba(17, 29, 25, 0.40)",
  // Agenda accent bars: events vs. task deadlines (meaning, not position).
  eventBar: p.accent,
  taskBar: "#E8913A",
} as const;

export const tones = {
  leaf: { ink: "#146650", paper: "#E3F4EC" },
  plum: { ink: "#365767", paper: "#E8EEF0" },
  ochre: { ink: "#904909", paper: "#FFF4E5" },
  clay: { ink: "#B42318", paper: "#FEF3F2" },
} as const;

export const displayFont = Platform.OS === "ios" ? "System" : "sans-serif";
export const radius = { action: 7, small: 10, control: 12, card: 16, panel: 24, pill: 99 } as const;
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
