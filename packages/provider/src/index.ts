import {
  createStandaloneProvider,
  type StandaloneProviderOptions,
} from "@aliou/pi-neuralwatt-core";
import { calculateCost, type Provider } from "@earendil-works/pi-ai";
import { anthropicMessagesApi } from "@earendil-works/pi-ai/api/anthropic-messages.lazy";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";
import { createProvider } from "@earendil-works/pi-ai/models";

export type {
  AnyStreamSimple,
  NeuralwattApiHandler,
  NeuralwattModel,
  StandaloneProviderOptions as NeuralwattProviderOptions,
} from "@aliou/pi-neuralwatt-core";
export {
  CONVERSATION_ID_HEADER,
  DEFAULT_ATTRIBUTION_URL,
  NEURALWATT_API_KEY_ENV,
  NEURALWATT_BASE_URL,
  NEURALWATT_PROVIDER_ID,
  type NeuralwattApi,
  type ProvenanceOptions,
  provenanceRequestHeaders,
  withProvenanceHeaders,
} from "@aliou/pi-neuralwatt-core";

export default function createNeuralwattProvider(
  options: StandaloneProviderOptions = {},
): Provider<"openai-completions" | "anthropic-messages"> {
  return createStandaloneProvider(options, {
    createProvider,
    calculateCost,
    openAiUpstream: openAICompletionsApi(),
    messagesUpstream: anthropicMessagesApi(),
  });
}
