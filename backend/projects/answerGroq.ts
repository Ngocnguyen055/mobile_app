import { z } from "zod";
import { assistantFetch, chatProvider, completionOptions } from "./assistantProvider.ts";
import type { projectAssistantTools } from "./answerTools.ts";

const toolCallSchema = z.object({
  id: z.string().min(1),
  type: z.literal("function"),
  function: z.object({ name: z.string().min(1), arguments: z.string() }),
});
const completionsSchema = z.object({
  choices: z.array(z.object({
    finish_reason: z.enum(["stop", "tool_calls"]),
    message: z.object({
      role: z.literal("assistant"),
      content: z.string().nullish(),
      tool_calls: z.array(toolCallSchema).nullish(),
    }),
  })).length(1),
});
const generationError = z.object({
  error: z.object({ code: z.string().regex(/^[a-z0-9_]{1,60}$/u).optional().catch(undefined), failed_generation: z.unknown().optional() }),
});

export type CloudToolTurn = { call: { name: string; arguments: string }; appendResult: (content: string) => void };
export type CloudAnswerTurn = CloudToolTurn | { text: string } | null;
export type AssistantToolDefinitions = ReturnType<typeof projectAssistantTools>["definitions"];

export function chatConversation(
  apiKey: string, model: string, instructions: string, prompt: string,
  definitions: AssistantToolDefinitions, signal: AbortSignal,
) {
  const provider = chatProvider();
  if (!provider) throw new Error("Chat provider unavailable");
  const deepSeek = provider.name === "deepseek";
  const messages: Record<string, unknown>[] = [
    { role: "system", content: instructions + '\nFor the final reply, output only a JSON object with keys "answer" (string), "kind" (one of project, help, conversation, clarification, task_draft, viewer_access), and "citations" (array of integers). Pass [] if there are no citations. Do not add Markdown fences.' },
    { role: "user", content: prompt },
  ];
  const tools = definitions.map(({ type, name, description, parameters }) =>
    ({ type, function: { name, description, parameters } }));

  const request = (final: boolean, temperature: number) =>
    assistantFetch(provider.url, {
      method: "POST", redirect: "error", signal,
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model, messages, temperature, ...completionOptions(deepSeek, 1600),
        ...(!deepSeek && model.startsWith("openai/gpt-oss-") && { reasoning_effort: "low", include_reasoning: false }),
        ...(final
          ? { response_format: { type: "json_object" } }
          : { tools, tool_choice: "auto", ...(!deepSeek && { parallel_tool_calls: false }) }),
      }),
    });

  return async (final: boolean): Promise<CloudAnswerTurn> => {
    let response = await request(final, 0.2);
    let failureCode: string | undefined;
    if (response.status === 400) {
      const parsed = generationError.safeParse(await response.json().catch(() => null));
      const failure = parsed.success && parsed.data.error;
      if (failure) failureCode = failure.code;
      if (failure && (failure.code === "tool_use_failed" || failure.failed_generation)) {
        response = await request(final, 0);
        if (response.status !== 400) failureCode = undefined;
      }
    }
    if (!response.ok) {
      console.warn(`[project-assistant] ${provider.name} returned HTTP ${response.status}${failureCode ? ` (${failureCode})` : ""}`);
      return null;
    }
    const parsed = completionsSchema.safeParse(await response.json());
    if (!parsed.success) return null;
    const { message, finish_reason } = parsed.data.choices[0];
    const pending = message.tool_calls ?? [];
    if (!pending.length) return finish_reason === "stop" && message.content ? { text: message.content } : null;
    if (final || pending.length !== 1 || finish_reason !== "tool_calls") return null;
    const [call] = pending;
    return {
      call: call.function,
      appendResult: (content) => {
        messages.push(
          { role: "assistant", content: message.content ?? null, tool_calls: pending },
          { role: "tool", tool_call_id: call.id, content },
        );
      },
    };
  };
}
