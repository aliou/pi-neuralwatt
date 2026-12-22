import { flowOf } from "@earendil-works/pi-roam/v1/auth";
import type { CredentialFlow } from "@earendil-works/pi-roam/v1/server/auth";
import { NeuralwattProviderKind } from "./contract.ts";
import { messages } from "./messages.ts";

export function neuralwattFlow(): CredentialFlow {
	return {
		flow: flowOf(NeuralwattProviderKind),
		methods: [{ method: "api_key", label: messages.message("keyPrompt") }],
		failures: "own",
		run: async (interaction) => {
			const key = await interaction.prompt({
				type: "secret",
				message: messages("keyPrompt"),
			});
			return { type: "api_key", key };
		},
	};
}
