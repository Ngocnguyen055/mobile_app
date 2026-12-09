import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { createWriteStream } from "node:fs";
import { access, mkdir, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import "dotenv/config";

const root = fileURLToPath(new URL("../.daymate-local/ai/", import.meta.url));
const runtimeVersion = "b13075";
const modelName = "qwen2.5-0.5b-instruct-q4_k_m.gguf";
const exists = (path) => access(path).then(() => true, () => false);

async function download(name, url, expectedHash) {
  const target = join(root, name);
  if (await exists(target)) return target;
  const temporary = target + ".part";
  console.log(`Downloading ${name}…`);
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(480_000) });
    if (!response.ok || !response.body) throw new Error(`${name} download returned HTTP ${response.status}`);
    const hash = createHash("sha256");
    const checksum = new Transform({
      transform(chunk, _encoding, done) { hash.update(chunk); done(null, chunk); },
    });
    await pipeline(response.body, checksum, createWriteStream(temporary));
    if (hash.digest("hex") !== expectedHash) throw new Error(`${name} checksum mismatch`);
    await rename(temporary, target);
    return target;
  } finally {
    await rm(temporary, { force: true });
  }
}

async function runtime() {
  if (process.env.DAYMATE_LLAMA_BINARY) return process.env.DAYMATE_LLAMA_BINARY;
  if (process.platform !== "win32" || process.arch !== "x64") return "llama-server";
  const location = join(root, `llama-${runtimeVersion}`);
  const binary = join(location, "llama-server.exe");
  if (await exists(binary)) return binary;
  const archive = await download("llama-win.zip",
    `https://github.com/ggml-org/llama.cpp/releases/download/${runtimeVersion}/llama-${runtimeVersion}-bin-win-cpu-x64.zip`,
    "f4f91398056d28d5259419f683599221972bb3ca5dc062109cccb3e6b003d93b");
  const extract = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
    "$ErrorActionPreference = 'Stop'; Expand-Archive -LiteralPath $env:DAYMATE_AI_ARCHIVE -DestinationPath $env:DAYMATE_AI_LOCATION -Force"], {
    env: { ...process.env, DAYMATE_AI_ARCHIVE: archive, DAYMATE_AI_LOCATION: location }, stdio: "inherit", windowsHide: true,
  });
  if (extract.status !== 0) throw extract.error ?? new Error("Could not unpack llama.cpp.");
  return binary;
}

try {
  await mkdir(root, { recursive: true });
  const [binary, model] = await Promise.all([
    runtime(),
    process.env.DAYMATE_LLAMA_MODEL || download(modelName,
      `https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/${modelName}`,
      "74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db"),
  ]);
  console.log("Starting DayMate AI on 127.0.0.1:8086");
  const child = spawn(binary, ["--model", model, "--host", "127.0.0.1", "--port", "8086", "--alias", "daymate-local",
    "--ctx-size", "4096", "--parallel", "1", "--threads", "4", "--no-webui", "--log-disable"],
  { stdio: "inherit", windowsHide: true });
  child.once("error", (error) => { console.error(`[ai] ${error.message}`); process.exitCode = 1; });
  child.once("exit", (code) => { process.exitCode = code ?? 0; });
} catch (error) {
  console.error(`[ai] ${error.message}`);
  process.exitCode = 1;
}
