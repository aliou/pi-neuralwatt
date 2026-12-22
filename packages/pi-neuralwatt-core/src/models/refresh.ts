import type { NeuralwattApiModel } from "@aliou/neuralwatt-client";
import type {
  AnyModel,
  ModelsStoreEntry,
  RefreshModelsContext,
} from "@earendil-works/pi-ai";
import type {
  buildNeuralwattProviderModels,
  buildNeuralwattProviderModelsFromApi,
  buildNeuralwattProviderModelsFromStore,
  NeuralwattModel,
} from "./catalog";

export const MODEL_STORE_TTL_MS = 4 * 60 * 60 * 1000;

/**
 * Scope a store entry applies to. The public catalog is a subset of any
 * key-scoped catalog (preview, grant-gated, private models), so an entry
 * stamped "public" must not shadow a keyed refresh — and a key-scoped entry
 * must not be replayed for an anonymous user. Matches the anonymous-key
 * convention in the Neuralwatt client (authHeaders). The base URL is part
 * of the key because a gateway can serve a different catalog than upstream.
 */
const CATALOG_SCOPE_VERSION = "v2";
type CatalogScope = "public" | "key";

type ScopedModelsStoreEntry = ModelsStoreEntry & { catalogKey?: string };

function catalogScope(apiKey: string | undefined): CatalogScope {
  return apiKey !== undefined && apiKey !== "" && apiKey !== "-"
    ? "key"
    : "public";
}

function catalogKey(scope: CatalogScope, baseUrl: string): string {
  return `${scope} ${CATALOG_SCOPE_VERSION} ${baseUrl}`;
}

function catalogKeyMatches(
  entry: ScopedModelsStoreEntry | undefined,
  scope: CatalogScope,
  baseUrl: string,
): boolean {
  return entry !== undefined && entry.catalogKey === catalogKey(scope, baseUrl);
}

export type FetchNeuralwattApiModels = (
  apiKey: string | undefined,
  signal?: AbortSignal,
) => Promise<readonly NeuralwattApiModel[]>;

function asStoredChatModels(models: readonly AnyModel[]): NeuralwattModel[] {
  return models as unknown as NeuralwattModel[];
}

function isFreshStoreEntry(
  entry: Readonly<ModelsStoreEntry> | undefined,
): entry is ModelsStoreEntry {
  if (!entry) return false;
  const checkedAt = entry.checkedAt ?? Date.now();
  return Date.now() - checkedAt < MODEL_STORE_TTL_MS;
}

function isUsableStoreEntry(
  entry: Readonly<ModelsStoreEntry> | undefined,
  scope: CatalogScope,
  baseUrl: string,
): entry is ModelsStoreEntry {
  return isFreshStoreEntry(entry) && catalogKeyMatches(entry, scope, baseUrl);
}

export function createNeuralwattRefreshModels(
  staticModels: ReturnType<typeof buildNeuralwattProviderModels>,
  fetchApiModels: FetchNeuralwattApiModels,
  buildFromApi: typeof buildNeuralwattProviderModelsFromApi,
  buildFromStore: typeof buildNeuralwattProviderModelsFromStore,
  baseUrl: string | (() => string),
) {
  return async (context: RefreshModelsContext): Promise<NeuralwattModel[]> => {
    context.signal.throwIfAborted();
    const resolvedBaseUrl = typeof baseUrl === "function" ? baseUrl() : baseUrl;
    const fallback = buildFromStore(staticModels);
    try {
      const apiKey =
        context.credential?.type === "api_key"
          ? context.credential.key
          : undefined;
      const scope = catalogScope(apiKey);
      const stored = context.stored as ScopedModelsStoreEntry | undefined;
      if (!context.allowNetwork) {
        return stored !== undefined &&
          catalogKeyMatches(stored, scope, resolvedBaseUrl)
          ? buildFromStore(asStoredChatModels(stored.models))
          : fallback;
      }
      if (
        !context.force &&
        isUsableStoreEntry(stored, scope, resolvedBaseUrl)
      ) {
        return buildFromStore(asStoredChatModels(stored.models));
      }
      const apiModels = await fetchApiModels(apiKey, context.signal);
      context.signal.throwIfAborted();
      const models = buildFromApi(apiModels);
      const entry: ScopedModelsStoreEntry = {
        models: models as unknown as ModelsStoreEntry["models"],
        checkedAt: Date.now(),
        catalogKey: catalogKey(scope, resolvedBaseUrl),
      };
      await context.publish({ persist: entry }).catch(() => undefined);
      context.signal.throwIfAborted();
      return models;
    } catch (error) {
      if (
        context.signal.aborted ||
        (error instanceof Error && error.name === "AbortError")
      ) {
        throw error;
      }
      return fallback;
    }
  };
}
