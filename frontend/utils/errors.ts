/**
 * Text to show for a caught error. Uses the Error's own message; for anything
 * else that was thrown, uses `fallback` when given, otherwise the value as text.
 */
export function errorMessage(error: unknown, fallback?: string) {
  if (error instanceof Error) return error.message;
  return fallback ?? String(error);
}
