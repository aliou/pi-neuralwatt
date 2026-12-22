import type {
  ClassifierAnswer,
  ClassifierApi,
  ClassifierContext,
  ClassifierFunction,
  ClassifierModel,
  ClassifierOptions,
  ClassifierResult,
  calculateCost,
} from "@earendil-works/pi-ai";
import type { ValidationError } from "@earendil-works/pi-schema";
import {
  compile,
  int,
  lit,
  map,
  num,
  obj,
  opt,
  type Static,
  str,
  union,
} from "@earendil-works/pi-schema";
import {
  NEURALWATT_BASE_URL,
  NEURALWATT_PROVIDER_ID,
  NEURALWATT_REQUEST_HEADERS,
} from "../constants";
import {
  NEURALWATT_SYSTEM_ONE_API,
  type NeuralwattClassifierModel,
} from "../models/build";

const UsageSchema = obj({
  input_tokens: int({ minimum: 0 }),
  output_tokens: int({ minimum: 0 }),
});
const AnswerSchemas = {
  choice: obj(
    {
      type: lit("choice"),
      choice: str(),
      probabilities: map(num()),
      confidence: num(),
    },
    { open: true },
  ),
  score: obj(
    { type: lit("score"), score: num(), confidence: num() },
    { open: true },
  ),
  bool: obj({ type: lit("noul"), noul: num() }, { open: true }),
};
const AnswerSchema = union(Object.values(AnswerSchemas));
const ErrorSchema = union([
  obj(
    {
      error: obj({ message: str(), type: str(), code: str() }, { open: true }),
    },
    { open: true },
  ),
  obj({ detail: str() }, { open: true }),
]);
const ResponseSchema = obj(
  { answers: map(AnswerSchema), usage: opt(UsageSchema) },
  { open: true },
);

function responseValidator(context: ClassifierContext) {
  return compile(
    obj(
      {
        answers: obj(
          Object.fromEntries(
            Object.entries(context.questions).map(([id, question]) => [
              id,
              AnswerSchemas[question.type],
            ]),
          ),
          { open: true },
        ),
        usage: opt(UsageSchema),
      },
      { open: true },
    ),
  );
}

const usageValidator = compile(UsageSchema);
const errorValidator = compile(ErrorSchema);

type SystemOneResponse = Static<typeof ResponseSchema>;

class InvalidSystemOneResponseError extends Error {
  readonly body: unknown;

  constructor(body: unknown, errors: ValidationError[]) {
    super(errors.map(({ path, message }) => `${path}: ${message}`).join("; "));
    this.name = "InvalidSystemOneResponseError";
    this.body = body;
  }
}

function mapAnswer(
  value: SystemOneResponse["answers"][string],
): ClassifierAnswer {
  if (value.type === "noul") return { type: "bool", probability: value.noul };
  if (value.type === "score")
    return { type: "score", score: value.score, confidence: value.confidence };
  return {
    type: "choice",
    choice: value.choice,
    probabilities: value.probabilities,
    confidence: value.confidence,
  };
}

export type CostCalculator = typeof calculateCost;

function mapUsage(
  calculateCost: CostCalculator,
  model: ClassifierModel<ClassifierApi>,
  value: SystemOneResponse["usage"],
): ClassifierResult["usage"] {
  if (!value) return undefined;
  const { input_tokens: input, output_tokens: output } = value;
  const usage = {
    input,
    output,
    cacheRead: 0,
    cacheWrite: 0,
    totalTokens: input + output,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
  };
  calculateCost(model, usage);
  return usage;
}

function billedUsageOnInvalidResponse(
  calculateCost: CostCalculator,
  model: ClassifierModel<ClassifierApi>,
  body: unknown,
) {
  const usage = (body as { usage?: unknown } | null)?.usage;
  return usageValidator.check(usage)
    ? mapUsage(calculateCost, model, usage)
    : undefined;
}

