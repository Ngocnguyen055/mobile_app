import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { once } from "node:events";
import mongoose from "mongoose";

const local = resolve(".daymate-local");
const dbPath = join(local, "demo-mongo");
const host = "127.0.0.1";
const mongoHost = host + ":47118";
const replicaSet = "daymatedemo";
const adb = process.env.ANDROID_HOME
  ? join(process.env.ANDROID_HOME, "platform-tools", process.platform === "win32" ? "adb.exe" : "adb")
  : "adb";
const session = process.argv[2] ?? "practice";
if (!/^[a-z0-9_]{1,24}$/.test(session)) throw new Error("Use a short session name, e.g. npm run demo:usb -- defense");
mkdirSync(dbPath, { recursive: true });
const keyPath = join(local, "demo-" + session + ".key");
if (!existsSync(keyPath)) writeFileSync(keyPath, randomBytes(48).toString("hex"), { flag: "wx", mode: 0o600 });
process.env.JWT_SECRET = readFileSync(keyPath, "utf8");
process.env.MONGO_URL = `mongodb://${mongoHost}/daymate_demo_${session}?replicaSet=${replicaSet}&directConnection=true`;
process.env.API_PORT = "4000";

async function startDatabase() {
  const client = new mongoose.mongo.MongoClient(`mongodb://${mongoHost}/admin?directConnection=true`, {
    serverSelectionTimeoutMS: 1500,
  });
  try {
    try {
      await client.connect();
    } catch (error) {
      if (!error.message.includes("ECONNREFUSED")) throw error;
      const installed = "C:/Program Files/MongoDB/Server/8.2/bin/mongod.exe";
      const binary = process.env.MONGOD_PATH || (existsSync(installed) ? installed : "mongod");
      const db = spawn(binary, ["--bind_ip", host, "--port", "47118", "--replSet", replicaSet,
        "--dbpath", dbPath, "--logpath", join(local, "demo-mongo.log"), "--logappend",
        "--wiredTigerCacheSizeGB", "0.25"], { windowsHide: true, stdio: "ignore" });
      await once(db, "spawn");
      for (let i = 0; i < 15; i++) {
        if (db.exitCode !== null) throw new Error("MongoDB stopped. Check .daymate-local/demo-mongo.log");
        await delay(500);
        try { await client.connect(); break; } catch (err) { if (i === 14) throw err; }
      }
    }
    const admin = client.db().admin();
    const { parsed } = await admin.command({ getCmdLineOpts: 1 });
    if (parsed.replication?.replSet !== replicaSet || resolve(parsed.storage.dbPath) !== dbPath)
      throw new Error("Port 47118 does not belong to this demo.");
    const hello = await admin.command({ hello: 1 });
    if (!hello.setName && hello.isreplicaset) {
      await admin.command({ replSetInitiate: { _id: replicaSet, members: [{ _id: 0, host: mongoHost }] } });
    }
  } finally {
    await client.close();
  }
}

let previous;
function forwardUsb() {
  const run = (...args) => execFileSync(adb, args, { encoding: "utf8", timeout: 5000, windowsHide: true });
  try {
    const devices = [...run("devices").matchAll(/^(\S+)\s+device\s*$/gm)].map((m) => m[1]);
    for (const id of devices) {
      const rules = run("-s", id, "reverse", "--list");
      if (!/\btcp:4000 tcp:4000\b/.test(rules)) run("-s", id, "reverse", "--no-rebind", "tcp:4000", "tcp:4000");
    }
    const status = devices.join(", ") || "Waiting for an unlocked USB device with debugging enabled";
    if (previous !== status) console.log("[USB]", status);
    previous = status;
  } catch (error) {
    if (previous !== error.message) console.warn("[USB]", error.message);
    previous = error.message;
  }
}

await startDatabase();
const { createApi } = await import("../backend/app.ts");
const { startDeadlineNotifications } = await import("../backend/notifications.ts");
await mongoose.connect(process.env.MONGO_URL);
const server = createApi().listen(4000, host);
await once(server, "listening");
const sessions = mongoose.connection.collection("demo_setup");
if (!await sessions.findOne({ complete: true })) {
  const seed = spawn(process.execPath, ["--import", "tsx", "scripts/seed-demo-workspace.ts", "--usb"],
    { stdio: "inherit", windowsHide: true });
  const [code] = await once(seed, "exit");
  if (code !== 0) throw new Error("Demo setup failed.");
  await sessions.insertOne({ complete: true, createdAt: new Date() });
}
console.log(`DayMate Demo (${session}) ready at http://${host}:4000/health. Keep this window open.`);
const stopNotifications = startDeadlineNotifications();
forwardUsb();
const timer = setInterval(forwardUsb, 5000);
async function stop() {
  clearInterval(timer);
  stopNotifications();
  server.close();
  await mongoose.disconnect();
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
