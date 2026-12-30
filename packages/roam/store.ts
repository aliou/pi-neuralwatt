import {
	EpochMs,
	type ThingId,
	ThingId as ThingIdSchema,
	arr,
	bool,
	json,
	lit,
	map,
	method,
	nul,
	obj,
	opt,
	str,
	union,
	unknown,
} from "@earendil-works/pi-roam/v1";
import { ModelRows } from "@earendil-works/pi-roam/v1/server/providers";
import { CatalogState, Settings, type Settings as SettingsType } from "./contract.ts";
import { neuralwattPlugin } from "./plugin.ts";

const RefreshedSchema = union([obj({ kind: lit("never") }), obj({ kind: lit("refreshed"), at: EpochMs })]);
export type Refreshed =
	| { readonly kind: "never" }
	| {
			readonly kind: "refreshed";
			readonly at: EpochMs;
	  };

export const EMPTY_REFRESHED: Refreshed = { kind: "never" };

const RowSchema = obj({
	thing: ThingIdSchema,
	token: str(),
	settings: Settings,
	models: arr(map(unknown())),
	refreshedAt: RefreshedSchema,
	error: str({ max: 200 }),
});

export type Row = {
	readonly thing: ThingId;
	readonly token: string;
	readonly settings: SettingsType;
	readonly models: Record<string, unknown>[];
	readonly refreshedAt: Refreshed;
	readonly error: string;
};

export const EMPTY_ROW: Row = {
	thing: "" as ThingId,
	token: "",
	settings: { api: "openai-completions", attribution: true, preferredFlexTier: "flex-35" },
	models: [],
	refreshedAt: EMPTY_REFRESHED,
	error: "",
};

export const Rows = neuralwattPlugin.table("providers", {
	version: 1,
	columns: {
		thing: ThingIdSchema,
		token: str(),
		settings: json(Settings, { version: 1 }),
		models: json(arr(map(unknown())), { version: 1 }),
		refreshedAt: json(RefreshedSchema, { version: 1 }),
		error: json(str({ max: 200 }), { version: 1 }),
	},
	key: ["thing"],
});

export const NeuralwattStore = neuralwattPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		put: method(obj({ row: RowSchema }), nul()),
		row: method(obj({ thing: ThingIdSchema }), union([RowSchema, nul()])),
		remove: method(obj({ thing: ThingIdSchema }), nul()),
	},
});

export const NeuralwattData = neuralwattPlugin.local("data", {
	version: 1,
	params: { thing: ThingIdSchema },
	members: {
		settings: Settings,
		signedIn: bool(),
		rows: ModelRows,
		refreshedAt: RefreshedSchema,
		catalog: CatalogState,
		definition: method(obj({ model: str() }), union([map(unknown()), nul()])),
		typed: method(obj({}), arr(map(unknown()))),
		auth: method(obj({}), obj({ apiKey: str() })),
		refresh: method(obj({}), nul()),
		setSettings: method(obj({ settings: Settings }), nul()),
		setToken: method(obj({ token: opt(str()) }), nul()),
	},
});
