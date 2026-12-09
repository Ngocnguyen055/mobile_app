import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";

config({ path: fileURLToPath(new URL("../.env", import.meta.url)) });

const [target] = process.argv.slice(2);
const optional = target === "--optional";
const configuredCallback = process.env.GOOGLE_CALENDAR_REDIRECT_URI;
const callback = URL.canParse(configuredCallback) ? new URL(configuredCallback) : null;
const isLoopback = callback && ["localhost", "127.0.0.1", "[::1]"].includes(callback.hostname);

if (isLoopback) {
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  const adb = sdk ? join(sdk, "platform-tools", process.platform === "win32" ? "adb.exe" : "adb") : "adb";
  const selector = target && !optional ? ["-s", target] : ["-e"];
  const devicePort = callback.port || (callback.protocol === "https:" ? "443" : "80");
  const apiPort = process.env.API_PORT || "4000";
  const result = spawnSync(adb, [...selector, "reverse", `tcp:${devicePort}`, `tcp:${apiPort}`], { encoding: "utf8", timeout: 8_000 });

  if (result.status === 0) {
    console.log(`Google Calendar: Android localhost:${devicePort} → API local :${apiPort}.`);
  } else if (optional) {
    console.warn("Google Calendar local: khi máy ảo đã mở, chạy npm run android:calendar để nối cổng callback.");
  } else {
    console.error(result.error?.message || result.stderr?.trim() || "ADB chưa nối được cổng callback.");
    process.exitCode = 1;
  }
} else if (!optional) {
  console.log("Chỉ cần chuyển tiếp cổng khi GOOGLE_CALENDAR_REDIRECT_URI dùng localhost.");
}
