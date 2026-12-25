import type {
  AssistantMessage,
  Model,
  SimpleStreamOptions,
} from "@earendil-works/pi-ai";
import { createAssistantMessageEventStream } from "@earendil-works/pi-ai";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";
import { normalizeContext } from "@earendil-works/pi-ai/utils/transcript";
import {
  afterEach,
  assert,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  NEURALWATT_BASE_URL,
  NEURALWATT_PROVIDER_ID,
  NEURALWATT_REQUEST_HEADERS,
  NEURALWATT_TOOLS_OPT_OUT_HEADER,
} from "../constants";
import {
  buildNeuralwattProviderModels,
  type NeuralwattChatModel,
} from "../models/catalog";
import { NEURALWATT_MODELS } from "../models/public-models";
import type { AnyStreamSimple } from "../stream-simple";
import { createOpenAiCompletionsApi } from "./openai-completions";

const optOutMock = vi.fn(() => false);

const canonicalModel: NeuralwattChatModel = {
  id: "nw/static",
  name: "nw/static",
  reasoning: false,
  input: ["text"],
  cost: { input: 1, output: 2, cacheRead: 0, cacheWrite: 0 },
  contextWindow: 128_000,
  maxTokens: 16_384,
};

const reasoningModel: NeuralwattChatModel = {
  ...canonicalModel,
  id: "nw/reasoning",
  reasoning: true,
  thinkingLevelMap: {
    off: null,
    minimal: null,
    low: "low",
    medium: null,
    high: "high",
    xhigh: null,
    max: "max",
  },
  reasoningContract: {
    supported_efforts: ["max", "high", "low"],
    mandatory: true,
    effort_aliases: {},
  },
};

describe("stamping", () => {
  const stamped = createOpenAiCompletionsApi().stampModels([
    canonicalModel,
    reasoningModel,
  ]);

  it("stamps api, baseUrl, and headers, dropping the retained contract", () => {
    for (const model of stamped) {
      expect(model.api).toBe("openai-completions");
      expect(model.provider).toBe(NEURALWATT_PROVIDER_ID);
      expect(model.baseUrl).toBe(NEURALWATT_BASE_URL);
      expect(model.headers).toEqual(NEURALWATT_REQUEST_HEADERS);
      expect("reasoningContract" in model).toBe(false);
    }
  });
});

function captureStreamSimpleOptions(
  options?: SimpleStreamOptions,
  modelId = "nw/static",
) {
  const fake = vi.fn<AnyStreamSimple>(() =>
    createAssistantMessageEventStream(),
  );
  createOpenAiCompletionsApi({
    streamSimple: fake,
    toolsOptOut: optOutMock,
  }).streamSimple(
    { id: modelId } as Model<string>,
    normalizeContext({ messages: [] }),
    options,
  );
  return fake.mock.calls[0]?.[2];
}

function captureStreamSimpleCall(options?: SimpleStreamOptions) {
  const fake = vi.fn<AnyStreamSimple>(() =>
    createAssistantMessageEventStream(),
  );
  createOpenAiCompletionsApi({
    streamSimple: fake,
    toolsOptOut: optOutMock,
  }).streamSimple(
    { id: "nw/reasoning" } as Model<string>,
    normalizeContext({ messages: [] }),
    options,
  );
  const captured = fake.mock.calls[0]?.[2]?.onPayload;
  if (!captured) throw new Error("expected a chained onPayload");
  return (body: unknown) =>
    Promise.resolve(captured(body, fake.mock.calls[0]?.[0]));
}

