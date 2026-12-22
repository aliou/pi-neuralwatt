export const FLEX_MODEL_SUFFIX = "-flex";

export function isFlexModelId(modelId: string): boolean {
  return modelId.endsWith(FLEX_MODEL_SUFFIX);
}

export function flexVariantId(modelId: string, enabled?: boolean): string {
  const turnOn = enabled ?? !isFlexModelId(modelId);
  if (turnOn) {
    return isFlexModelId(modelId) ? modelId : `${modelId}${FLEX_MODEL_SUFFIX}`;
  }
  return isFlexModelId(modelId)
    ? modelId.slice(0, -FLEX_MODEL_SUFFIX.length)
    : modelId;
}
