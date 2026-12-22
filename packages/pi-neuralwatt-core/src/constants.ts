export const NEURALWATT_PROVIDER_ID = "neuralwatt";
export const NEURALWATT_BASE_URL = "https://api.neuralwatt.com/v1";
export const NEURALWATT_API_KEY_ENV = "NEURALWATT_API_KEY";
export const NEURALWATT_REQUEST_HEADERS = {
  Referer: "https://pi.dev",
  "X-Title": "npm:@aliou/pi-neuralwatt",
};
export const NEURALWATT_TOOLS_OPT_OUT_HEADER = "X-NW-Tools-Opt-Out";

export type NeuralwattApi = "openai-completions" | "anthropic-messages";
