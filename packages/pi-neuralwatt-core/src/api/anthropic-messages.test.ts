import type {
  AssistantMessage,
  Model,
  SimpleStreamOptions,
} from "@earendil-works/pi-ai";
import { createAssistantMessageEventStream } from "@earendil-works/pi-ai";
import { anthropicMessagesApi } from "@earendil-works/pi-ai/api/anthropic-messages.lazy";
import { normalizeContext } from "@earendil-works/pi-ai/utils/transcript";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  NEURALWATT_BASE_URL,
  NEURALWATT_PROVIDER_ID,
  NEURALWATT_REQUEST_HEADERS,
} from "../constants";
import {
  buildNeuralwattProviderModels,
  type NeuralwattChatModel,
  type NeuralwattModel,
} from "../models/catalog";
import type { AnyStreamSimple } from "../stream-simple";
import { createAnthropicMessagesApi } from "./anthropic-messages";

const canonicalModel: NeuralwattModel = {
  id: "nw/static",
  name: "nw/static",
  reasoning: false,
  input: ["text"],
  cost: { input: 1, output: 2, cacheRead: 0, cacheWrite: 0 },
  contextWindow: 128_000,
  maxTokens: 16_384,
};

const reasoningModel: NeuralwattModel = {
  ...canonicalModel,
  id: "nw/reasoning",
  reasoning: true,
  thinkingLevelMap: {
    off: "none",
    minimal: null,
    low: null,
    medium: null,
    high: "high",
    xhigh: null,
    max: "max",
  },
  reasoningContract: {
    supported_efforts: ["max", "high", "none"],
    mandatory: false,
    effort_aliases: { minimal: "none", xhigh: "max", low: "high" },
  },
};

describe("stamping", () => {
  const stamped = createAnthropicMessagesApi().stampModels([
    canonicalModel,
    reasoningModel,
  ]);

  it("stamps api, origin-root baseUrl, and adaptive compat", () => {
    for (const model of stamped) {
      expect(model.api).toBe("anthropic-messages");
      expect(model.provider).toBe(NEURALWATT_PROVIDER_ID);
      expect(model.baseUrl).toBe(NEURALWATT_BASE_URL.replace(/\/v1$/, ""));
      expect(model.headers).toEqual(NEURALWATT_REQUEST_HEADERS);
      const compat = model.compat as Record<string, unknown>;
      expect(compat.forceAdaptiveThinking).toBe(true);
      expect(compat.supportsStrictTools).toBe(false);
      expect(compat.supportsCacheControlOnTools).toBe(false);
      expect("reasoningContract" in model).toBe(false);
    }
  });

  it("resolves the thinking level map through reasoning aliases", () => {
    expect(stamped[1].thinkingLevelMap).toEqual({
      off: "none",
      minimal: "none",
      low: "high",
      medium: null,
      high: "high",
      xhigh: "max",
      max: "max",
    });
  });

  it("keeps the identity map for models without a retained contract", () => {
    const legacy = { ...reasoningModel };
    delete legacy.reasoningContract;
    const [model] = createAnthropicMessagesApi().stampModels([legacy]);
    expect(model.thinkingLevelMap).toEqual(legacy.thinkingLevelMap);
  });

  it("leaves non-reasoning models without a map", () => {
    expect(stamped[0].thinkingLevelMap).toBeUndefined();
  });
});

function captureStreamSimpleCall(options?: SimpleStreamOptions) {
  const fake = vi.fn<AnyStreamSimple>(() =>
    createAssistantMessageEventStream(),
  );
  createAnthropicMessagesApi({ streamSimple: fake }).streamSimple(
    { id: "nw/static" } as Model<string>,
    normalizeContext({ messages: [] }),
    options,
  );
  const captured = fake.mock.calls[0]?.[2]?.onPayload;
  if (!captured) throw new Error("expected a chained onPayload");
  return (body: unknown) =>
    Promise.resolve(captured(body, fake.mock.calls[0]?.[0]));
}

function captureStreamSimpleOptions(
  options?: SimpleStreamOptions,
  modelId = "nw/static",
) {
  const fake = vi.fn<AnyStreamSimple>(() =>
    createAssistantMessageEventStream(),
  );
  createAnthropicMessagesApi({ streamSimple: fake }).streamSimple(
    { id: modelId } as Model<string>,
    normalizeContext({ messages: [] }),
    options,
  );
  return fake.mock.calls[0]?.[2];
}

interface TestBody {
  thinking?: { type: string; display?: string };
  output_config?: { effort: string };
  chat_template_kwargs?: Record<string, unknown>;
  [key: string]: unknown;
}

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

