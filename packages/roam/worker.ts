import { defineFacet } from "@earendil-works/pi-roam/v1";
import { thingHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { ModelProviderCode } from "@earendil-works/pi-roam/v1/worker/providers";
import { NeuralwattProviderKind } from "./contract.ts";
import { requestProvider } from "./request-provider.ts";

export default defineFacet((_host, self) => {
	const attribution = { enabled: true };
	thingHarness(self, NeuralwattProviderKind, (things) => {
		attribution.enabled = things.every((held) => held.ref.settings?.value?.attribution !== false);
		return {};
	});
	self.contribute(ModelProviderCode, [
		{ kind: NeuralwattProviderKind.name, load: async () => requestProvider(() => attribution.enabled) },
	]);
});
