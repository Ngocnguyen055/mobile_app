import { AsyncLocalStorage } from "node:async_hooks";
import type { RequestHandler } from "express";

export function chatProvider() {
  if (process.env.DAYMATE_AI_PROVIDER === "deepseek") return {
    name: "deepseek", url: "https://api.deepseek.com/chat/completions",
    key: process.env.DEEPSEEK_API_KEY?.trim(), model: process.env.DAYMATE_DEEPSEEK_MODEL?.trim() || "deepseek-flash",
  } as const;
  if (process.env.DAYMATE_AI_PROVIDER === "groq") return {
    name: "groq", url: "https://api.groq.com/openai/v1/chat/completions",
    key: process.env.GROQ_API_KEY?.trim(), model: process.env.DAYMATE_GROQ_MODEL?.trim() || "openai/gpt-oss-120b",
  } as const;
  return null;
}

// Bound outbound calls, including retries, across every part of a single question.
const turn = new AsyncLocalStorage<{ signal: AbortSignal; remaining: number; user: string }>();
const windows = new Map<string, { until: number; calls: number }>();
export const assistantBudget: RequestHandler = (req, res, next) => {
  const closed = new AbortController();
  res.once("close", () => closed.abort());
  const signal = AbortSignal.any([closed.signal, AbortSignal.timeout(30_000)]);
  turn.run({ signal, remaining: 5, user: req.userId! }, next);
};

export function assistantFetch(url: string, init: RequestInit) {
  const budget = turn.getStore();
  if (!budget) return fetch(url, init);
  const now = Date.now();
  if (windows.size > 500) for (const [id, w] of windows) if (w.until <= now) windows.delete(id);
  let window = windows.get(budget.user);
  if (!window || window.until <= now) {
    window = { until: now + 60_000, calls: 0 };
    windows.set(budget.user, window);
  }
  const limit = Number(process.env.DAYMATE_AI_CALLS_PER_MINUTE ?? 20);
  if (budget.remaining <= 0 || window.calls >= (Number.isSafeInteger(limit) && limit >= 0 ? limit : 20))
    throw new Error("Assistant call limit reached");
  budget.signal.throwIfAborted();
  budget.remaining--;
  window.calls++;
  return fetch(url, { ...init, signal: init.signal ? AbortSignal.any([init.signal, budget.signal]) : budget.signal });
}

export function completionOptions(deepSeek: boolean, tokens: number) {
  return deepSeek ? { max_tokens: tokens, thinking: { type: "disabled" } } : { max_completion_tokens: tokens };
}
