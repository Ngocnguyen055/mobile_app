import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { networkInterfaces } from "node:os";
import "dotenv/config";
import { access, mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const version = "1.13.11";
const digest = "5d071ea43339f0140d24a66f0b2ff8a7bf6c4d0dceb19b30abca835670213667";

async function installWindowsBinary() {
  const cache = fileURLToPath(new URL("../.daymate-local", import.meta.url));
  const binary = join(cache, `livekit-${version}.exe`);
  if (await access(binary).then(() => true, () => false)) return binary;

  await mkdir(cache, { recursive: true });
  const staging = await mkdtemp(join(cache, "install-"));
  try {
    const asset = `livekit_${version}_windows_amd64.zip`;
    console.log(`Downloading LiveKit ${version} from its official release…`);
    const response = await fetch(`https://github.com/livekit/livekit/releases/download/v${version}/${asset}`, { signal: AbortSignal.timeout(60_000) });
    if (!response.ok) throw new Error(`LiveKit download returned HTTP ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (createHash("sha256").update(bytes).digest("hex") !== digest)
      throw new Error("LiveKit download failed the SHA256 check.");
    const archive = join(staging, asset);
    await writeFile(archive, bytes);
    const extracted = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
      "$ErrorActionPreference = 'Stop'; Expand-Archive -LiteralPath $env:DAYMATE_CALL_ARCHIVE -DestinationPath $env:DAYMATE_CALL_STAGE"], {
      env: { ...process.env, DAYMATE_CALL_ARCHIVE: archive, DAYMATE_CALL_STAGE: staging }, stdio: "inherit",
    });
    if (extracted.status !== 0) throw extracted.error ?? new Error("Could not unpack LiveKit.");
    await rename(join(staging, "livekit-server.exe"), binary);
    return binary;
  } finally {
    if (dirname(staging) === cache) await rm(staging, { recursive: true, force: true });
  }
}

export async function startLocalCalls() {
  const binary = process.env.DAYMATE_LIVEKIT_BINARY || (process.platform === "win32" && process.arch === "x64"
    ? await installWindowsBinary() : "livekit-server");
  const url = new URL(process.env.LIVEKIT_URL || "ws://10.0.2.2:7880");
  const host = url.hostname;
  const emulator = host === "10.0.2.2";
  const loopback = emulator || host === "localhost" || host === "127.0.0.1";
  const localAddresses = Object.values(networkInterfaces()).flat().filter(Boolean);
  const privateHost = /^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(host) &&
    localAddresses.some((address) => address.address === host);
  if (url.protocol !== "ws:" || url.port !== "7880" || (!loopback && !privateHost))
    throw new Error("For local calls, set LIVEKIT_URL to ws://10.0.2.2:7880 or to this computer's current private IPv4 address on port 7880.");
  const key = process.env.LIVEKIT_API_KEY;
  const secret = process.env.LIVEKIT_API_SECRET;
  if (!loopback && (!key || key === "devkey" || !secret || secret.length < 32))
    throw new Error("LAN mode requires a custom LIVEKIT_API_KEY and a LIVEKIT_API_SECRET of at least 32 characters.");
  if (key && (!/^[a-z0-9_-]+$/i.test(key) || !secret || /[\s,:]/.test(secret)))
    throw new Error("Use a simple alphanumeric LiveKit key and secret without whitespace, commas or colons.");
  const args = ["--bind", loopback ? "127.0.0.1" : host, "--udp-port", "7882"];
  // With adb reverse, signaling uses loopback while ICE needs reachable network interfaces.
  if (emulator || privateHost) args.push("--node-ip", host);
  if (loopback) args.push("--dev");
  const child = spawn(binary, args, {
    env: { ...process.env, ...(key && secret && { LIVEKIT_KEYS: `${key}: ${secret}` }) },
    stdio: "inherit",
  });
  return child;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const child = await startLocalCalls();
    child.once("error", (error) => { console.error(`[calls] ${error.message}`); process.exitCode = 1; });
    child.once("exit", (code) => { process.exitCode = code ?? 0; });
  } catch (error) {
    console.error(`[calls] ${error.message}`);
    process.exitCode = 1;
  }
}
