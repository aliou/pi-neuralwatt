import { AttemptId } from "@earendil-works/pi-roam/v1/auth";
import { bool, editor, lit, map, method, nul, obj, opt, str, union, unknown } from "@earendil-works/pi-roam/v1";
import {
	type ModelId,
	ModelProvider,
	type ProviderId,
	type ProviderTypeId,
} from "@earendil-works/pi-roam/v1/providers";
import { messages } from "./messages.ts";
import { neuralwattPlugin } from "./plugin.ts";

export const NEURALWATT_PROVIDER_TYPE = "neuralwatt" as unknown as ProviderTypeId;
export const NEURALWATT_APIS = ["openai-completions", "anthropic-messages"] as const;
export type NeuralwattPluginApi = (typeof NEURALWATT_APIS)[number];
export const FLEX_TIERS = ["flex-10", "flex-35", "flex-50"] as const;
export type PreferredFlexTier = (typeof FLEX_TIERS)[number];

export const Settings = obj({
	baseUrl: opt(str({ min: 1, max: 2000 })),
	api: union(NEURALWATT_APIS.map((api) => lit(api))),
	attribution: bool(),
	preferredFlexTier: union(FLEX_TIERS.map((tier) => lit(tier))),
});
export type Settings = {
	readonly baseUrl?: string;
	readonly api: NeuralwattPluginApi;
	readonly attribution: boolean;
	readonly preferredFlexTier: PreferredFlexTier;
};

export const DEFAULT_SETTINGS: Settings = {
	api: "openai-completions",
	attribution: true,
	preferredFlexTier: "flex-35",
};

export type NeuralwattModelDefinition = Record<string, unknown> & {
	readonly id: ModelId;
	readonly api?: string;
	readonly provider: string;
	readonly baseUrl?: string;
};

export type TypedDefinition = {
	readonly type: "classifier";
	readonly model: ModelId;
	readonly name: string;
	readonly input: readonly string[];
};

export const SetSettingsArgs = obj({
	baseUrl: opt(union([str({ min: 1, max: 2000 }), nul()])),
	api: opt(union(NEURALWATT_APIS.map((api) => lit(api)))),
	attribution: opt(bool()),
	preferredFlexTier: opt(union(FLEX_TIERS.map((tier) => lit(tier)))),
});

export const CatalogState = union([
	obj({ kind: lit("listed") }),
	obj({
		kind: lit("failed"),
		details: str({ max: 2000 }),
	}),
]);
export type CatalogState =
	| { readonly kind: "listed" }
	| {
			readonly kind: "failed";
			readonly details: string;
	  };

export const DefinitionAnswer = union([map(unknown()), nul()]);

export const NeuralwattProviderKind = neuralwattPlugin.thing("provider", {
	implements: ModelProvider,
	version: 1,
	make: { atLeast: editor, for: "people" },
	state: { settings: Settings },
	methods: {
		setSettings: method(SetSettingsArgs, Settings),
	},
	ticks: {
		configure: {
			label: messages.message("tickConfigure"),
			gives: ["setSettings"],
		},
		view: {
			label: messages.message("tickView"),
			gives: ["settings"],
			atLeast: "viewer",
		},
	},
	input: obj({
		attempt: AttemptId,
		baseUrl: opt(str({ min: 1, max: 2000 })),
		api: opt(union(NEURALWATT_APIS.map((api) => lit(api)))),
		attribution: opt(bool()),
		preferredFlexTier: opt(union(FLEX_TIERS.map((tier) => lit(tier)))),
	}),
});
