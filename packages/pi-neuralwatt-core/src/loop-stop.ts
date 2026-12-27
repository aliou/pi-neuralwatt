const LOOP_STOP_GUARD_KEY = "loop_stop_guard";

export function isLoopStopRepetitionEvent(data: unknown): boolean {
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  return (
    (data as Record<string, unknown>)[LOOP_STOP_GUARD_KEY] === "repetition"
  );
}
