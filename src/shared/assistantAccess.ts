export const assistantLevels = ["guide", "read", "confirm"] as const;
export type AssistantLevel = typeof assistantLevels[number];
