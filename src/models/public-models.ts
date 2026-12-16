import {
  buildNeuralwattFamily,
  NEURALWATT_SYSTEM_ONE_API,
  type NeuralwattClassifierModel,
  type NeuralwattModelFamily,
  type NeuralwattVariantSpec,
  type ProviderChatModelConfig,
} from "./build";

// Public models returned by https://api.neuralwatt.com/v1/models.
// Pricing, capabilities, and limits are sourced from the API metadata fields;
// `maxTokens` is `metadata.limits.max_output_tokens ?? max_model_len`.
//
// Each reasoning family snapshots its `reasoning.supported_efforts`,
// `reasoning.mandatory`, and `reasoning.effort_aliases` from the API;
// `buildThinkingLevelMap` turns that into the Pi thinking level map by
// identity (no aliasing), while the anthropic-messages surface map resolves
// unsupported levels through the aliases. See `models.test.ts` for the drift
// check against the live catalog.

// DeepSeek. V4.1 Flash is vision-capable, unlike V4 Flash, and admits
// reasoning levels up to `xhigh`. Not mandatory (off defaults).
const DEEPSEEK_V4_1_FLASH: NeuralwattModelFamily = {
  cost: { input: 0.15, output: 0.6, cacheRead: 0.015 },
  vision: true,
  reasoningMetadata: {
    supported_efforts: ["max", "xhigh", "high", "low", "none"],
    mandatory: false,
    effort_aliases: { medium: "high", minimal: "low" },
  },
};

// Google, served from NVIDIA's NVFP4 checkpoint. Gemma 4's chat template
// takes a boolean rather than an effort level, so the API only advertises
// `max` and `none`; every non-`none` request resolves to `max` upstream.
// It does not reason by default (`default_enabled: false`), but the model
// can produce reasoning traces when asked. See
// https://docs.neuralwatt.com/api/chat-completions.md
const GEMMA_4: NeuralwattModelFamily = {
  cost: { input: 0.144, output: 0.42, cacheRead: 0.0144 },
  vision: true,
  reasoningMetadata: {
    supported_efforts: ["max", "none"],
    mandatory: false,
    effort_aliases: {
      xhigh: "max",
      high: "max",
      medium: "max",
      low: "max",
      minimal: "max",
    },
  },
};

// ZhipuAI. GLM-5.3 has mandatory reasoning and `none` is not offered:
// efforts are max/high/low (default max).
const GLM_5_3: NeuralwattModelFamily = {
  cost: { input: 1.45, output: 4.5, cacheRead: 0.145 },
  vision: false,
  reasoningMetadata: {
    supported_efforts: ["max", "high", "low"],
    mandatory: true,
    effort_aliases: { xhigh: "max", medium: "high", minimal: "low" },
  },
};

// ZhipuAI. GLM-5.3 Flash is the small GLM-5.3 tier: vision-capable, much
// cheaper than the flagship, with the same mandatory max/high/low reasoning
// contract as GLM-5.3.
const GLM_5_3_FLASH: NeuralwattModelFamily = {
  cost: { input: 0.15, output: 0.5, cacheRead: 0.03 },
  vision: true,
  reasoningMetadata: {
    supported_efforts: ["max", "high", "low"],
    mandatory: true,
    effort_aliases: { xhigh: "max", medium: "high", minimal: "low" },
  },
};

// MoonshotAI. K3.1 Pro is a separate flagship from K3: cheaper, multimodal
// with a broader effort contract (max/high/medium/low/none, default max),
// aliasing `xhigh` to `max` and `minimal` to `low`.
const KIMI_K3_1_PRO: NeuralwattModelFamily = {
  cost: { input: 2, output: 10, cacheRead: 0.2 },
  vision: true,
  reasoningMetadata: {
    supported_efforts: ["max", "high", "medium", "low", "none"],
    mandatory: false,
    effort_aliases: { xhigh: "max", minimal: "low" },
  },
};

