import type { NeuralwattQuotas } from "@aliou/neuralwatt-client";
import { fetchNeuralwattModels, fetchQuotas } from "@aliou/neuralwatt-client";
import {
  buildNeuralwattProviderModels,
  createNeuralwattProvider,
  type NeuralwattRateLimitInfo,
  type NeuralwattStreamCallbacks,
  normalizeNeuralwattRateLimitError,
  parseRateLimitHeaders,
  updateQuotasFromSseComment,
  wrapNeuralwattStreamSimple,
} from "@aliou/pi-neuralwatt-core";
import { bindProjectConfig } from "@aliou/pi-utils-settings";
import type { AssistantMessage } from "@earendil-works/pi-ai";
import {
  anthropicMessagesApi,
  openAICompletionsApi,
} from "@earendil-works/pi-ai/compat";
import { calculateCost } from "@earendil-works/pi-ai/models";
import type {
  ExtensionAPI,
  ModelRegistry,
} from "@earendil-works/pi-coding-agent";
import {
  NEURALWATT_CONFIG_UPDATED_EVENT,
  NEURALWATT_EXTENSIONS_REGISTER_EVENT,
  NEURALWATT_EXTENSIONS_REQUEST_EVENT,
  NEURALWATT_QUOTAS_REQUEST_EVENT,
  NEURALWATT_QUOTAS_UPDATED_EVENT,
  type NeuralwattFeatureId,
  type NeuralwattQuotasUpdatedPayload,
} from "../../src/events";
import { formatEnergy } from "../../src/utils/quota-format";
import { getNeuralwattApiKey } from "../_shared/auth";
import { configLoader } from "../_shared/config";
import {
  configuredApiBaseUrl,
  hostedToolsOptOut,
} from "../_shared/config/loader";
import { isSignificantCacheMiss } from "./cache-energy";
import { registerNeuralwattSettings } from "./commands/settings";
import { normalizeNeuralwattContextOverflowError } from "./context-overflow";
import { buildQuotasFromHeaders, fetchRequestedQuotas } from "./quota-store";

const HEADER_EMIT_THROTTLE_MS = 5_000;
const FREE_ENERGY_REFETCH_MS = 60_000;

function emitConfigUpdated(pi: ExtensionAPI): void {
  pi.events.emit(NEURALWATT_CONFIG_UPDATED_EVENT, {
    config: configLoader.getConfig(),
  });
}

function registerNeuralwattProvider(
  pi: ExtensionAPI,
  streamCallbacks: NeuralwattStreamCallbacks,
): void {
  const staticModels = buildNeuralwattProviderModels();

  const openAiUpstream = openAICompletionsApi();
  const messagesUpstream = anthropicMessagesApi();
  const streamSimple = wrapNeuralwattStreamSimple(
    openAiUpstream.streamSimple as never,
    streamCallbacks,
  ) as never;
  const messagesStreamSimple = wrapNeuralwattStreamSimple(
    messagesUpstream.streamSimple as never,
    streamCallbacks,
  ) as never;

  pi.registerProvider(
    createNeuralwattProvider(
      staticModels,
      async (apiKey, signal) => {
        const result = await fetchNeuralwattModels(
          apiKey,
          configuredApiBaseUrl(),
          signal,
        );
        if (!result.success) {
          throw new Error("Neuralwatt models API request failed");
        }
        return result.data;
      },
      {
        api: configLoader.getConfig().provider.api,
        baseUrl: configuredApiBaseUrl,
        openAiUpstream,
        messagesUpstream,
        toolsOptOut: hostedToolsOptOut,
        openAiStreamSimple: streamSimple,
        messagesStreamSimple,
        calculateCost,
      },
    ),
  );
}

