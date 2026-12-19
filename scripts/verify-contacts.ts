import "dotenv/config";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import mongoose from "mongoose";
import { createApi } from "../backend/index.ts";
import { Project } from "../backend/models.ts";

const mongoUrl = process.env.MONGO_URL;
if (!mongoUrl) throw new Error("Thiếu MONGO_URL trong .env");
const email = process.env.CONTACTS_TEST_EMAIL || "binh@example.test";
const password = process.env.CONTACTS_TEST_PASSWORD || "StudentDemo123!";

await mongoose.connect(mongoUrl, { serverSelectionTimeoutMS: 10_000 });
const server = createApi().listen(0, "127.0.0.1");
let url = "";
let sessionToken = "";
try {
  await new Promise<void>((resolve) => server.once("listening", resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const unauthenticated = await fetch(`${url}/contacts`);
  assert.equal(unauthenticated.status, 401);
  const loginResponse = await fetch(`${url}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert(
    loginResponse.ok,
    loginResponse.status === 409 ? "Hãy đăng xuất tài khoản kiểm thử trên thiết bị hiện tại." :
      "Đăng nhập kiểm thử thất bại; seed hoặc đặt CONTACTS_TEST_EMAIL/CONTACTS_TEST_PASSWORD",
  );
  const login = (await loginResponse.json()) as {
    token: string;
    user: { id: string };
  };
  sessionToken = login.token;
  const response = await fetch(`${url}/contacts`, {
    headers: { Authorization: `Bearer ${login.token}` },
  });
  assert.equal(response.status, 200);
  const contacts = (await response.json()) as {
    id: string;
    name: string;
    email: string;
  }[];
  const projects = await Project.find({ members: login.user.id })
    .populate("members", "name email")
    .lean();
  const expectedIds = new Set<string>();
  for (const project of projects) {
    for (const member of project.members as unknown as { _id: unknown }[]) {
      if (member && String(member._id) !== login.user.id)
        expectedIds.add(String(member._id));
    }
  }
  assert.deepEqual(
    contacts.map((contact) => contact.id).sort(),
    [...expectedIds].sort(),
  );
  for (const contact of contacts) {
    assert.deepEqual(Object.keys(contact).sort(), ["email", "id", "name"]);
    assert.equal(typeof contact.name, "string");
    assert.equal(typeof contact.email, "string");
  }
  console.log(
    `Contacts API integration passed: JWT, shared-project directory, no self/duplicates/private fields (${contacts.length} contacts).`,
  );
} finally {
  if (sessionToken) await fetch(`${url}/auth/logout`, {
    method: "POST", headers: { Authorization: `Bearer ${sessionToken}` }, signal: AbortSignal.timeout(10_000),
  }).catch(() => undefined);
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  await mongoose.disconnect();
}
