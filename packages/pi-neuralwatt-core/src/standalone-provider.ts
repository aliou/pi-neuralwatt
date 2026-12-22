import { fetchNeuralwattModels } from "@aliou/neuralwatt-client";
import type {
  createProvider,
  Provider,
  ProviderStreams,
} from "@earendil-works/pi-ai";
import {
  type CostCalculator,
  createClassifier,
  stampClassifierModels,
} from "./api/system-one";
import type { NeuralwattApiHandler } from "./api/types";
import {
  NEURALWATT_PROVIDER_ID,
  NEURALWATT_REQUEST_HEADERS,
  type NeuralwattApi,
} from "./constants";
import {
  type ProvenanceOptions,
  provenanceRequestHeaders,
  withProvenanceHeaders,
} from "./headers";
import { NEURALWATT_SYSTEM_ONE_API } from "./models/build";
import {
  buildNeuralwattProviderModels,
  buildNeuralwattProviderModelsFromApi,
  buildNeuralwattProviderModelsFromStore,
  type NeuralwattModel,
  partitionNeuralwattModels,
} from "./models/catalog";
import { createNeuralwattRefreshModels } from "./models/refresh";
import { createApiHandler, createNeuralwattApiKeyAuth } from "./provider";
import { resolveApiBaseUrl } from "./resolve";
import type { AnyStreamSimple } from "./stream-simple";

export interface StandaloneProviderOptions {
  api?: NeuralwattApi;
  baseUrl?: string;
  provenance?: ProvenanceOptions;
  openAiStreamSimple?: AnyStreamSimple;
  messagesStreamSimple?: AnyStreamSimple;
}

export interface StandaloneProviderRuntime {
  createProvider: typeof createProvider;
  calculateCost: CostCalculator;
  openAiUpstream: ProviderStreams;
  messagesUpstream: ProviderStreams;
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

export function createStandaloneProvider(
  options: StandaloneProviderOptions,
  runtime: StandaloneProviderRuntime,
): Provider<"openai-completions" | "anthropic-messages"> {
  const api = options.api ?? "openai-completions";
  const baseUrl = resolveApiBaseUrl(options.baseUrl);
  const handler = createApiHandler(api, {
    ...options,
    baseUrl,
    openAiUpstream: runtime.openAiUpstream,
    messagesUpstream: runtime.messagesUpstream,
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

  return runtime.createProvider({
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
    classifiers: {
      [NEURALWATT_SYSTEM_ONE_API]: {
        classify: createClassifier(runtime.calculateCost),
      },
    },
  }) as Provider<"openai-completions" | "anthropic-messages">;
}
