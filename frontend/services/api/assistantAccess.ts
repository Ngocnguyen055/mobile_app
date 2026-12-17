import type { AssistantLevel } from "../../../shared/assistantAccess.ts";
import { api, json } from "./client.ts";

const path = "/me/assistant-access";
export const getAssistantLevel = async () => (await api<{ level: AssistantLevel }>(path)).level;
export const setAssistantLevel = async (level: AssistantLevel) =>
  (await api<{ level: AssistantLevel }>(path, json("PUT", { level }))).level;
