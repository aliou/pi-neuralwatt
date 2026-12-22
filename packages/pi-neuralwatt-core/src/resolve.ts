import { NEURALWATT_BASE_URL } from "./constants";

export function resolveApiBaseUrl(value: string | undefined): string {
  const trimmed = value?.trim().replace(/\/+$/u, "");
  if (!trimmed) {
    return NEURALWATT_BASE_URL;
  }
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return NEURALWATT_BASE_URL;
    }
  } catch {
    return NEURALWATT_BASE_URL;
  }
  return trimmed;
}