// Xiaomi. MiMo-V2.6-Pro only has two reasoning behaviors: `high` (default)
// and `none`; the API aliases every other effort onto those, with `minimal`
// landing on `none`.
const MIMO_V2_6_PRO: NeuralwattModelFamily = {
  cost: { input: 0.435, output: 0.87, cacheRead: 0.0036 },
  vision: true,
  reasoningMetadata: {
    supported_efforts: ["high", "none"],
    mandatory: false,
    effort_aliases: {
      max: "high",
      xhigh: "high",
      medium: "high",
      low: "high",
      minimal: "none",
    },
  },
};

// Neuralwatt tracking alias: the current large model, today Kimi K3.1 Pro. The
// alias moves to newer models over time, so it snapshots K3.1 Pro's contract
// instead of sharing the KIMI_K3_1_PRO family.
const NW_LARGE: NeuralwattModelFamily = {
  cost: { input: 2, output: 10, cacheRead: 0.2 },
  vision: true,
  reasoningMetadata: {
    supported_efforts: ["max", "high", "medium", "low", "none"],
    mandatory: false,
    effort_aliases: { xhigh: "max", minimal: "low" },
  },
};

// Neuralwatt tracking alias: the current cheap, fast model, today DeepSeek
// V4.1 Flash. Same moving-alias caveat as NW_LARGE.
const NW_FLASH: NeuralwattModelFamily = {
  cost: { input: 0.15, output: 0.6, cacheRead: 0.015 },
  vision: true,
  reasoningMetadata: {
    supported_efforts: ["max", "xhigh", "high", "low", "none"],
    mandatory: false,
    effort_aliases: { medium: "high", minimal: "low" },
  },
};

// Neuralwatt tracking alias: the current small model, today Qwen4 35B. Same
// moving-alias caveat as NW_LARGE; snapshots the pointed-at model's contract.
const NW_SMALL: NeuralwattModelFamily = {
  cost: { input: 0.06, output: 0.36, cacheRead: 0.003 },
  vision: true,
  reasoningMetadata: {
    supported_efforts: ["xhigh", "high", "low", "none"],
    mandatory: false,
    effort_aliases: { max: "xhigh", medium: "high", minimal: "low" },
  },
};

// Qwen. Qwen4 35B is a 35B MoE (3B active) with 1M context. Efforts top out
// at `xhigh` (no `max`); `medium` is aliased to `high` upstream but is not a
// native effort.
const QWEN_4_35B: NeuralwattModelFamily = {
  cost: { input: 0.06, output: 0.36, cacheRead: 0.003 },
  vision: true,
  reasoningMetadata: {
    supported_efforts: ["xhigh", "high", "low", "none"],
    mandatory: false,
    effort_aliases: { max: "xhigh", medium: "high", minimal: "low" },
  },
};

// Qwen. Qwen3.6 35B only advertises `high` and `none`.
const QWEN_3_6_35B: NeuralwattModelFamily = {
  cost: { input: 0.29, output: 1.15, cacheRead: 0.029 },
  vision: true,
  reasoningMetadata: {
    supported_efforts: ["high", "none"],
    mandatory: false,
    effort_aliases: {
      max: "high",
      xhigh: "high",
      medium: "high",
      low: "high",
      minimal: "high",
    },
  },
};

// Qwen. Qwen 3.8 27B tops out at `xhigh` (its default) and also supports
// `medium`, `low`, and `none`; there is no `max` effort. Reasoning is on by
// default but can be disabled.
const QWEN_3_8_27B: NeuralwattModelFamily = {
  cost: { input: 0.45, output: 3.2, cacheRead: 0.25 },
  vision: true,
  reasoningMetadata: {
    supported_efforts: ["xhigh", "medium", "low", "none"],
    mandatory: false,
    effort_aliases: { max: "xhigh", high: "xhigh", minimal: "low" },
  },
};

