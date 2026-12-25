import {
  isNamedFlexTier,
  type NamedFlexTier,
  resolveApiBaseUrl,
} from "@aliou/pi-neuralwatt-core";
import { DEFAULT_CONFIG } from "./defaults";
import type { NeuralwattApi } from "./types";

export { resolveApiBaseUrl };

export function resolveApi(value: string | undefined): NeuralwattApi {
  if (value === "anthropic-messages" || value === "openai-completions") {
    return value;
  }
  return DEFAULT_CONFIG.provider.api;
}

export function resolvePreferredFlexTier(
  value: string | undefined,
): NamedFlexTier {
  return value !== undefined && isNamedFlexTier(value)
    ? value
    : DEFAULT_CONFIG.flex.preferredTier;
}
