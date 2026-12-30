import { type ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { idOf } from "@earendil-works/pi-roam/v1";
import { ConversationChoice } from "@earendil-works/pi-roam/v1/sessions";
import type { ProviderRows } from "@earendil-works/pi-roam/v1/providers";
import { useAction, useCommand, useHeld, useThing, useThings, type Command } from "@earendil-works/pi-roam/v1/web";
import { useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { parseNamedFlexTier } from "./dist/core.js";
import { FLEX_MODEL_SUFFIX, isFlexModelId } from "./dist/flex.js";
import { type PreferredFlexTier, NeuralwattProviderKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { neuralwattPlugin } from "./plugin.ts";

const CHOICE_READ = ["model"] as const;
const SETTINGS_READ = ["settings"] as const;

/** The session view's Toggle Flex command, handled where the composer takes a part. */
export const ToggleFlex: Command = {
	id: neuralwattPlugin.id("toggle-flex"),
	title: messages.message("toggleFlex"),
};

/**
 * The session's Toggle Flex command: the chosen model and its flex variant are one tuple, and the command switches
 * between the two (a flex variant back to its base, a base to the preferred tier's variant), offered only while both
 * of a tuple are offered.
 */
export function FlexCommandPart({ where }: ComposerButtonProps) {
	const { session, conversation } = where;
	if (session === undefined || conversation === undefined) return null;
	const heldSession = (session ?? "") as never;
	const heldConversation = (conversation ?? "") as never;
	const own = useHeld(ConversationChoice, { session: heldSession, conversation: heldConversation }, CHOICE_READ);
	const agent = useSessionAgent(heldSession, [] as const);
	const offered = useSessionModels(heldSession, "own");

	const configure = agent.kind === "ready" ? agent.held.can.configure : undefined;
	const saved = own.kind === "ready" ? own.held.data.model : undefined;
	const rows: readonly ProviderRows[] | undefined = offered.kind === "ready" ? offered.rows : undefined;

	const listed = useThings(session, { kind: NeuralwattProviderKind });
	const row =
		listed.kind === "ready"
			? listed.rows.find((each) => idOf(NeuralwattProviderKind, each) !== undefined)
			: undefined;
	const thing = row === undefined ? undefined : idOf(NeuralwattProviderKind, row);
	const held = useThing(NeuralwattProviderKind, session, thing, SETTINGS_READ);
	const tier = held.kind === "ready" ? held.held.data.settings.preferredFlexTier : undefined;

	const action = useAction(configure);
	const target =
		saved !== null && saved !== undefined && rows !== undefined && tier !== undefined
			? flexTargetOf(saved, rows, tier)
			: undefined;
	useCommand(
		ToggleFlex,
		saved !== null && saved !== undefined && target !== undefined && configure !== undefined
			? () => {
					const next: ModelChoice = { ...saved, model: target as typeof saved.model };
					return void action.run((ctx) => configure.setModel({ conversation, model: next }, ctx));
				}
			: undefined,
	);
	return null;
}

/** The tuple's other model: a flex variant's base, or the base's preferred tier's variant (its plain one as a stand-in). */
function flexTargetOf(saved: ModelChoice, rows: readonly ProviderRows[], tier: PreferredFlexTier): string | undefined {
	const named = parseNamedFlexTier(saved.model);
	const plain = named === undefined && isFlexModelId(saved.model);
	const base =
		named !== undefined ? named.baseId : plain ? saved.model.slice(0, -FLEX_MODEL_SUFFIX.length) : saved.model;
	const offered = (model: string) => rows.some((each) => each.models.some((offered_) => offered_.model === model));
	if (named !== undefined || plain) return offered(base) ? base : undefined;
	const preferred = `${base}-${tier}`;
	if (offered(preferred)) return preferred;
	return offered(`${base}${FLEX_MODEL_SUFFIX}`) ? `${base}${FLEX_MODEL_SUFFIX}` : undefined;
}