function makeSseResponse(events: string[]): Response {
  const body = events.map((event) => `data: ${event}\n\n`).join("");
  return new Response(body, {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

describe("named flex tiers", () => {
  it("extends only the flex-50 timeout beyond its wait ceiling", () => {
    expect(
      captureStreamSimpleOptions(undefined, "glm-5.3-flex-50")?.timeoutMs,
    ).toBe(3_660_000);
    expect(
      captureStreamSimpleOptions(undefined, "glm-5.3-flex-10")?.timeoutMs,
    ).toBeUndefined();
    expect(captureStreamSimpleOptions()?.timeoutMs).toBeUndefined();
  });
});

describe("reasoning injector", () => {
  it("passes positive efforts and adaptive thinking through", async () => {
    const call = captureStreamSimpleCall();
    const response = await call({
      thinking: { type: "adaptive", display: "summarized" },
      output_config: { effort: "high" },
    });
    const result = response as TestBody;
    expect(result.thinking).toEqual({
      type: "adaptive",
      display: "summarized",
    });
    expect(result.output_config).toEqual({ effort: "high" });
    expect(result.chat_template_kwargs).toBeUndefined();
  });

  it("converts thinking.disabled into enable_thinking=false", async () => {
    // Verified live: thinking:{type:"disabled"} is accepted but ignored, only
    // the chat-template kwarg performs a genuine disable.
    const response = await captureStreamSimpleCall()({
      thinking: { type: "disabled" },
    });
    const result = response as TestBody;
    expect(result.thinking).toBeUndefined();
    expect(result.output_config).toBeUndefined();
    expect(result.chat_template_kwargs).toEqual({ enable_thinking: false });
  });

  it("converts effort 'none' (minimal->none alias) into reasoning off", async () => {
    const response = await captureStreamSimpleCall()({
      thinking: { type: "adaptive", display: "summarized" },
      output_config: { effort: "none" },
    });
    const result = response as TestBody;
    expect(result.thinking).toBeUndefined();
    expect(result.output_config).toBeUndefined();
    expect(result.chat_template_kwargs).toEqual({ enable_thinking: false });
  });

  it("converts effort 'minimal' into reasoning off (outside vLLM's enum)", async () => {
    const response = await captureStreamSimpleCall()({
      output_config: { effort: "minimal" },
    });
    const result = response as TestBody;
    expect(result.output_config).toBeUndefined();
    expect(result.chat_template_kwargs).toEqual({ enable_thinking: false });
  });

  it("merges with pre-existing chat_template_kwargs", async () => {
    const response = await captureStreamSimpleCall()({
      thinking: { type: "disabled" },
      chat_template_kwargs: { repetition_penalty: 1.05 },
    });
    const result = response as TestBody;
    expect(result.chat_template_kwargs).toEqual({
      repetition_penalty: 1.05,
      enable_thinking: false,
    });
  });

  it("chains a caller onPayload and maps its replacement", async () => {
    const upstream = vi.fn(async () => ({ thinking: { type: "disabled" } }));
    const call = captureStreamSimpleCall({ onPayload: upstream } as never);
    const response = await call({ model: "x" });
    const result = response as TestBody;
    expect(upstream).toHaveBeenCalledOnce();
    expect(result.chat_template_kwargs).toEqual({ enable_thinking: false });
  });

  it("preserves prior thinking when switching from a standard model to its flex alias", async () => {
    const catalog = buildNeuralwattProviderModels();
    const standard = catalog.find((model) => model.id === "glm-5.3");
    const flex = catalog.find((model) => model.id === "glm-5.3-flex-10");
    if (!standard || !flex)
      throw new Error("GLM models missing from the fallback catalog");
    const [standardModel, flexModel] = createAnthropicMessagesApi().stampModels(
      [standard as NeuralwattChatModel, flex as NeuralwattChatModel],
    );

    const turn1: AssistantMessage = {
      role: "assistant",
      api: standardModel.api,
      provider: standardModel.provider,
      model: standardModel.id,
      stopReason: "stop",
      usage: {
        input: 1,
        output: 1,
        cacheRead: 0,
        cacheWrite: 0,
        totalTokens: 2,
        cost: {
          input: 0,
          output: 0,
          cacheRead: 0,
          cacheWrite: 0,
          total: 0,
        },
      },
      content: [
        {
          type: "thinking",
          thinking: "Reasoning shared by the standard and flex models.",
          thinkingSignature: "signature",
        },
        { type: "text", text: "ok" },
      ],
      timestamp: 1,
    };

    const context = normalizeContext({
      messages: [
        { role: "user", content: "Think briefly.", timestamp: 0 },
        turn1,
        { role: "user", content: "Reply with done.", timestamp: 2 },
      ],
    });

    let capturedBody: Record<string, unknown> | undefined;
    globalThis.fetch = vi.fn(
      async (_input: RequestInfo | URL, init?: RequestInit) => {
        capturedBody = JSON.parse(String(init?.body));
        return makeSseResponse([
          JSON.stringify({
            type: "message_start",
            message: {
              id: "msg_x",
              type: "message",
              role: "assistant",
              model: flexModel.id,
              content: [],
              stop_reason: null,
              stop_sequence: null,
              usage: { input_tokens: 1, output_tokens: 0 },
            },
          }),
          JSON.stringify({
            type: "content_block_start",
            index: 0,
            content_block: { type: "text", text: "" },
          }),
          JSON.stringify({
            type: "content_block_delta",
            index: 0,
            delta: { type: "text_delta", text: "done" },
          }),
          JSON.stringify({ type: "content_block_stop", index: 0 }),
          JSON.stringify({
            type: "message_delta",
            delta: { stop_reason: "end_turn", stop_sequence: null },
            usage: { output_tokens: 1 },
          }),
          JSON.stringify({ type: "message_stop" }),
        ]);
      },
    ) as never;

    const stream = createAnthropicMessagesApi({
      upstream: anthropicMessagesApi(),
    }).streamSimple(flexModel, context, {
      apiKey: "test-key",
      reasoning: "low",
    });
    await stream.result();

    expect(capturedBody?.model).toBe("glm-5.3-flex-10");
    expect(capturedBody?.service_tier).toBeUndefined();
    const messages = capturedBody?.messages as Array<Record<string, unknown>>;
    expect(messages[1]).toEqual({
      role: "assistant",
      content: [
        {
          type: "thinking",
          thinking: "Reasoning shared by the standard and flex models.",
          signature: "signature",
        },
        { type: "text", text: "ok" },
      ],
    });
  });
});
