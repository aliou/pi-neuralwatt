import { defineFacet, invalid, type JsonValue, PluginError, ThingId, type PersonId } from "@earendil-works/pi-roam/v1";
import { DEFAULT_PROMPT_CACHE, PromptCache } from "@earendil-works/pi-roam/v1/providers";
import { flowOf } from "@earendil-works/pi-roam/v1/auth";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { CredentialFlows, saveSignInCredential } from "@earendil-works/pi-roam/v1/server/auth";
import { ModelDefinitions, setPromptCache } from "@earendil-works/pi-roam/v1/server/providers";
import { Secrets } from "@earendil-works/pi-roam/v1/server/secrets";
import { fetchNeuralwattModels, fetchQuotas, NEURALWATT_BASE_URL } from "./dist/core.js";
import {
	DEFAULT_SETTINGS,
	type NeuralwattPluginApi,
	NEURALWATT_PROVIDER_TYPE,
	NeuralwattProviderKind,
	type Settings,
} from "./contract.ts";
import { serveNeuralwattData } from "./data.ts";
import { neuralwattFlow } from "./flow.ts";
import { messages } from "./messages.ts";
import { neuralwattPlugin } from "./plugin.ts";
import { type Row, Rows, NeuralwattData, NeuralwattStore } from "./store.ts";

const PromptCacheValue = neuralwattPlugin.thingValue(NeuralwattProviderKind, "prompt-cache", {
	version: 1,
	schema: PromptCache,
	empty: DEFAULT_PROMPT_CACHE,
});