interface TestBody {
  messages?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

describe("reasoning replay injector", () => {
  it("renames replayed `reasoning` to `reasoning_content` on assistant messages", async () => {
    const response = await captureStreamSimpleCall()({
      messages: [
        { role: "user", content: "hi" },
        { role: "assistant", content: "ok", reasoning: "thinking text" },
        { role: "user", content: "done" },
      ],
    });
    const result = response as TestBody;
    expect(result.messages?.[1]).toEqual({
      role: "assistant",
      content: "ok",
      reasoning_content: "thinking text",
    });
    assert(result.messages?.[1]);
    expect("reasoning" in result.messages[1]).toBe(false);
  });

  it("moves the field instead of copying it, so an empty reasoning_content never shadows the replay", async () => {
    const response = await captureStreamSimpleCall()({
      messages: [{ role: "assistant", content: "ok", reasoning: "t" }],
    });
    const result = response as TestBody;
    expect(result.messages?.[0]).toEqual({
      role: "assistant",
      content: "ok",
      reasoning_content: "t",
    });
    expect(Object.keys(result.messages?.[0] ?? {}).sort()).toEqual([
      "content",
      "reasoning_content",
      "role",
    ]);
  });

  it("keeps an existing non-empty reasoning_content and drops the duplicate", async () => {
    const response = await captureStreamSimpleCall()({
      messages: [
        {
          role: "assistant",
          content: "ok",
          reasoning: "stale",
          reasoning_content: "kept",
        },
      ],
    });
    const result = response as TestBody;
    expect(result.messages?.[0]).toEqual({
      role: "assistant",
      content: "ok",
      reasoning_content: "kept",
    });
  });

  it("leaves non-assistant messages and other fields untouched", async () => {
    const body = {
      model: "nw/reasoning",
      messages: [
        { role: "user", content: "hi" },
        {
          role: "assistant",
          tool_calls: [{ id: "call_1" }],
          reasoning: "planned",
        },
        { role: "tool", content: "result", tool_call_id: "call_1" },
      ],
    };
    const response = await captureStreamSimpleCall()(body);
    const result = response as TestBody;
    expect(result.model).toBe("nw/reasoning");
    expect(result.messages?.[0]).toEqual({ role: "user", content: "hi" });
    expect(result.messages?.[1]).toEqual({
      role: "assistant",
      tool_calls: [{ id: "call_1" }],
      reasoning_content: "planned",
    });
    expect(result.messages?.[2]).toEqual({
      role: "tool",
      content: "result",
      tool_call_id: "call_1",
    });
  });

  it("passes through bodies without a messages array", async () => {
    const body = { model: "nw/reasoning" };
    const response = await captureStreamSimpleCall()(body);
    const result = response as TestBody;
    expect(result).toBe(body);
  });

  it("chains a caller onPayload and renames on its replacement", async () => {
    const upstream = vi.fn(async () => ({
      messages: [{ role: "assistant", content: "ok", reasoning: "t" }],
    }));
    const call = captureStreamSimpleCall({ onPayload: upstream } as never);
    const response = await call({ model: "x" });
    const result = response as TestBody;
    expect(upstream).toHaveBeenCalledOnce();
    expect(result.messages?.[0]).toEqual({
      role: "assistant",
      content: "ok",
      reasoning_content: "t",
    });
  });
});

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

describe("hosted tools opt-out header", () => {
  beforeEach(() => {
    optOutMock.mockReturnValue(false);
  });

  it("sends no opt-out header while hosted tools are enabled", () => {
    const passed = captureStreamSimpleOptions();
    expect(passed?.headers?.[NEURALWATT_TOOLS_OPT_OUT_HEADER]).toBeUndefined();
  });

  it("adds the opt-out header when hosted tools are disabled, keeping caller headers", () => {
    optOutMock.mockReturnValue(true);
    const passed = captureStreamSimpleOptions({ headers: { "X-Trace": "1" } });
    expect(passed?.headers).toEqual({
      "X-Trace": "1",
      [NEURALWATT_TOOLS_OPT_OUT_HEADER]: "true",
    });
  });
});

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

function makeSseResponse(events: string[]): Response {
  const body = `${events.map((event) => `data: ${event}\n`).join("\n")}\ndata: [DONE]\n\n`;
  return new Response(body, {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

// End-to-end through pi-ai's real openai-completions replay path: the prior
// assistant turn carries a thinking block with the `reasoning` signature pi-ai
// recorded from the K3 stream (no mocks of pi-ai itself; only fetch is fake).
describe("end-to-end replay through pi-ai", () => {
  it("sends prior thinking as reasoning_content and no reasoning key", async () => {
    const k3 = NEURALWATT_MODELS.find((model) => model.id === "kimi-k3.1-pro");
    if (!k3) throw new Error("kimi-k3.1-pro missing from the fallback catalog");
    const [model] = createOpenAiCompletionsApi().stampModels([
      k3 as NeuralwattChatModel,
    ]);

    const turn1: AssistantMessage = {
      role: "assistant",
      api: model.api,
      provider: model.provider,
      model: model.id,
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
          thinking: "The user asks me to think briefly then reply with ok.",
          // What pi-ai records when K3 streams reasoning in `reasoning`.
          thinkingSignature: "reasoning",
        },
        { type: "text", text: "ok" },
      ],
      timestamp: 1,
    };

    const context = normalizeContext({
      messages: [
        {
          role: "user",
          content: "Think briefly, then reply with the single word ok.",
          timestamp: 0,
        },
        turn1,
        {
          role: "user",
          content: "Reply with the single word done.",
          timestamp: 2,
        },
      ],
    });

    let capturedBody: Record<string, unknown> | undefined;
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, init?: RequestInit) => {
        capturedBody = JSON.parse(String(init?.body));
        return makeSseResponse([
          JSON.stringify({
            id: "chatcmpl-x",
            object: "chat.completion.chunk",
            created: 1,
            model: model.id,
            choices: [
              {
                index: 0,
                delta: { role: "assistant", content: "done" },
                finish_reason: null,
              },
            ],
          }),
          JSON.stringify({
            id: "chatcmpl-x",
            object: "chat.completion.chunk",
            created: 1,
            model: model.id,
            choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
            usage: {
              prompt_tokens: 10,
              completion_tokens: 1,
              total_tokens: 11,
            },
          }),
        ]);
      },
    );
    globalThis.fetch = fetchMock as never;

    const stream = createOpenAiCompletionsApi({
      upstream: openAICompletionsApi(),
      toolsOptOut: optOutMock,
    }).streamSimple(model, context, {
      apiKey: "test-key",
      reasoning: "high",
    });
    await stream.result();

    expect(fetchMock).toHaveBeenCalledOnce();
    const messages = capturedBody?.messages as Array<Record<string, unknown>>;
    const replayed = messages.find(
      (message) =>
        message.role === "assistant" &&
        ("reasoning" in message || "reasoning_content" in message),
    );
    expect(replayed).toBeDefined();
    expect(replayed).toEqual({
      role: "assistant",
      content: "ok",
      reasoning_content:
        "The user asks me to think briefly then reply with ok.",
    });
    expect("reasoning" in (replayed ?? {})).toBe(false);
  });

  it("preserves prior thinking when switching from a standard model to its flex alias", async () => {
    const catalog = buildNeuralwattProviderModels();
    const standard = catalog.find((model) => model.id === "glm-5.3");
    const flex = catalog.find((model) => model.id === "glm-5.3-flex-10");
    if (!standard || !flex)
      throw new Error("GLM models missing from the fallback catalog");
    const [standardModel, flexModel] = createOpenAiCompletionsApi().stampModels(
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
          thinkingSignature: "reasoning",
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
            id: "chatcmpl-x",
            object: "chat.completion.chunk",
            created: 1,
            model: flexModel.id,
            choices: [
              {
                index: 0,
                delta: { role: "assistant", content: "done" },
                finish_reason: null,
              },
            ],
          }),
          JSON.stringify({
            id: "chatcmpl-x",
            object: "chat.completion.chunk",
            created: 1,
            model: flexModel.id,
            choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
          }),
        ]);
      },
    ) as never;

    const stream = createOpenAiCompletionsApi({
      upstream: openAICompletionsApi(),
    }).streamSimple(flexModel, context, {
      apiKey: "test-key",
      reasoning: "low",
    });
    await stream.result();

    expect(capturedBody?.model).toBe("glm-5.3");
    expect(capturedBody?.service_tier).toBe("flex-10");
    const messages = capturedBody?.messages as Array<Record<string, unknown>>;
    expect(messages[1]).toEqual({
      role: "assistant",
      content: "ok",
      reasoning_content: "Reasoning shared by the standard and flex models.",
    });
  });

  it("sends the opt-out header on the wire when hosted tools are disabled", async () => {
    optOutMock.mockReturnValue(true);
    const k3 = NEURALWATT_MODELS.find((model) => model.id === "kimi-k3.1-pro");
    if (!k3) throw new Error("kimi-k3.1-pro missing from the fallback catalog");
    const [model] = createOpenAiCompletionsApi().stampModels([
      k3 as NeuralwattChatModel,
    ]);

    const context = normalizeContext({
      messages: [{ role: "user", content: "ok", timestamp: 0 }],
    });

    let capturedHeaders: Headers | undefined;
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, init?: RequestInit) => {
        capturedHeaders = new Headers(init?.headers);
        return makeSseResponse([
          JSON.stringify({
            id: "chatcmpl-x",
            object: "chat.completion.chunk",
            created: 1,
            model: model.id,
            choices: [
              {
                index: 0,
                delta: { role: "assistant", content: "ok" },
                finish_reason: null,
              },
            ],
          }),
          JSON.stringify({
            id: "chatcmpl-x",
            object: "chat.completion.chunk",
            created: 1,
            model: model.id,
            choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
          }),
        ]);
      },
    );
    globalThis.fetch = fetchMock as never;

    const stream = createOpenAiCompletionsApi({
      upstream: openAICompletionsApi(),
      toolsOptOut: optOutMock,
    }).streamSimple(model, context, {
      apiKey: "test-key",
    });
    await stream.result();

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(capturedHeaders?.get(NEURALWATT_TOOLS_OPT_OUT_HEADER)).toBe("true");
  });
});
