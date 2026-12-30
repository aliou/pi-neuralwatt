import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { after, before, describe, it, type TestContext } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { flowOf } from "@earendil-works/pi-roam/v1/auth";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { CredentialSignIns } from "@earendil-works/pi-roam/v1/server/auth";
import {
	type ModelProviderUnderTest,
	modelProviderCases,
	type PagePerson,
	person,
	TEST_MODEL_PROVIDER,
	testHarness,
	testServer,
	type TestHarness,
	type TestServer,
} from "@earendil-works/pi-roam/v1/testing";
import { NeuralwattProviderKind } from "../contract.ts";

const ROOT = new URL("..", import.meta.url).pathname;

const STUB_PRICING = {
	input_per_million: 1,
	output_per_million: 2,
	cached_input_per_million: null,
	cached_output_per_million: null,
	currency: "USD",
	pricing_tbd: false,
};

const STUB_CAPABILITIES = {
	tools: true,
	json_mode: true,
	vision: false,
	reasoning: true,
	reasoning_effort: true,
	streaming: true,
	system_role: true,
	developer_role: false,
};

const STUB_MODELS = [
	{
		id: "nw/test",
		object: "model",
		max_model_len: 128_000,
		metadata: {
			display_name: "Test Model",
			pricing: STUB_PRICING,
			capabilities: STUB_CAPABILITIES,
			limits: { max_output_tokens: 16_384 },
		},
	},
	{
		id: "nw/test-flex",
		object: "model",
		max_model_len: 128_000,
		metadata: {
			display_name: "Test Model Flex",
			pricing: STUB_PRICING,
			capabilities: STUB_CAPABILITIES,
			limits: { max_output_tokens: 16_384 },
		},
	},
] as const;

let stub: Server;
let stubUrl: string;

before(async () => {
	stub = createServer((request, response) => {
		response.writeHead(200, { "content-type": "application/json" });
		response.end(JSON.stringify({ object: "list", data: STUB_MODELS }));
	});
	await new Promise<void>((resolve) => stub.listen(0, "127.0.0.1", resolve));
	const address = stub.address();
	assert(address !== null && typeof address === "object");
	stubUrl = `http://127.0.0.1:${address.port}/v1`;
});

after(() => {
	stub.close();
});

async function setup(t: TestContext): Promise<ModelProviderUnderTest> {
	const server: TestServer = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER] }, context);
	t.after(() => server.stop(context));
	const harness: TestHarness = await testHarness(server, { plugins: [ROOT, TEST_MODEL_PROVIDER] }, context);
	t.after(() => harness.close(context));
	const maker: PagePerson = await person(server, { name: "maker", in: [harness.workspace], role: "admin" }, context);
	const reader: PagePerson = await person(
		server,
		{ name: "reader", in: [harness.workspace], role: "viewer" },
		context,
	);
	const outsider: PagePerson = await person(server, { name: "outsider" }, context);

	const provider = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const signIns = await ctx.get(CredentialSignIns, { person: maker.person });
		const attempt = await signIns.hold(
			{ flow: flowOf(NeuralwattProviderKind), credential: { type: "api_key", key: "test-key" } },
			ctx,
		);
		const made = await makeThing(
			things,
			NeuralwattProviderKind,
			{
				workspace: harness.workspace,
				name: "Neuralwatt",
				input: { attempt, baseUrl: stubUrl },
				by: { kind: "person", person: maker.person },
			},
			ctx,
		);
		return made.thing;
	}, context);

	return {
		host: server.host,
		Kind: NeuralwattProviderKind,
		workspace: harness.workspace,
		provider,
		maker,
		reader,
		outsider,
		agent: { kind: "worker", session: harness.session },
	};
}

describe("the neuralwatt provider kind", () => {
	modelProviderCases("Neuralwatt", (t) => setup(t));

	it("defaults the preferred Flex tier and changes it with its settings", async (t) => {
		const under = await setup(t);
		type Ref = {
			readonly settings: { readonly value: { readonly preferredFlexTier: string } };
			readonly setSettings: (args: { readonly preferredFlexTier?: string }, ctx: typeof context) => Promise<unknown>;
		};
		const holding = async (who: PagePerson, fn: (ref: Ref) => Promise<unknown>): Promise<void> =>
			under.host.root(
				async (ctx) => {
					const ref = (await ctx.get(
						under.Kind.contract,
						{ workspace: under.workspace, thing: under.provider },
						{
							readyTimeout: 2000,
						},
					)) as unknown as Ref;
					await fn(ref);
				},
				context,
				{ principal: who },
			);
		const tierOf = async () => {
			let value: string | undefined;
			await holding(under.maker, async (ref) => {
				value = ref.settings.value.preferredFlexTier;
			});
			return value;
		};
		assert.equal(await tierOf(), "flex-35");
		await holding(under.maker, async (ref) => ref.setSettings({ preferredFlexTier: "flex-50" }, context));
		assert.equal(await tierOf(), "flex-50");
	});
});