const FAMILIES: [NeuralwattModelFamily, NeuralwattVariantSpec[]][] = [
  [
    DEEPSEEK_V4_1_FLASH,
    [
      {
        id: "deepseek-v4.1-flash",
        name: "DeepSeek V4.1 Flash",
        contextWindow: 1048560,
        maxOutputTokens: 393216,
        reasoning: true,
      },
      {
        id: "deepseek-v4.1-flash-flex",
        name: "DeepSeek V4.1 Flash (flex)",
        contextWindow: 1048560,
        maxOutputTokens: 393216,
        reasoning: true,
        costMultiplier: 0.65,
      },
      {
        // 1017 snapshot weights behind the kestrel-1 loop-depth alias; not a
        // routable main id.
        id: "deepseek-ai/DeepSeek-V4.1-Flash-kestrel-1017",
        name: "DeepSeek V4.1 Flash 1017 (kestrel-1)",
        contextWindow: 1048560,
        maxOutputTokens: 393216,
        reasoning: true,
      },
      {
        id: "deepseek-v4.1-flash-speed",
        name: "DeepSeek V4.1 Flash (Speed)",
        contextWindow: 1048560,
        maxOutputTokens: 393216,
        reasoning: true,
      },
    ],
  ],
  [
    GEMMA_4,
    [
      {
        id: "gemma-4-31b",
        name: "Gemma 4 31B",
        contextWindow: 262128,
        maxOutputTokens: 16384,
        reasoning: true,
      },
    ],
  ],
  [
    GLM_5_3,
    [
      {
        id: "glm-5.3",
        name: "GLM 5.3",
        contextWindow: 1048560,
        maxOutputTokens: null,
        reasoning: true,
      },
      {
        id: "glm-5.3-flex",
        name: "GLM 5.3 (flex)",
        contextWindow: 1048560,
        maxOutputTokens: null,
        reasoning: true,
        costMultiplier: 0.65,
      },
    ],
  ],
  [
    GLM_5_3_FLASH,
    [
      {
        id: "glm-5.3-flash",
        name: "GLM-5.3 Flash",
        contextWindow: 1048560,
        maxOutputTokens: null,
        reasoning: true,
      },
      {
        id: "glm-5.3-flash-flex",
        name: "GLM-5.3 Flash (flex)",
        contextWindow: 1048560,
        maxOutputTokens: null,
        reasoning: true,
        costMultiplier: 0.65,
      },
    ],
  ],
  [
    KIMI_K3_1_PRO,
    [
      {
        id: "kimi-k3.1-pro",
        name: "Kimi K3.1 Pro",
        contextWindow: 1048560,
        maxOutputTokens: null,
        reasoning: true,
      },
      {
        id: "kimi-k3.1-pro-flex",
        name: "Kimi K3.1 Pro (flex)",
        contextWindow: 1048560,
        maxOutputTokens: null,
        reasoning: true,
        costMultiplier: 0.65,
      },
    ],
  ],
  [
    MIMO_V2_6_PRO,
    [
      {
        id: "mimo-v2.6-pro",
        name: "MiMo-V2.6-Pro",
        contextWindow: 1048560,
        maxOutputTokens: 393216,
        reasoning: true,
      },
      {
        id: "mimo-v2.6-pro-flex",
        name: "MiMo-V2.6-Pro (flex)",
        contextWindow: 1048560,
        maxOutputTokens: 393216,
        reasoning: true,
        costMultiplier: 0.65,
      },
    ],
  ],
  [
    NW_LARGE,
    [
      {
        id: "nw-large",
        name: "Neuralwatt Large",
        contextWindow: 1048560,
        maxOutputTokens: null,
        reasoning: true,
      },
      {
        id: "nw-large-flex",
        name: "Neuralwatt Large (flex)",
        contextWindow: 1048560,
        maxOutputTokens: null,
        reasoning: true,
        costMultiplier: 0.65,
      },
    ],
  ],
  [
    NW_FLASH,
    [
      {
        id: "nw-flash",
        name: "Neuralwatt Flash",
        contextWindow: 1048560,
        maxOutputTokens: 393216,
        reasoning: true,
      },
      {
        id: "nw-flash-flex",
        name: "Neuralwatt Flash (flex)",
        contextWindow: 1048560,
        maxOutputTokens: 393216,
        reasoning: true,
        costMultiplier: 0.65,
      },
    ],
  ],
  [
    QWEN_4_35B,
    [
      {
        id: "qwen4-35b",
        name: "Qwen4 35B",
        contextWindow: 1048560,
        maxOutputTokens: 262144,
        reasoning: true,
      },
      {
        id: "qwen4-35b-flex",
        name: "Qwen4 35B (flex)",
        contextWindow: 1048560,
        maxOutputTokens: 262144,
        reasoning: true,
        costMultiplier: 0.65,
      },
    ],
  ],
  [
    NW_SMALL,
    [
      {
        id: "nw-small",
        name: "Neuralwatt Small",
        contextWindow: 1048560,
        maxOutputTokens: 262144,
        reasoning: true,
      },
      {
        id: "nw-small-flex",
        name: "Neuralwatt Small (flex)",
        contextWindow: 1048560,
        maxOutputTokens: 262144,
        reasoning: true,
        costMultiplier: 0.65,
      },
    ],
  ],
  [
    QWEN_3_6_35B,
    [
      {
        id: "qwen3.6-35b",
        name: "Qwen3.6 35B",
        contextWindow: 262128,
        maxOutputTokens: 131072,
        reasoning: true,
      },
      {
        id: "qwen3.6-35b-fast",
        name: "Qwen3.6 35B Fast",
        contextWindow: 262128,
        maxOutputTokens: 131072,
        reasoning: false,
      },
      {
        id: "qwen3.6-35b-flex",
        name: "Qwen3.6 35B (flex)",
        contextWindow: 262128,
        maxOutputTokens: 131072,
        reasoning: true,
        costMultiplier: 0.65,
      },
    ],
  ],
  [
    QWEN_3_8_27B,
    [
      {
        id: "qwen-3.8-27b",
        name: "Qwen 3.8 27B",
        contextWindow: 262128,
        maxOutputTokens: 131072,
        reasoning: true,
      },
      {
        id: "qwen-3.8-27b-flex",
        name: "Qwen 3.8 27B (flex)",
        contextWindow: 262128,
        maxOutputTokens: 131072,
        reasoning: true,
        costMultiplier: 0.65,
      },
    ],
  ],
];

