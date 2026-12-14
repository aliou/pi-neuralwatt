import type { ProviderStreams, StreamOptions } from "@earendil-works/pi-ai";
import {
  NEURALWATT_BASE_URL,
  NEURALWATT_PROVIDER_ID,
  NEURALWATT_REQUEST_HEADERS,
  NEURALWATT_TOOLS_OPT_OUT_HEADER,
} from "../constants";
import type { NeuralwattChatModel } from "../models/catalog";
import {
  FLEX_50_TIMEOUT_MS,
  parseNamedFlexTier,
  preserveNamedFlexReasoning,
} from "../models/flex-tiers";
import type { AnyStreamSimple } from "../stream-simple";
import type { NeuralwattApiHandler } from "./types";

type OpenAiCompletionsBody = {
  messages?: Array<Record<string, unknown>>;
  [key: string]: unknown;
};

/**
 * Neuralwatt streams chain-of-thought in the `reasoning` field, and pi-ai
 * replays prior thinking under the field name it recorded from the stream —
 * also `reasoning`. The served chat templates only render `reasoning_content`
 * (verified against the Kimi K3 template), so replayed thinking never reaches
 * the model. Rename the replayed field on the wire. This is a move, not a
 * copy: sending an empty `reasoning_content` next to a populated `reasoning`
 * makes the gateway prefer the empty field and silently drops the replay.
 */
function makeReasoningReplayInjector(
  upstream?: StreamOptions["onPayload"],
): NonNullable<StreamOptions["onPayload"]> {
  return async (payload, model) => {
    const next = await upstream?.(payload, model);
    const body = (next !== undefined ? next : payload) as OpenAiCompletionsBody;
    const flexTier = parseNamedFlexTier(model.id);
    const routed = flexTier
      ? { ...body, model: flexTier.baseId, service_tier: flexTier.tier }
      : body;
    const messages = routed.messages;
    if (!Array.isArray(messages)) return routed;

    return {
      ...routed,
      messages: messages.map((message) => {
        if (message?.role !== "assistant" || !("reasoning" in message)) {
          return message;
        }
        const { reasoning, ...rest } = message;
        // A pre-set non-empty reasoning_content wins; drop the duplicate.
        return typeof rest.reasoning_content === "string" &&
          rest.reasoning_content.length > 0
          ? rest
          : { ...rest, reasoning_content: reasoning };
      }),
    };
  };
}

type StreamRequestOptions = {
  onPayload?: StreamOptions["onPayload"];
  headers?: StreamOptions["headers"];
  timeoutMs?: number;
};

export function createOpenAiCompletionsApi(options?: {
  upstream?: ProviderStreams;
  streamSimple?: AnyStreamSimple;
  baseUrl?: string;
  toolsOptOut?: () => boolean;
}): NeuralwattApiHandler {
  const requireUpstream = (): ProviderStreams => {
    if (!options?.upstream) {
      throw new Error(
        "createOpenAiCompletionsApi requires an upstream: pass pi-ai's openAICompletionsApi() streams",
      );
    }
    return options.upstream;
  };
  const fallbackBaseUrl = options?.baseUrl ?? NEURALWATT_BASE_URL;
  const withOptOutHeader = (requestOptions?: StreamRequestOptions) => {
    if (!options?.toolsOptOut?.()) return requestOptions;
    return {
      ...requestOptions,
      headers: {
        ...requestOptions?.headers,
        [NEURALWATT_TOOLS_OPT_OUT_HEADER]: "true",
      },
    };
  };
  const withReasoningReplay = (
    requestOptions: StreamRequestOptions | undefined,
    model: { id: string },
  ) => ({
    ...requestOptions,
    ...(parseNamedFlexTier(model.id)?.tier === "flex-50"
      ? { timeoutMs: FLEX_50_TIMEOUT_MS }
      : {}),
    onPayload: makeReasoningReplayInjector(requestOptions?.onPayload),
  });

  return {
    stampModels: (models: NeuralwattChatModel[]) =>
      models.map((model) => {
        const { reasoningContract: _reasoningContract, ...compiled } = model;
        return {
          ...compiled,
          api: "openai-completions" as const,
          provider: NEURALWATT_PROVIDER_ID,
          baseUrl: model.baseUrl ?? fallbackBaseUrl,
          headers: NEURALWATT_REQUEST_HEADERS,
        };
      }),
    stream: (model, context, streamOptions) =>
      requireUpstream().stream(
        model,
        preserveNamedFlexReasoning(context, model),
        withOptOutHeader(withReasoningReplay(streamOptions, model)) as never,
      ),
    streamSimple: (model, context, simpleOptions) =>
      (options?.streamSimple ?? requireUpstream().streamSimple)(
        model,
        preserveNamedFlexReasoning(context, model),
        withOptOutHeader(withReasoningReplay(simpleOptions, model)),
      ),
  };
}
