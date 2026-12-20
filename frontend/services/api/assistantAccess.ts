import type { AssistantLevel } from "../../../shared/assistantAccess.ts";
import { api, json } from "./client.ts";

const path = "/me/assistant-access";
type Settings = { level: AssistantLevel; direct?: boolean };
export const getAssistantSettings = () => api<Settings>(path);
export const getAssistantLevel = async () => (await getAssistantSettings()).level;
export const setAssistantLevel = (level: AssistantLevel, direct = false) =>
  api<Settings>(path, json("PUT", { level, direct }));
