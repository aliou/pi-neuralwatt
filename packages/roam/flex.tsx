import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { ConversationChoice } from "@earendil-works/pi-roam/v1/sessions";
import type { ProviderRows } from "@earendil-works/pi-roam/v1/providers";
import { useAction, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { flexVariantId, isFlexModelId } from "./dist/flex.js";
import { messages } from "./messages.ts";

const CHOICE_READ = ["model"] as const;

export function FlexControl({ where }: ComposerButtonProps) {
	const { t } = useMessages(messages);
	const { session, conversation } = where;
	const heldSession = (session ?? "") as never;
	const heldConversation = (conversation ?? "") as never;
	const own = useHeld(ConversationChoice, { session: heldSession, conversation: heldConversation }, CHOICE_READ);
	const agent = useSessionAgent(heldSession, [] as const);
	const offered = useSessionModels(heldSession, "own");

	const saved = own.kind === "ready" ? own.held.data.model : undefined;
	const configure = agent.kind === "ready" ? agent.held.can.configure : undefined;
	const rows: readonly ProviderRows[] | undefined = offered.kind === "ready" ? offered.rows : undefined;
	const row = saved ? rows?.find((candidate) => candidate.provider === saved.provider) : undefined;
	const enabled = saved !== undefined && saved !== null && isFlexModelId(saved.model);
	const variant =
		saved === undefined || saved === null ? undefined : (flexVariantId(saved.model, !enabled) as typeof saved.model);
	const paired = variant !== undefined && row?.models.some((model) => model.model === variant);

	const action = useAction(configure);
	if (session === undefined || conversation === undefined || saved === null || saved === undefined) {
		return null;
	}
	if (configure === undefined || !paired || variant === undefined) return null;
	const next: ModelChoice = { ...saved, model: variant };
	return (
		<button
			aria-pressed={enabled}
			data-neuralwatt-flex={enabled ? "on" : "off"}
			onClick={() => void action.run((ctx) => configure.setModel({ conversation, model: next }, ctx))}
			type="button"
		>
			{t("flexToggle")}
		</button>
	);
}
