import { networkInterfaces } from "node:os";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { startLocalCalls } from "./run-local-calls.mjs";

// Share one LAN endpoint and a per-session signing key between the API and LiveKit.
const interfaces = Object.entries(networkInterfaces()).flatMap(([name, rows]) =>
  (rows || []).filter(row => !row.internal && row.family === "IPv4" &&
    /^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(row.address))
    .map(row => ({ name, ip: row.address })));
const wifi = interfaces.filter(row => /wi-?fi|wlan|wireless/i.test(row.name));
const candidates = wifi.length ? wifi : interfaces.filter(row =>
  !/vmware|vethernet|virtualbox|vpn|docker|wsl|tailscale|bluetooth/i.test(row.name));
const ip = process.env.DAYMATE_CALL_IP || (candidates.length === 1 ? candidates[0].ip : "");
if (!ip || !interfaces.some(row => row.ip === ip))
  throw new Error("Connect to Wi-Fi or set DAYMATE_CALL_IP to this computer's private LAN IPv4 address.");

process.env.LIVEKIT_URL = `ws://${ip}:7880`;
process.env.LIVEKIT_API_KEY = randomBytes(12).toString("hex");
process.env.LIVEKIT_API_SECRET = randomBytes(32).toString("hex");
const calls = await startLocalCalls();
await once(calls, "spawn");
const closeCalls = () => {
  if (calls.exitCode === null && !calls.killed) calls.kill();
};
process.once("exit", closeCalls);
process.once("SIGINT", closeCalls);
process.once("SIGTERM", closeCalls);
let ready = false;
for (let i = 0; i < 20; i++) {
  await delay(300);
  if (calls.exitCode !== null) break;
  try {
    const response = await fetch(`http://${ip}:7880/`, { signal: AbortSignal.timeout(1000) });
    if (response.ok && (await response.text()).trim() === "OK") { ready = true; break; }
  } catch { /* LiveKit is still binding its ports. */ }
}
if (!ready) {
  closeCalls();
  throw new Error("LiveKit could not start. Check that ports 7880, 7881 and 7882 are free.");
}
calls.once("exit", () => {
  if (!calls.killed) {
    delete process.env.LIVEKIT_URL;
    console.error("LiveKit stopped. Restart demo:meeting to enable calls again.");
  }
});
console.log(`[calls] ${ip} • Use the same Wi-Fi on all devices. Restart after a network change.`);
await import("./demo-usb.mjs");