// `-flex` variants are the Flex tier: same model, context window, output cap,
// and prompt cache as the standard variant, admitted on spare capacity. The
// API lists them at discounted prices; the fallback mirrors that with
// `costMultiplier: 0.65` per variant.
// https://docs.neuralwatt.com/guides/flex-tier.md

export const NEURALWATT_MODELS: ProviderChatModelConfig[] = FAMILIES.flatMap(
  ([family, variants]) => buildNeuralwattFamily(family, variants),
);

// System One classifier models (`metadata.capabilities.task === "decision"`).
// Served on POST /v1/systemone; no reasoning, compat, or output tokens.
export const NEURALWATT_CLASSIFIERS: NeuralwattClassifierModel[] = [
  {
    type: "classifier",
    api: NEURALWATT_SYSTEM_ONE_API,
    id: "bison-1",
    name: "bison-1",
    input: ["text", "image"],
    cost: { input: 0.18, output: 0, cacheRead: 0.018, cacheWrite: 0 },
    contextWindow: 65521,
  },
  {
    type: "classifier",
    api: NEURALWATT_SYSTEM_ONE_API,
    id: "mammoth-1",
    name: "mammoth-1",
    input: ["text"],
    cost: { input: 0.18, output: 0, cacheRead: 0.018, cacheWrite: 0 },
    contextWindow: 32753,
  },
  {
    type: "classifier",
    api: NEURALWATT_SYSTEM_ONE_API,
    id: "nw-decision",
    name: "Neuralwatt Decision",
    input: ["text"],
    cost: { input: 0.18, output: 0, cacheRead: 0.018, cacheWrite: 0 },
    contextWindow: 32753,
  },
];
