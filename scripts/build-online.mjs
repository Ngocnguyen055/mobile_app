import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { classroomOrigin } from "../shared/onlineApi.ts";

if (process.platform !== "win32") throw new Error("This build script uses the Windows Android SDK.");
const input = process.argv[2];
const origin = input ? classroomOrigin(input) : null;
if (input && !origin) throw new Error("Expected the HTTPS URL of the DayMate Render service.");
if (origin) {
  const response = await fetch(origin + "/health", { redirect: "error", signal: AbortSignal.timeout(90000) });
  const health = await response.json();
  if (!response.ok || health.service !== "api" || !health.mongo) throw new Error("DayMate API is not ready.");
}

const out = resolve(".daymate-local/online");
const keys = resolve(".daymate-local/signing");
const tmp = resolve(".daymate-local/demo-temp");
for (const dir of [out, keys, tmp]) mkdirSync(dir, { recursive: true });
const env = { ...process.env, TEMP: tmp, TMP: tmp, NODE_ENV: "production", CI: "1",
  EXPO_NO_METRO_WORKSPACE_ROOT: "1", EXPO_OFFLINE: "1", EXPO_NO_DOTENV: "1",
  EXPO_PUBLIC_DAYMATE_SETUP: origin ? "0" : "1", EXPO_PUBLIC_API_URL: origin || "",
  DAYMATE_SIGNING_FILE: join(keys, "daymate.jks") };
const jdks = join(env.GRADLE_USER_HOME || join(env.USERPROFILE, ".gradle"), "jdks");
const cached = existsSync(jdks) && readdirSync(jdks).find(name =>
  name.includes("-17-") && existsSync(join(jdks, name, "bin/javac.exe")));
if (cached) env.JAVA_HOME = join(jdks, cached);
if (!env.JAVA_HOME || !env.ANDROID_HOME) throw new Error("Set JAVA_HOME to JDK 17 and ANDROID_HOME to the SDK.");
env.Path = join(env.JAVA_HOME, "bin") + ";" + (env.Path || env.PATH);
function run(command, args, cwd, capture = false) {
  const result = spawnSync(command, args, { cwd, env, windowsHide: true,
    encoding: "utf8", stdio: capture ? "pipe" : "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error("Failed to run " + command);
  return result.stdout;
}

const passwordFile = join(keys, "daymate.pass");
if (!existsSync(passwordFile) && !existsSync(env.DAYMATE_SIGNING_FILE)) {
  writeFileSync(passwordFile, randomBytes(36).toString("hex"), { mode: 0o600, flag: "wx" });
}
if (!existsSync(passwordFile)) throw new Error("Restore the signing password from your backup.");
env.DAYMATE_SIGNING_PASSWORD = readFileSync(passwordFile, "utf8").trim();
if (!existsSync(env.DAYMATE_SIGNING_FILE)) {
  run(join(env.JAVA_HOME, "bin/keytool.exe"), ["-genkeypair", "-alias", "daymate", "-keyalg", "RSA",
    "-keysize", "3072", "-validity", "10000", "-dname", "CN=DayMate Android",
    "-keystore", env.DAYMATE_SIGNING_FILE, "-storepass:env", "DAYMATE_SIGNING_PASSWORD", "-noprompt"]);
}
run(process.execPath, ["../node_modules/expo/bin/cli", "prebuild", "--platform", "android", "--no-install"], "frontend");
const android = "frontend/android";
run("cmd.exe", ["/d", "/c", "gradlew.bat", ":app:assembleRelease", "--no-daemon", "--max-workers=2",
  "-PdaymateOnline=true", "-PreactNativeArchitectures=arm64-v8a,x86_64", "--console=plain"], android);
const apk = resolve(android, "app/build/outputs/apk/release/app-release.apk");
const sdk = join(env.ANDROID_HOME, "build-tools", "36.0.0");
run(join(env.JAVA_HOME, "bin/java.exe"), ["-jar", join(sdk, "lib/apksigner.jar"), "verify", "--verbose", apk]);
const manifest = run(join(sdk, "aapt.exe"), ["dump", "badging", apk], undefined, true);
if (!manifest.includes("package: name='edu.student.plannerds01.online'") ||
    /android.permission.(SYSTEM_ALERT_WINDOW|WRITE_EXTERNAL_STORAGE|READ_EXTERNAL_STORAGE)/.test(manifest))
  throw new Error("Unexpected package or permissions");
const bundle = readFileSync(join(android, "app/build/generated/assets/createBundleReleaseJsAndAssets/index.android.bundle"));
if ((origin && !bundle.includes(origin)) || bundle.includes("http://127.0.0.1:4000"))
  throw new Error("Wrong API endpoint in online bundle.");
const target = join(out, origin ? "DayMate-Online.apk" : "DayMate-Setup.apk");
copyFileSync(apk, target);
console.log(target, createHash("sha256").update(readFileSync(target)).digest("hex"));
