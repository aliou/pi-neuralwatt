import { describe, expect, it } from "vitest";
import { isLoopStopRepetitionEvent } from "./loop-stop";

describe("isLoopStopRepetitionEvent", () => {
  it("detects the marker on a chat completions final chunk", () => {
    const chunk = {
      id: "chatcmpl-1",
      choices: [{ finish_reason: "length", delta: { content: null } }],
      loop_stop_guard: "repetition",
    };

    expect(isLoopStopRepetitionEvent(chunk)).toBe(true);
  });

  it("detects the marker on an anthropic message_delta event", () => {
    const event = {
      type: "message_delta",
      delta: { stop_reason: "max_tokens" },
      loop_stop_guard: "repetition",
    };

    expect(isLoopStopRepetitionEvent(event)).toBe(true);
  });

  it("does not trigger on a normal length-limited response", () => {
    const chunk = {
      id: "chatcmpl-1",
      choices: [{ finish_reason: "length", delta: { content: null } }],
    };

    expect(isLoopStopRepetitionEvent(chunk)).toBe(false);
  });

  it("does not trigger on a normal stop response", () => {
    const chunk = {
      id: "chatcmpl-1",
      choices: [{ finish_reason: "stop", delta: {} }],
      loop_stop_guard: "off",
    };

    expect(isLoopStopRepetitionEvent(chunk)).toBe(false);
  });

  it("does not trigger on non-object data", () => {
    expect(isLoopStopRepetitionEvent(undefined)).toBe(false);
    expect(isLoopStopRepetitionEvent(null)).toBe(false);
    expect(isLoopStopRepetitionEvent("repetition")).toBe(false);
    expect(isLoopStopRepetitionEvent(["repetition"])).toBe(false);
  });
});
