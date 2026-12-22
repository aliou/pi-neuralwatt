import type { Provider } from "@earendil-works/pi-roam/v1";
import {
	anthropicMessagesApi,
	calculateCost,
	createProvider,
	openAICompletionsApi,
} from "@earendil-works/pi-roam/v1/worker";
import type { NeuralwattPluginApi } from "./contract.ts";
import { createStandaloneProvider } from "./dist/core.js";

export function requestProvider(attributed: () => boolean): Provider {
	const runtime = {
		createProvider,
		calculateCost,
		openAiUpstream: openAICompletionsApi(),
		messagesUpstream: anthropicMessagesApi(),
	};
	const providersFor = (enabled: boolean): Record<NeuralwattPluginApi, Provider> => ({
		"openai-completions": createStandaloneProvider({ api: "openai-completions", provenance: { enabled } }, runtime),
		"anthropic-messages": createStandaloneProvider({ api: "anthropic-messages", provenance: { enabled } }, runtime),
	});
	const withAttribution = providersFor(true);
	const withoutAttribution = providersFor(false);
	const pick = (api: string): Provider => {
		const providers = attributed() ? withAttribution : withoutAttribution;
		return providers[api === "anthropic-messages" ? "anthropic-messages" : "openai-completions"];
	};
	return {
		...withAttribution["openai-completions"],
		stream: (model, context, options) => pick(model.api).stream(model, context, options),
		streamSimple: (model, context, options) => pick(model.api).streamSimple(model, context, options),
	};
}
