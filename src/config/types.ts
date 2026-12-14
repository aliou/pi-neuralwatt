import type { NamedFlexTier } from "../models/flex-tiers";

export interface NeuralwattFlexConfig {
  /** Named Flex tier selected when enabling Flex mode. */
  preferredTier?: NamedFlexTier;
}

export interface NeuralwattQuotaCommandConfig {
  /** Show the quota command (/neuralwatt:quota). */
  enabled?: boolean;
}

export interface NeuralwattFreeEnergyWarningsConfig {
  /** Warn when the daily free-energy allowance runs low. */
  enabled?: boolean;
  /** Remaining-percentage threshold for the first warning. */
  warningPct?: number;
}

export interface NeuralwattQuotaWarningsConfig {
  /** Show quota warnings when credits or energy are low. */
  enabled?: boolean;
  freeEnergy?: NeuralwattFreeEnergyWarningsConfig;
}

/**
 * Neuralwatt serves every chat model twice: on an OpenAI-compatible
 * `chat/completions` endpoint and on a vLLM-backed Anthropic-compatible
 * `POST /v1/messages` endpoint. Exactly one serves the provider at a time.
 */
export type NeuralwattApi = "openai-completions" | "anthropic-messages";

export interface NeuralwattHostedToolsConfig {
  /**
   * Offer Neuralwatt hosted tools on OpenAI-surface requests. Unset leaves
   * them alone; false sends the opt-out header with every request.
   */
  enabled?: boolean;
}

export interface NeuralwattProviderConfig {
  /** Which API serves model requests. */
  api?: NeuralwattApi;

  /**
   * Fallback base URL for Neuralwatt API calls, used only by models that
   * carry no baseUrl of their own (models.json, custom providers, and proxy
   * routing all take precedence) and by the extension's own catalog and
   * quota fetches. Defaults to the direct upstream.
   */
  apiBaseUrl?: string;
}

export interface NeuralwattConfig {
  /** $schema URL for editor autocomplete. */
  $schema?: string;

  /** Flex mode behavior. */
  flex?: NeuralwattFlexConfig;

  /** Quota command feature. */
  quotaCommand?: NeuralwattQuotaCommandConfig;

  /** Quota warning feature. */
  quotaWarnings?: NeuralwattQuotaWarningsConfig;

  /** Hosted tools (gateway-resolved nw_* tools). */
  hostedTools?: NeuralwattHostedToolsConfig;
  /** Provider behavior (API surface). */
  provider?: NeuralwattProviderConfig;
}

export interface ResolvedNeuralwattConfig {
  flex: {
    preferredTier: NamedFlexTier;
  };
  quotaCommand: {
    enabled: boolean;
  };
  quotaWarnings: {
    enabled: boolean;
    freeEnergy: {
      enabled: boolean;
      warningPct: number;
    };
  };
  hostedTools?: NeuralwattHostedToolsConfig;
  provider: {
    api: NeuralwattApi;
    apiBaseUrl: string;
  };
}
