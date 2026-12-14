import type { ResolvedNeuralwattConfig } from "./types";

export const NEURALWATT_API_BASE_URL = "https://api.neuralwatt.com/v1";

export const DEFAULT_CONFIG: ResolvedNeuralwattConfig = {
  flex: {
    preferredTier: "flex-35",
  },
  quotaCommand: {
    enabled: true,
  },
  quotaWarnings: {
    enabled: true,
    freeEnergy: {
      enabled: true,
      warningPct: 20,
    },
  },
  provider: {
    api: "openai-completions",
    apiBaseUrl: NEURALWATT_API_BASE_URL,
  },
};
