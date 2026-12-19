import { randomUUID } from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import type { User } from "../../types/api.ts";
import type { AuthMode } from "../../types/index.ts";
import { api, json } from "./client.ts";

const deviceKey = "daymate.installation-id";
let deviceRequest: Promise<string> | undefined;

function installationId() {
  return deviceRequest ??= (async () => {
    const stored = await SecureStore.getItemAsync(deviceKey);
    if (stored) return stored;
    const id = randomUUID();
    await SecureStore.setItemAsync(deviceKey, id);
    return id;
  })().catch((error) => {
    deviceRequest = undefined;
    throw error;
  });
}

export const getCurrentUser = () => api<User>("/me");
export const logoutSession = () => api<void>("/auth/logout", json("POST"));
export const authenticate = async (
  mode: AuthMode,
  input: {
    name?: string;
    email: string;
    password: string
  },
) => api<{
  token: string;
  user: User
}>(`/auth/${mode}`, json("POST", { ...input, deviceId: await installationId() }));
