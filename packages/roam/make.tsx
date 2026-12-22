import type { InputOf } from "@earendil-works/pi-roam/v1";
import { type AttemptId, flowOf } from "@earendil-works/pi-roam/v1/auth";
import { Button, Collapsible, Stack } from "@earendil-works/elanor-react";
import {
	ExpandLessIcon,
	ExpandMoreIcon,
	InputRow,
	type MakeProps,
	PickRow,
	RowList,
	RowNote,
	useMakeState,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { SignInForm } from "@earendil-works/pi-roam/v1/web/auth";
import { useState } from "react";
import { type NeuralwattPluginApi, NEURALWATT_APIS, NeuralwattProviderKind } from "./contract.ts";
import { messages } from "./messages.ts";

function apiOptions(t: (key: "apiAnthropic" | "apiOpenAi") => string) {
	return NEURALWATT_APIS.map((value) => ({
		value,
		label: value === "openai-completions" ? t("apiOpenAi") : t("apiAnthropic"),
	}));
}

export function NeuralwattMake({ onState, blocked }: MakeProps<InputOf<typeof NeuralwattProviderKind>>) {
	const { t } = useMessages(messages);
	const [baseUrl, setBaseUrl] = useState("");
	const [api, setApi] = useState<NeuralwattPluginApi>(NEURALWATT_APIS[0]);
	const [done, setDone] = useState<AttemptId | undefined>(undefined);
	const [finished, setFinished] = useState(false);
	const [expanded, setExpanded] = useState<boolean | undefined>(undefined);
	const open = expanded ?? false;
	useMakeState(onState, () => {
		if (done === undefined) return { kind: "missing", line: t("finishSignIn") };
		return {
			kind: "ready",
			input: {
				attempt: done,
				...(baseUrl.trim() === "" ? {} : { baseUrl: baseUrl.trim() }),
				api,
			},
			name: t("name"),
		};
	}, [baseUrl, api, done, t]);
	return (
		<div data-neuralwatt-make={blocked ? "blocked" : ""} inert={blocked}>
			<SignInForm
				flow={flowOf(NeuralwattProviderKind)}
				name={t("name")}
				onDone={(attempt) => {
					setDone(attempt);
					setFinished(true);
				}}
				onUndone={() => {
					if (!finished) setDone(undefined);
				}}
				press="choices"
			/>
			<PickRow
				data={{ "data-neuralwatt-make-api": api }}
				label={t("api")}
				onPick={setApi}
				presentation="dropdown"
				options={apiOptions(t)}
				value={api}
			/>
			<Collapsible.Root open={open} onOpenChange={setExpanded}>
				<Collapsible.Trigger
					data-neuralwatt-advanced
					render={<Button hierarchy="tertiary" iconEnd={open ? <ExpandLessIcon /> : <ExpandMoreIcon />} />}
				>
					{t("advanced")}
				</Collapsible.Trigger>
				<Collapsible.Panel keepMounted>
					<Stack align="stretch" gap="small">
						<InputRow
							data={{ "data-neuralwatt-make-address": "" }}
							description={t("baseUrlHint")}
							label={t("baseUrl")}
							onChange={setBaseUrl}
							placeholder="https://api.neuralwatt.com/v1"
							value={baseUrl}
						/>
					</Stack>
				</Collapsible.Panel>
			</Collapsible.Root>
		</div>
	);
}
