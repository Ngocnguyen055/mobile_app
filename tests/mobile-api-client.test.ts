import { fetch as expoFetch } from "expo/fetch";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { API_URL, ApiError, api, json, setToken } from "../src/mobile/services/api/client.ts";

vi.mock("expo/fetch", () => ({ fetch: vi.fn() }));
vi.mock("expo-secure-store", () => ({ setItemAsync: vi.fn(), deleteItemAsync: vi.fn() }));

const transport = vi.mocked(expoFetch);

describe("mobile API requests", () => {
  beforeEach(async () => {
    transport.mockReset();
    await setToken("");
  });

  it("rejects a failed connection through the API promise and can send the next request", async () => {
    await setToken("test-token");
    const networkFailure = new Error("socket closed");
    transport.mockRejectedValueOnce(networkFailure);
    transport.mockResolvedValueOnce(Response.json({ saved: true }) as Awaited<ReturnType<typeof expoFetch>>);

    await expect(api("/events", json("POST", { title: "Demo" }))).rejects.toMatchObject({
      name: "TypeError",
      message: "Network request failed",
      cause: networkFailure,
    });
    expect(transport).toHaveBeenCalledTimes(1);
    await expect(api("/events", json("POST", { title: "Demo" }))).resolves.toEqual({ saved: true });
    expect(transport.mock.lastCall?.[0]).toBe(`${API_URL}/events`);
    const request = transport.mock.lastCall?.[1];
    expect(request?.body).toBe('{"title":"Demo"}');
    expect(new Headers(request?.headers).get("Authorization")).toBe("Bearer test-token");
  });

  it("treats native status zero as a network failure", async () => {
    transport.mockResolvedValueOnce(Response.error() as Awaited<ReturnType<typeof expoFetch>>);
    await expect(api("/chat/messages/group", json("POST", {}))).rejects.toMatchObject({
      name: "TypeError", message: "Network request failed",
    });
  });

  it("sends valid JSON for actions without arguments and leaves bodyless requests untyped", async () => {
    transport.mockImplementation(async () => Response.json({}) as Awaited<ReturnType<typeof expoFetch>>);
    await api("/projects/1/schedule-baseline", json("POST"));
    const post = transport.mock.lastCall?.[1];
    expect(post?.body).toBe("{}");
    expect(new Headers(post?.headers).get("Content-Type")).toBe("application/json");
    await api("/projects/1/tasks/2", json("DELETE"));
    const remove = transport.mock.lastCall?.[1];
    expect(remove?.body).toBeUndefined();
    expect(new Headers(remove?.headers).has("Content-Type")).toBe(false);
  });

  it("keeps the server status and code for scheduling conflicts", async () => {
    const response = Response.json({ error: "Schedule changed", code: "schedule_conflict" }, { status: 409 });
    transport.mockResolvedValueOnce(response as Awaited<ReturnType<typeof expoFetch>>);

    const request = api("/tasks/1", json("PATCH", {}));
    await expect(request).rejects.toBeInstanceOf(ApiError);
    await expect(request).rejects.toMatchObject({ message: "Schedule changed", status: 409, code: "schedule_conflict" });
  });

  it("reports a cancelled request as an AbortError", async () => {
    const controller = new AbortController();
    transport.mockImplementationOnce(async () => {
      controller.abort();
      throw new Error("native fetch cancelled");
    });

    await expect(api("/users/search", { signal: controller.signal })).rejects.toHaveProperty("name", "AbortError");
  });
});