export default async function (pi: ExtensionAPI) {
  await configLoader.load();
  bindProjectConfig(pi, configLoader);

  let latestQuotas: NeuralwattQuotas | undefined;
  const energyByMessage = new WeakMap<AssistantMessage, number>();

  let lastSseEmitAt = 0;

  const handleSseQuota = (line: string) => {
    const now = Date.now();
    if (now - lastSseEmitAt < HEADER_EMIT_THROTTLE_MS) return;

    const quotas = updateQuotasFromSseComment(latestQuotas, line);
    if (!quotas || quotas === latestQuotas) return;

    lastSseEmitAt = now;
    emitQuotas(quotas, "sse");
  };

  // Rate-limit info captured by the per-request fetch wrapper from the most
  // recent 429 response. Used in message_end to rewrite the generic error
  // text with actionable details from Neuralwatt's response headers.
  let pendingRateLimitInfo: NeuralwattRateLimitInfo | undefined;

  const streamCallbacks: NeuralwattStreamCallbacks = {
    onSseQuota: handleSseQuota,
    onRateLimit: (info) => {
      pendingRateLimitInfo = info;
    },
    onEnergy: (message, joules) => {
      energyByMessage.set(message, joules);
    },
  };
  let registeredApi = configLoader.getConfig().provider.api;
  registerNeuralwattProvider(pi, streamCallbacks);

  const loadedFeatures = new Set<NeuralwattFeatureId>();

  // Register settings in the provider so it is always available.
  registerNeuralwattSettings(pi, {
    getLoadedFeatures: () => loadedFeatures,
  });

  let lastHeaderEmitAt = 0;
  let quotaRequestInFlight = false;
  let lastFreeEnergyRefetchAt = 0;

  function isCoveredFreeEnergyModel(
    provider: string,
    modelId: string,
    labels: string[],
  ): boolean {
    if (labels.length === 0) return false;
    const name = currentModelRegistry?.find(provider, modelId)?.name;
    return name !== undefined && labels.includes(name);
  }

  function refetchQuotasDebounced(): void {
    const now = Date.now();
    if (now - lastFreeEnergyRefetchAt < FREE_ENERGY_REFETCH_MS) return;
    if (quotaRequestInFlight) return;
    lastFreeEnergyRefetchAt = now;
    void (async () => {
      quotaRequestInFlight = true;
      try {
        const apiKey = currentModelRegistry
          ? await getNeuralwattApiKey(currentModelRegistry)
          : undefined;
        const quotas = await fetchRequestedQuotas(apiKey);
        if (quotas) emitQuotas(quotas, "api");
      } finally {
        quotaRequestInFlight = false;
      }
    })();
  }

  function emitQuotas(
    quotas: NeuralwattQuotas,
    source: NeuralwattQuotasUpdatedPayload["source"],
  ): void {
    const now = Date.now();
    if (source === "header" && now - lastHeaderEmitAt < HEADER_EMIT_THROTTLE_MS)
      return;
    if (source === "header") lastHeaderEmitAt = now;
    latestQuotas = quotas;
    pi.events.emit(NEURALWATT_QUOTAS_UPDATED_EVENT, { quotas, source });
  }

  let currentModelRegistry: ModelRegistry | undefined;

  pi.on("message_end", (event, ctx) => {
    // Rewrite rate-limit errors with layer-specific details
    if (
      pendingRateLimitInfo &&
      event.message.role === "assistant" &&
      event.message.stopReason === "error" &&
      (event.message.provider === "neuralwatt" ||
        ctx.model?.provider === "neuralwatt")
    ) {
      const message = normalizeNeuralwattRateLimitError(
        event.message,
        pendingRateLimitInfo,
      );
      pendingRateLimitInfo = undefined;
      return { message };
    }

    // Fallback for 429s where no layer-specific headers were captured (the
    // fetch wrapper reported `undefined` via onRateLimit, or the 429 came
    // from infra in front of Neuralwatt). The `"429 rate limit:"` prefix
    // guard skips messages the first branch already rewrote. On the
    // openai-completions surface after_provider_response cannot observe
    // 429s — the OpenAI SDK throws before Pi's onResponse hook runs — so
    // this is the only repair path there; on anthropic-messages
    // after_provider_response also feeds pendingRateLimitInfo directly.
    if (
      event.message.role === "assistant" &&
      event.message.stopReason === "error" &&
      (event.message.provider === "neuralwatt" ||
        ctx.model?.provider === "neuralwatt") &&
      event.message.errorMessage?.includes("429") &&
      !event.message.errorMessage.startsWith("429 rate limit:")
    ) {
      return {
        message: normalizeNeuralwattRateLimitError(event.message, {
          layer: "unknown",
          detail:
            "Neuralwatt rate limit reached, but Pi did not receive layer-specific rate-limit headers. Retry shortly.",
        }),
      };
    }

    // Rewrite context overflow errors for Pi's native compaction
    const overflowMessage = normalizeNeuralwattContextOverflowError(
      event.message,
      ctx.model?.provider,
    );
    if (!overflowMessage) return;
    return { message: overflowMessage };
  });

  pi.on("message_end", (event, ctx) => {
    const settings: ReturnType<ExtensionAPI["getSettings"]> & {
      notices?: { cacheMisses?: boolean };
    } = pi.getSettings();
    if (!settings.notices?.cacheMisses) return;
    if (event.message.role !== "assistant") return;
    if (
      event.message.stopReason === "aborted" ||
      event.message.stopReason === "error"
    ) {
      return;
    }
    const joules = energyByMessage.get(event.message);
    if (joules === undefined) return;
    energyByMessage.delete(event.message);
    if (
      !isSignificantCacheMiss(
        ctx.sessionManager.getEntries(),
        event.message,
        ctx.modelRegistry,
      )
    ) {
      return;
    }
    ctx.ui.notify(
      `Neuralwatt cache miss: response used ${formatEnergy(joules)}`,
      "warning",
    );
  });

  // Inject the active Pi session id as a conversation id on every Neuralwatt
  // request so the gateway can correlate requests within a session.
  pi.on("before_provider_headers", (event, ctx) => {
    if (ctx.model?.provider !== "neuralwatt") return;
    event.headers["X-NW-Conversation-ID"] = ctx.sessionManager.getSessionId();
  });

  pi.on("after_provider_response", (event, ctx) => {
    if (ctx.model?.provider !== "neuralwatt") return;

    // Capture rate-limit headers from 429 responses for message_end rewriting
    if (event.status === 429) {
      pendingRateLimitInfo = parseRateLimitHeaders(event.headers);
    } else {
      pendingRateLimitInfo = undefined;
    }

    const freeEnergyLabels =
      latestQuotas?.daily_free_energy?.model_labels ?? [];
    const quotas = buildQuotasFromHeaders(event.headers);
    if (!quotas) return;
    emitQuotas(quotas, "header");

    if (
      isCoveredFreeEnergyModel(
        ctx.model.provider,
        ctx.model.id,
        freeEnergyLabels,
      )
    ) {
      refetchQuotasDebounced();
    }
  });

  pi.events.on(NEURALWATT_QUOTAS_REQUEST_EVENT, async () => {
    if (quotaRequestInFlight) return;
    quotaRequestInFlight = true;
    try {
      const apiKey = currentModelRegistry
        ? await getNeuralwattApiKey(currentModelRegistry)
        : undefined;
      const quotas = await fetchRequestedQuotas(apiKey);
      if (quotas) emitQuotas(quotas, "api");
    } finally {
      quotaRequestInFlight = false;
    }
  });

  pi.events.on(NEURALWATT_EXTENSIONS_REGISTER_EVENT, (data: unknown) => {
    const { feature } = data as { feature: NeuralwattFeatureId };
    loadedFeatures.add(feature);
  });

  pi.on("session_start", async (_event, ctx) => {
    const api = configLoader.getConfig().provider.api;
    if (api !== registeredApi) {
      registerNeuralwattProvider(pi, streamCallbacks);
      registeredApi = api;
    }
    currentModelRegistry = ctx.modelRegistry;
    pendingRateLimitInfo = undefined;
    const messages = [...new Set(configLoader.drainMessages())];
    if (messages.length > 0) {
      ctx.ui.notify(messages.join("\n"), "info");
    }

    loadedFeatures.clear();
    pi.events.emit(NEURALWATT_EXTENSIONS_REQUEST_EVENT, undefined);
    emitConfigUpdated(pi);

    if (ctx.model?.provider !== "neuralwatt") return;
    const apiKey = await getNeuralwattApiKey(ctx.modelRegistry);
    if (!apiKey) return;
    const quotaResult = await fetchQuotas(apiKey, configuredApiBaseUrl());
    if (quotaResult.success) emitQuotas(quotaResult.data.quotas, "api");
  });

  pi.on("session_shutdown", () => {
    currentModelRegistry = undefined;
  });
}
