import { fetchNeuralwattModels } from "@aliou/neuralwatt-client";
import type {
  AnyStreamSimple,
  NeuralwattModel,
} from "@aliou/pi-neuralwatt-core";
import {
  buildNeuralwattProviderModels,
  buildNeuralwattProviderModelsFromApi,
  buildNeuralwattProviderModelsFromStore,
  classify,
  createApiHandler,
  createNeuralwattApiKeyAuth,
  createNeuralwattRefreshModels,
  NEURALWATT_PROVIDER_ID,
  NEURALWATT_REQUEST_HEADERS,
  NEURALWATT_SYSTEM_ONE_API,
  type NeuralwattApi,
  type NeuralwattApiHandler,
  partitionNeuralwattModels,
  resolveApiBaseUrl,
  stampClassifierModels,
} from "@aliou/pi-neuralwatt-core";
import type { Provider, ProviderStreams } from "@earendil-works/pi-ai";
import { anthropicMessagesApi } from "@earendil-works/pi-ai/api/anthropic-messages.lazy";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";
import { createProvider } from "@earendil-works/pi-ai/models";
import {
  type ProvenanceOptions,
  provenanceRequestHeaders,
  withProvenanceHeaders,
} from "./headers";

export type {
  AnyStreamSimple,
  NeuralwattApiHandler,
  NeuralwattModel,
} from "@aliou/pi-neuralwatt-core";
export {
  NEURALWATT_API_KEY_ENV,
  NEURALWATT_BASE_URL,
  NEURALWATT_PROVIDER_ID,
  type NeuralwattApi,
} from "@aliou/pi-neuralwatt-core";
export {
  CONVERSATION_ID_HEADER,
  DEFAULT_ATTRIBUTION_URL,
  type ProvenanceOptions,
  provenanceRequestHeaders,
  withProvenanceHeaders,
} from "./headers";

export interface NeuralwattProviderOptions {
  api?: NeuralwattApi;
  baseUrl?: string;
  provenance?: ProvenanceOptions;
  openAiStreamSimple?: AnyStreamSimple;
  messagesStreamSimple?: AnyStreamSimple;
}

function fetchCatalogModels(baseUrl: string) {
  return async (apiKey: string | undefined, signal?: AbortSignal) => {
    const result = await fetchNeuralwattModels(apiKey, baseUrl, signal);
    if (!result.success) {
      throw new Error("Neuralwatt models API request failed");
    }
    return result.data;
  };
}

function toStreams(handler: NeuralwattApiHandler): ProviderStreams {
  return {
    stream: (model, context, options) =>
      handler.stream(model, context, options as never),
    streamSimple: (model, context, options) =>
      handler.streamSimple(model, context, options),
  };
}

export default function createNeuralwattProvider(
  options: NeuralwattProviderOptions = {},
): Provider<"openai-completions" | "anthropic-messages"> {
  const api = options.api ?? "openai-completions";
  const baseUrl = resolveApiBaseUrl(options.baseUrl);
  const handler = createApiHandler(api, {
    ...options,
    baseUrl,
    openAiUpstream: openAICompletionsApi(),
    messagesUpstream: anthropicMessagesApi(),
  });
  const staticModels = buildNeuralwattProviderModels();
  const refreshCatalog = createNeuralwattRefreshModels(
    staticModels,
    fetchCatalogModels(baseUrl),
    buildNeuralwattProviderModelsFromApi,
    buildNeuralwattProviderModelsFromStore,
    baseUrl,
  );
  const { Referer: _referer, ...defaultHeaders } = NEURALWATT_REQUEST_HEADERS;
  const provenanceHeaders = provenanceRequestHeaders(options.provenance);
  const headers = { ...defaultHeaders, ...provenanceHeaders };

  const stamp = (models: readonly NeuralwattModel[]) => {
    const partitioned = partitionNeuralwattModels(models);
    return [
      ...handler.stampModels(partitioned.chat),
      ...stampClassifierModels(partitioned.classifiers, baseUrl),
    ].map((model) => ({ ...model, headers }));
  };

  return createProvider({
    id: NEURALWATT_PROVIDER_ID,
    name: "Neuralwatt",
    baseUrl,
    headers,
    auth: createNeuralwattApiKeyAuth(),
    models: stamp(staticModels),
    fetchModels: async (context) => {
      const models = await refreshCatalog({
        ...context,
        publish: async () => true,
      });
      return stamp(models);
    },
    api: withProvenanceHeaders(toStreams(handler), provenanceHeaders),
    classifiers: { [NEURALWATT_SYSTEM_ONE_API]: { classify } },
  }) as Provider<"openai-completions" | "anthropic-messages">;
}
