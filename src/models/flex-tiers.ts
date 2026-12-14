import type { TranscriptContext } from "@earendil-works/pi-ai";
import type { NeuralwattCompiledModel } from "./build";

export const FLEX_50_TIMEOUT_MS = 61 * 60 * 1000;

const NAMED_FLEX_TIERS = [
  { tier: "flex-10", multiplier: 0.9 },
  { tier: "flex-35", multiplier: 0.65 },
  { tier: "flex-50", multiplier: 0.5 },
] as const;

export type NamedFlexTier = (typeof NAMED_FLEX_TIERS)[number]["tier"];

export function isNamedFlexTier(value: string): value is NamedFlexTier {
  return NAMED_FLEX_TIERS.some(({ tier }) => tier === value);
}

export function parseNamedFlexTier(
  modelId: string,
): { baseId: string; tier: NamedFlexTier } | undefined {
  const match = /^(.*)-flex-(10|35|50)$/.exec(modelId);
  if (!match) return undefined;
  return {
    baseId: match[1],
    tier: `flex-${match[2]}` as NamedFlexTier,
  };
}

export function withNamedFlexTiers(
  models: readonly NeuralwattCompiledModel[],
): NeuralwattCompiledModel[] {
  const ids = new Set(models.map((model) => model.id));
  const synthesized: NeuralwattCompiledModel[] = [];

  for (const model of models) {
    if (model.id.endsWith("-flex") || parseNamedFlexTier(model.id)) continue;
    if (!ids.has(`${model.id}-flex`)) continue;

    for (const { tier, multiplier } of NAMED_FLEX_TIERS) {
      const id = `${model.id}-${tier}`;
      if (ids.has(id)) continue;
      const scale = (value: number) => Number((value * multiplier).toFixed(6));
      synthesized.push({
        ...model,
        id,
        name: `${model.name} (${tier})`,
        cost: {
          input: scale(model.cost.input),
          output: scale(model.cost.output),
          cacheRead: scale(model.cost.cacheRead),
          cacheWrite: scale(model.cost.cacheWrite),
        },
        thinkingLevelMap: model.thinkingLevelMap
          ? { ...model.thinkingLevelMap }
          : undefined,
      });
      ids.add(id);
    }
  }

  return [...models, ...synthesized];
}

function equivalentModelIds(left: string, right: string): boolean {
  if (left === right) return true;
  const leftTier = parseNamedFlexTier(left);
  const rightTier = parseNamedFlexTier(right);
  if (!leftTier && !rightTier) return false;
  const unqualify = (id: string) =>
    id.startsWith("neuralwatt/") ? id.slice("neuralwatt/".length) : id;
  return (
    unqualify(leftTier?.baseId ?? left) ===
    unqualify(rightTier?.baseId ?? right)
  );
}

export function preserveNamedFlexReasoning(
  context: TranscriptContext,
  model: { id: string; provider: string; api: string },
): TranscriptContext {
  let changed = false;
  const messages = context.messages.map((message) => {
    if (
      message.role !== "assistant" ||
      message.provider !== model.provider ||
      message.api !== model.api ||
      !equivalentModelIds(message.model, model.id)
    ) {
      return message;
    }
    if (message.model === model.id) return message;
    changed = true;
    return { ...message, model: model.id };
  });
  return changed ? { ...context, messages } : context;
}
