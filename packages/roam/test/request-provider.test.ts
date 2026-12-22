import assert from "node:assert/strict";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import { after, before, beforeEach, describe, it } from "node:test";
import { normalizeContext } from "@earendil-works/pi-ai/utils/transcript";
import { requestProvider } from "../request-provider.ts";

type Received = { readonly path: string; readonly headers: IncomingHttpHeaders };

let server: Server;
let baseUrl: string;
let received: Received[] = [];

before(async () => {
	server = createServer((request, response) => {
		received.push({ path: new URL(request.url ?? "", baseUrl).pathname, headers: request.headers });
		response.writeHead(400, { "content-type": "application/json" });
		response.end(JSON.stringify({ error: { message: "rejected" } }));
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const address = server.address();
	assert(address !== null && typeof address === "object");
	baseUrl = `http://127.0.0.1:${address.port}`;
});

beforeEach(() => {
	received = [];
});

after(() => {
	server.close();
});

async function send(attributed: () => boolean, api: string): Promise<Received> {
	const provider = requestProvider(attributed);
	const [listed] = provider.getModels();
	const { headers: _headers, ...model } = listed;
	const stream = provider.streamSimple(
		{ ...model, api, baseUrl },
		normalizeContext({ messages: [{ role: "user", content: "hi", timestamp: 0 }] }),
		{ apiKey: "test-key", sessionId: "test-1", maxRetries: 0 },
	);
	await stream.result();
	const [request] = received.splice(0);
	assert(request !== undefined);
	return request;
}

describe("requestProvider", () => {
	it("sends each model to its own API", async () => {
		assert.equal((await send(() => true, "openai-completions")).path, "/chat/completions");
		assert.equal((await send(() => true, "anthropic-messages")).path, "/v1/messages");
	});

	for (const api of ["openai-completions", "anthropic-messages"]) {
		it(`attributes ${api} requests while attribution is on`, async () => {
			const { headers } = await send(() => true, api);
			assert.equal(headers.referer, "https://pi.dev");
			assert.equal(headers["x-nw-conversation-id"], "test-1");
		});

		it(`leaves ${api} requests unattributed while attribution is off`, async () => {
			const { headers } = await send(() => false, api);
			assert.equal(headers.referer, undefined);
			assert.equal(headers["x-nw-conversation-id"], undefined);
		});
	}

	it("reads the attribution setting on each request", async () => {
		let enabled = true;
		const provider = requestProvider(() => enabled);
		const [{ headers: _headers, ...model }] = provider.getModels();
		const request = () =>
			provider
				.streamSimple(
					{ ...model, baseUrl },
					normalizeContext({ messages: [{ role: "user", content: "hi", timestamp: 0 }] }),
					{ apiKey: "test-key", maxRetries: 0 },
				)
				.result();
		await request();
		enabled = false;
		await request();
		assert.deepEqual(
			received.map(({ headers }) => headers.referer),
			["https://pi.dev", undefined],
		);
	});
});
