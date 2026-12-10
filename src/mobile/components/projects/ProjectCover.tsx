import type { ReactNode } from "react";
import { ImageBackground, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { colors, tones } from "../../styles/theme.ts";
import type { Project } from "../../types/api.ts";
import Icon, { type IconName } from "../ui/Icon.tsx";

const covers = {
  independent: require("../../assets/project-cover-independent.webp"),
  hierarchical: require("../../assets/project-cover-hierarchical.webp"),
};

export default function ProjectCover({ kind, children, style }: {
  kind: Project["kind"];
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <ImageBackground source={covers[kind]} resizeMode="cover" style={[s.cover, style]}>
      {children}
    </ImageBackground>
  );
}

export function ProjectStamp({ icon, tone, compact }: {
  icon: IconName;
  tone: keyof typeof tones;
  compact?: boolean;
}) {
  const { ink, paper } = tones[tone];
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
      style={[s.stampBacking, compact && s.compact]}>
      <View style={[s.stampFace, { backgroundColor: paper }]}>
        <Icon name={icon} size={compact ? 16 : 21} color={ink} />
        <View style={[s.fold, { borderTopColor: ink }]} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  cover: {
    backgroundColor: colors.workspace,
    borderRadius: 18,
    overflow: "hidden",
  },
  stampBacking: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "transparent",
  },
  compact: { width: 36, height: 36, borderRadius: 10 },
  stampFace: { flex: 1, borderRadius: 12, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  fold: { display: "none" },
});
