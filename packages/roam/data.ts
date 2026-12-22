import {
	BACKGROUND_CONTEXT,
	type Context,
	type FacetHost,
	type PiRoamPrincipal,
	PluginError,
} from "@earendil-works/pi-roam/v1";
import type { EpochMs } from "@earendil-works/pi-roam/v1";
import type { ModelInfo, ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { modelRows } from "@earendil-works/pi-roam/v1/server/providers";
import { Secrets, withSecret } from "@earendil-works/pi-roam/v1/server/secrets";
import {
	buildNeuralwattProviderModels,
	buildNeuralwattProviderModelsFromApi,
	fetchNeuralwattModels,
	NEURALWATT_BASE_URL,
	type NeuralwattModel,
} from "./dist/core.js";
import {
	type CatalogState,
	DEFAULT_SETTINGS,
	type NeuralwattModelDefinition,
	NEURALWATT_PROVIDER_TYPE,
	type Settings,
	type TypedDefinition,
} from "./contract.ts";
import { messages } from "./messages.ts";
import { neuralwattPlugin } from "./plugin.ts";
import { EMPTY_REFRESHED, EMPTY_ROW, NeuralwattData, NeuralwattStore, type Refreshed, type Row } from "./store.ts";

const decoder = new TextDecoder();

export function serveNeuralwattData(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(NeuralwattData, ({ thing }, object) => {
		const store = object.get(NeuralwattStore, {});
		const secrets = object.get(Secrets, {});

		const settingsValue = object.writable<Settings>(DEFAULT_SETTINGS);
		const token = object.writable("");
		const defs = object.writable<readonly NeuralwattModelDefinition[]>([]);
		const refreshed = object.writable<Refreshed>(EMPTY_REFRESHED);
		const failed = object.writable(false);
		const settings = object.derive([settingsValue], ([value]): Settings => ({ ...value }));

		const persist = async (ctx: Context): Promise<void> => {
			const row: Row = {
				...EMPTY_ROW,
				thing,
				token: token.value,
				settings: { ...settingsValue.value },
				models: defs.value.map((def) => ({ ...def })),
				refreshedAt: refreshed.value,
				error: failed.value ? "catalog" : "",
			};
			await store.put({ row }, ctx);
		};

		const readKey = async (ctx: Context): Promise<string | undefined> => {
			if (token.value === "") return undefined;
			return withSecret(
				secrets,
				{ thing, token: token.value },
				(bytes) => {
					const credential = JSON.parse(decoder.decode(bytes)) as { key?: string };
					return credential.key;
				},
				ctx,
			);
		};

		const refresh = async (ctx: Context): Promise<boolean> => {
			const key = await readKey(ctx);
			const result = await fetchNeuralwattModels(key, effectiveBaseUrl(settingsValue.value), ctx.abortSignal);
			if (result.success) {
				defs.set(definitionsOf(buildNeuralwattProviderModelsFromApi(result.data), settingsValue.value));
				refreshed.set({ kind: "refreshed", at: Date.now() as never });
				failed.set(false);
			} else if (defs.value.length === 0) {
				defs.set(definitionsOf(buildNeuralwattProviderModels(), settingsValue.value));
				refreshed.set(EMPTY_REFRESHED);
				failed.set(false);
			} else {
				failed.set(true);
			}
			await persist(ctx);
			return result.success;
		};

		object.open(
			async (ctx) => {
				const row = await store.row({ thing }, ctx);
				settingsValue.set(row === null ? { ...DEFAULT_SETTINGS } : row.settings);
				token.set(row === null ? "" : row.token);
				defs.set(row === null ? [] : (row.models as NeuralwattModelDefinition[]));
				refreshed.set(row === null ? EMPTY_REFRESHED : row.refreshedAt);
				failed.set(row !== null && row.error !== "");
				await refresh(BACKGROUND_CONTEXT);
			},
			() => {},
		);

		const summaries = object.derive([defs], ([all]): ModelInfo[] => chatRows(all).sort(byRow));

		return {
			settings,
			signedIn: object.derive([token], ([value]) => value !== ""),
			rows: modelRows(object, summaries),
			refreshedAt: object.derive([refreshed], ([value]) => value),
			catalog: object.derive(
				[failed],
				([why]): CatalogState => (why ? { kind: "failed", details: "" } : { kind: "listed" }),
			),
			definition: async ({ model }: { readonly model: string }, ctx) => {
				const found = defs.value.find((def) => def.id === model);
				if (found !== undefined) return found;
				await refresh(ctx);
				return defs.value.find((def) => def.id === model) ?? null;
			},
			typed: async () => typedRows(defs.value).sort(byTyped),
			auth: async (_args, ctx) => {
				const key = await readKey(ctx);
				if (key === undefined || key === "") throw needsSignIn();
				return { apiKey: key };
			},
			refresh: async (_args, ctx) => {
				if (!(await refresh(ctx))) throw refreshFailed();
				return null;
			},
			setSettings: async ({ settings: next }: { readonly settings: Settings }, ctx) => {
				settingsValue.set(next);
				refreshed.set(EMPTY_REFRESHED);
				failed.set(false);
				await refresh(ctx);
				return null;
			},
			setToken: async ({ token: next }: { readonly token?: string }, ctx) => {
				token.set(next ?? "");
				refreshed.set(EMPTY_REFRESHED);
				failed.set(false);
				await refresh(ctx);
				return null;
			},
		};
	});
}

function effectiveBaseUrl(settings: Settings): string {
	return settings.baseUrl ?? NEURALWATT_BASE_URL;
}

type Compiled = NeuralwattModel & { reasoningContract?: unknown };

function definitionsOf(models: readonly NeuralwattModel[], settings: Settings): NeuralwattModelDefinition[] {
	const baseUrl = effectiveBaseUrl(settings);
	return models.map((model) => {
		const { reasoningContract: _stripped, ...rest } = model as Compiled;
		return {
			...rest,
			...(model.type === "classifier" ? {} : { api: settings.api }),
			provider: NEURALWATT_PROVIDER_TYPE,
			baseUrl,
		} as unknown as NeuralwattModelDefinition;
	});
}

function chatRows(all: readonly NeuralwattModelDefinition[]): ModelInfo[] {
	return all
		.filter((def) => def.type !== "classifier")
		.map(summaryOf)
		.filter((row): row is ModelInfo => row !== undefined);
}

function summaryOf(def: NeuralwattModelDefinition): ModelInfo | undefined {
	const cost = def.cost as { input?: number; output?: number; cacheRead?: number } | undefined;
	if (typeof def.contextWindow !== "number" || cost === undefined) return undefined;
	return {
		model: def.id,
		name: String(def.name),
		reasoning: def.reasoning === true,
		contextWindow: def.contextWindow,
		cost: {
			input: cost.input ?? 0,
			output: cost.output ?? 0,
			cacheRead: cost.cacheRead ?? 0,
			cacheWrite: 0,
		},
	};
}

function typedRows(all: readonly NeuralwattModelDefinition[]): TypedDefinition[] {
	return all
		.filter((def) => def.type === "classifier")
		.map((def) => ({
			type: "classifier" as const,
			model: def.id,
			name: String(def.name),
			input: Array.isArray(def.input) ? def.input.map(String) : ["text"],
		}))
		.sort(byTyped);
}

function byRow(a: ModelInfo, b: ModelInfo): number {
	const byName = a.name.localeCompare(b.name);
	return byName !== 0 ? byName : a.model.localeCompare(b.model);
}

function byTyped(a: TypedDefinition, b: TypedDefinition): number {
	const byName = a.name.localeCompare(b.name);
	return byName !== 0 ? byName : a.model.localeCompare(b.model);
}

export function needsSignIn(): PluginError {
	return new PluginError(neuralwattPlugin.id("sign-in-again"), "neuralwatt: the provider needs a sign-in", {
		message: messages.message("signInAgain"),
	});
}

function refreshFailed(): PluginError {
	return new PluginError(neuralwattPlugin.id("refresh-failed"), "neuralwatt: the model list could not be refreshed", {
		message: messages.message("refreshFailed"),
	});
}