export default defineFacet((host, self) => {
	serveNeuralwattData(host);
	host.serve(NeuralwattStore, (_params, object) => {
		const rows = object.table(Rows);
		return {
			put: async ({ row }: { readonly row: Row }, ctx) => {
				await object.tx((tx) => {
					tx.put(rows, row as never);
					return null;
				}, ctx);
				return null;
			},
			row: async ({ thing }: { readonly thing: ThingId }, ctx) =>
				((await object.tx(async (tx) => tx.get(rows, { thing }), ctx)) ?? null) as Row | null,
			remove: async ({ thing }: { readonly thing: ThingId }, ctx) => {
				await object.tx((tx) => {
					tx.delete(rows, { thing });
					return null;
				}, ctx);
				return null;
			},
		};
	});
	const flow = flowOf(NeuralwattProviderKind);

	thingServer(host, NeuralwattProviderKind, {
		values: [PromptCacheValue],
		implement: ({ thing, caller, self: object }) => {
			const data = object.get(NeuralwattData, { thing });
			const promptCache = PromptCacheValue.at(object, thing);
			const person = (): PersonId => {
				if (caller.kind !== "person" || caller.person === undefined) {
					throw invalid("args", "neuralwatt: a person signs in");
				}
				return caller.person;
			};
			return {
				info: object.derive([data.signedIn, data.catalog], ([signedIn, catalog]) => ({
					providerType: NEURALWATT_PROVIDER_TYPE,
					providerName: "Neuralwatt",
					method: "api_key" as const,
					status: signedIn ? ("signedIn" as const) : ("signInAgain" as const),
					catalog:
						catalog.kind === "listed"
							? catalog
							: {
									kind: "failed" as const,
									message: messages.message("catalogFailed"),
									details: catalog.details,
								},
				})),
				models: object.list("models", data.rows).value,
				modelsRefreshedAt: data.refreshedAt,
				promptCache: promptCache.value,
				setPromptCache: (change, ctx) => setPromptCache(promptCache, change, ctx),
				settings: () => data.settings,
				setSettings: async (args, ctx) => {
					const baseUrl = args.baseUrl === null ? undefined : args.baseUrl;
					if (baseUrl !== undefined) await checkAddress(baseUrl, ctx);
					const next: Settings = {
						baseUrl,
						api: args.api ?? data.settings.value.api,
						attribution: args.attribution ?? data.settings.value.attribution,
						preferredFlexTier: args.preferredFlexTier ?? data.settings.value.preferredFlexTier,
					};
					await data.setSettings({ settings: next }, ctx);
					return data.settings.value;
				},
				authorize: async (_args, ctx) => {
					const { apiKey } = await data.auth({}, ctx);
					return { auth: { apiKey } };
				},
				signInAgain: async ({ attempt }, ctx) => {
					const { token } = await saveSignInCredential(
						{
							person: person(),
							attempt,
							flow,
							thing,
							binding: "unbound",
						},
						async (credential) => {
							const { key } = credential as { key: string };
							await checkKey(key, data.settings.value.baseUrl, ctx);
							return { value: credential, metadata: null };
						},
						ctx,
					);
					await data.setToken({ token }, ctx);
					return null;
				},
				refreshModels: async (_args, ctx) => {
					await data.refresh({}, ctx);
					return null;
				},
			};
		},
		making: async ({ thing, input, by }, ctx) => {
			if (by.kind !== "person" || by.person === undefined) {
				throw invalid("args", "neuralwatt: a person signs in to use Neuralwatt");
			}
			if (input.baseUrl !== undefined) await checkAddress(input.baseUrl, ctx);
			const settings: Settings = {
				baseUrl: input.baseUrl,
				api: input.api ?? DEFAULT_SETTINGS.api,
				attribution: input.attribution ?? DEFAULT_SETTINGS.attribution,
				preferredFlexTier: input.preferredFlexTier ?? DEFAULT_SETTINGS.preferredFlexTier,
			};
			const store = await ctx.get(NeuralwattStore, {});
			const existing = await store.row({ thing }, ctx);
			if (existing !== null && existing.token !== "") {
				await store.put(
					{
						row: {
							...existing,
							settings,
							models: [],
							refreshedAt: { kind: "never" },
							error: "",
						},
					},
					ctx,
				);
				return;
			}
			const { token } = await saveSignInCredential(
				{
					person: by.person,
					attempt: input.attempt,
					flow,
					thing,
					binding: "unbound",
				},
				async (credential) => {
					const { key } = credential as { key: string };
					await checkKey(key, settings.baseUrl, ctx);
					return { value: credential, metadata: null };
				},
				ctx,
			);
			await store.put(
				{
					row: {
						thing,
						token,
						settings,
						models: [],
						refreshedAt: { kind: "never" },
						error: "",
					},
				},
				ctx,
			);
		},
		deleted: async (thing, ctx) => {
			const store = await ctx.get(NeuralwattStore, {});
			const row = await store.row({ thing }, ctx);
			if (row !== null && row.token !== "") {
				const vault = await ctx.get(Secrets, {});
				await vault.remove({ thing, token: row.token }, ctx);
			}
			await store.remove({ thing }, ctx);
		},
	});

	self.contribute(CredentialFlows, [neuralwattFlow()]);
	self.contribute(ModelDefinitions, [
		{
			kind: NeuralwattProviderKind.name,
			definition: async (thing, model, ctx) => {
				const data = await ctx.get(NeuralwattData, { thing: thing as never });
				return (await data.definition({ model }, ctx)) as JsonValue | undefined;
			},
			typed: async (thing, ctx) => {
				const data = await ctx.get(NeuralwattData, { thing: thing as never });
				return (await data.typed({}, ctx)) as never;
			},
		},
	]);
});

async function checkKey(key: string, baseUrl: string | undefined, ctx: { abortSignal?: AbortSignal }): Promise<void> {
	const result = await fetchQuotas(key, baseUrl ?? NEURALWATT_BASE_URL, ctx.abortSignal ?? undefined);
	if (!result.success) {
		throw new PluginError(neuralwattPlugin.id("key-rejected"), "neuralwatt: its API key was rejected", {
			message: messages.message("keyRejected"),
		});
	}
}

async function checkAddress(baseUrl: string, ctx: { abortSignal?: AbortSignal }): Promise<void> {
	let url: URL;
	try {
		url = new URL(baseUrl);
	} catch {
		throw invalid("args", "neuralwatt: the base URL is not a URL", {
			message: messages.message("addressInvalid"),
		});
	}
	if (url.protocol !== "https:" && url.protocol !== "http:") {
		throw invalid("args", "neuralwatt: the base URL is not http(s)", {
			message: messages.message("addressInvalid"),
		});
	}
	const result = await fetchNeuralwattModels(undefined, baseUrl, ctx.abortSignal ?? undefined);
	if (!result.success) {
		throw invalid("args", "neuralwatt: the base URL did not answer with a model list", {
			message: messages.message("addressUnreachable"),
		});
	}
}
