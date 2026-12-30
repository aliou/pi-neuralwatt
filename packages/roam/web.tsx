import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { command, thingPage } from "@earendil-works/pi-roam/v1/web";
import { NeuralwattIcon } from "./icon.tsx";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { NeuralwattProviderKind } from "./contract.ts";
import { FlexCommandPart, ToggleFlex } from "./flex.tsx";
import { messages } from "./messages.ts";
import { NeuralwattMake } from "./make.tsx";
import { NeuralwattSettings, SETTINGS_READ } from "./settings.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, NeuralwattProviderKind, {
		title: messages.message("kindTitle"),
		icon: NeuralwattIcon,
		configuration: true,
		views: [],
		make: { component: NeuralwattMake },
		settings: { component: NeuralwattSettings, read: SETTINGS_READ },
	});
	self.contribute(Translations, messages.translations);
	command(self, ToggleFlex);
	composerPart(self, {
		slot: "controls",
		part: "aliou.neuralwatt.flex",
		component: FlexCommandPart,
	});
});