function formatRequest(
  model: ClassifierModel<ClassifierApi>,
  context: ClassifierContext,
) {
  return {
    model: model.id,
    state: context.state,
    questions: Object.fromEntries(
      Object.entries(context.questions).map(([id, question]) => [
        id,
        question.type === "bool" ? { ...question, type: "noul" } : question,
      ]),
    ),
  };
}

function requestHeaders(
  model: ClassifierModel<ClassifierApi>,
  options: ClassifierOptions,
) {
  const headers = new Headers({
    authorization: `Bearer ${options.apiKey || "-"}`,
    "content-type": "application/json",
  });
  const overrides = [model.headers, options.headers].flatMap((source) =>
    Object.entries(source ?? {}),
  );
  for (const [name, value] of overrides) {
    if (value === null) headers.delete(name);
    else headers.set(name, value);
  }
  return Object.fromEntries(headers);
}

function requestSignal({ signal, timeoutMs }: ClassifierOptions) {
  if (timeoutMs === undefined) return signal;
  const timeout = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

async function request(
  model: ClassifierModel<ClassifierApi>,
  context: ClassifierContext,
  options: ClassifierOptions,
) {
  if (model.api !== NEURALWATT_SYSTEM_ONE_API) {
    throw new Error(`Unsupported classifier API: ${model.api}`);
  }

  if (context.images?.length) {
    throw new Error("Neuralwatt classifier does not support image input");
  }

  options.signal?.throwIfAborted();

  const rawPayload = formatRequest(model, context);
  const formattedPayload = await options.onPayload?.(rawPayload, model);
  const payload = formattedPayload ?? rawPayload;

  const url = new URL("systemone", `${model.baseUrl.replace(/\/+$/u, "")}/`);

  const requestFetch = options.fetch ?? globalThis.fetch;

  const response = await requestFetch(url, {
    method: "POST",
    headers: requestHeaders(model, options),
    body: JSON.stringify(payload),
    signal: requestSignal(options),
  });

  await options.onResponse?.(
    { status: response.status, headers: Object.fromEntries(response.headers) },
    model,
  );

  const body: unknown = await response.json();
  if (!response.ok) {
    if (!errorValidator.check(body)) {
      throw new InvalidSystemOneResponseError(
        body,
        errorValidator.errors(body),
      );
    }
    const message = "error" in body ? body.error.message : body.detail;
    throw new Error(
      `Neuralwatt System One API returned ${response.status}: ${message}`,
    );
  }

  const validator = responseValidator(context);
  if (!validator.check(body)) {
    throw new InvalidSystemOneResponseError(body, validator.errors(body));
  }
  return body as SystemOneResponse;
}

export function createClassifier(
  calculateCost: CostCalculator,
): ClassifierFunction {
  return async (model, context, options = {}) => {
    const result: ClassifierResult = {
      api: model.api,
      provider: model.provider,
      model: model.id,
      answers: {},
      stopReason: "stop",
      timestamp: Date.now(),
    };
    try {
      const body = await request(model, context, options);
      result.usage = mapUsage(calculateCost, model, body.usage);
      result.answers = Object.fromEntries(
        Object.keys(context.questions).map((id) => [
          id,
          mapAnswer(body.answers[id]),
        ]),
      );
    } catch (error) {
      result.stopReason = options.signal?.aborted ? "aborted" : "error";
      if (error instanceof InvalidSystemOneResponseError) {
        result.usage = billedUsageOnInvalidResponse(
          calculateCost,
          model,
          error.body,
        );
        result.errorMessage = error.message;
        return result;
      }
      result.errorMessage =
        error instanceof Error ? error.message : String(error);
    }
    return result;
  };
}

export function stampClassifierModels(
  models: NeuralwattClassifierModel[],
  baseUrl: string = NEURALWATT_BASE_URL,
): ClassifierModel<ClassifierApi>[] {
  return models.map((model) => ({
    ...model,
    api: NEURALWATT_SYSTEM_ONE_API,
    provider: NEURALWATT_PROVIDER_ID,
    baseUrl: model.baseUrl ?? baseUrl,
    headers: NEURALWATT_REQUEST_HEADERS,
  }));
}
