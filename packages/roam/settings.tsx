import { flowOf } from "@earendil-works/pi-roam/v1/auth";
import type { ThingSettingsProps } from "@earendil-works/pi-roam/v1/web";
import { Button, Collapsible, Form, Stack } from "@earendil-works/elanor-react";
import {
	ExpandLessIcon,
	ExpandMoreIcon,
	ErrorLine,
	InputRow,
	PickRow,
	RefreshIcon,
	RowHeading,
	RowList,
	RowNote,
	SwitchRow,
	useAction,
	useMessages,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { ModelsRefreshedRow, ModelsRow } from "@earendil-works/pi-roam/v1/web/providers";
import { SignInForm } from "@earendil-works/pi-roam/v1/web/auth";
import { useState } from "react";
import {
	type NeuralwattPluginApi,
	FLEX_TIERS,
	NEURALWATT_APIS,
	type PreferredFlexTier,
	NeuralwattProviderKind,
} from "./contract.ts";
import { messages } from "./messages.ts";

export const SETTINGS_READ = ["settings", "info", "models", "modelsRefreshedAt"] as const;

function httpUrl(value: string): string | undefined {
	try {
		const url = new URL(value);
		return url.protocol === "https:" || url.protocol === "http:" ? value : undefined;
	} catch {
		return undefined;
	}
}

export function NeuralwattSettings({
	held,
	readOnly,
}: ThingSettingsProps<typeof NeuralwattProviderKind, typeof SETTINGS_READ>) {
	const { t } = useMessages(messages);
	const configure = readOnly ? undefined : held.can.configure;
	const manage = readOnly ? undefined : held.can.manage;
	const action = useAction(held);
	// Its own action: a refresh out never makes Sign in again busy, nor the other way round.
	const refreshing = useAction(manage);
	const saved = held.data.settings;
	const signedIn = held.data.info.status === "signedIn";
	const [disclosed, setExpanded] = useState<boolean>();
	const [address, setAddress] = useState<string>();
	const [api, setApi] = useState<NeuralwattPluginApi>();
	const [attribution, setAttribution] = useState<boolean>();
	const [tier, setTier] = useState<PreferredFlexTier>();

	const savedAddress = saved.baseUrl ?? "";
	const shown = address ?? savedAddress;
	const typed = shown.trim();
	const selected = api ?? saved.api;
	const chosenAttribution = attribution ?? saved.attribution;
	const chosenTier = tier ?? saved.preferredFlexTier;
	// A reverted field follows the live settings again, even while the others are being edited.
	if (address !== undefined && typed === savedAddress) setAddress(undefined);
	if (api !== undefined && api === saved.api) setApi(undefined);
	if (attribution !== undefined && attribution === saved.attribution) setAttribution(undefined);
	if (tier !== undefined && tier === saved.preferredFlexTier) setTier(undefined);
	const dirty =
		typed !== savedAddress ||
		selected !== saved.api ||
		chosenAttribution !== saved.attribution ||
		chosenTier !== saved.preferredFlexTier;
	const invalid = typed !== "" && httpUrl(typed) === undefined;

	const save = async () => {
		if (!dirty || invalid || configure === undefined || action.pending) return;
		const done = await action.run((ctx) =>
			configure.setSettings(
				{
					baseUrl: typed === "" ? null : typed,
					api: selected,
					attribution: chosenAttribution,
					preferredFlexTier: chosenTier,
				},
				ctx,
			),
		);
		if (done.kind === "done") {
			setAddress(undefined);
			setApi(undefined);
			setAttribution(undefined);
			setTier(undefined);
		}
	};

	return (
		<>
			<RowList>
				<ModelsRow models={held.data.models.rows} providerName={t("name")} />
				<ModelsRefreshedRow
					refreshedAt={held.data.modelsRefreshedAt}
					refresh={
						manage?.refreshModels === undefined
							? undefined
							: {
									run: () => void refreshing.run((ctx) => manage.refreshModels({}, ctx)),
									pending: refreshing.pending,
								}
					}
				/>
			</RowList>
			<ErrorLine text={refreshing.error} />
			{manage === undefined ? null : (
				<RowList>
					<SignInForm
						flow={flowOf(NeuralwattProviderKind)}
						Icon={RefreshIcon}
						label={t("signInAgain")}
						name={t("name")}
						onDone={(attempt) => void action.run((ctx) => manage.signInAgain({ attempt }, ctx))}
						press="row"
					/>
					<ErrorLine text={action.error} />
				</RowList>
			)}
			<RowHeading>{t("connection")}</RowHeading>
			<RowList>
				<ValueRow
					data={{ "data-neuralwatt-key": signedIn ? "signed-in" : "none" }}
					label={t("key")}
					value={signedIn ? t("keySignedIn") : t("keyNone")}
				/>
			</RowList>
			<Collapsible.Root open={disclosed} onOpenChange={setExpanded}>
				<Collapsible.Trigger
					data-neuralwatt-advanced
					render={<Button hierarchy="tertiary" iconEnd={disclosed ? <ExpandLessIcon /> : <ExpandMoreIcon />} />}
				>
					{t("advanced")}
				</Collapsible.Trigger>
				<Collapsible.Panel keepMounted>
					<Stack align="stretch" gap="small">
						{configure === undefined ? (
							<RowList>
								<ValueRow
									data={{ "data-neuralwatt-base-url": savedAddress }}
									label={t("address")}
									value={saved.baseUrl ?? t("providerDefault")}
								/>
								<ValueRow
									data={{ "data-neuralwatt-api": saved.api }}
									label={t("api")}
									value={apiLabel(saved.api)}
								/>
							</RowList>
						) : (
							<Form aria-label={t("address")} onFormSubmit={() => void save()}>
								<Stack align="stretch" gap="small">
									<div inert={action.pending}>
										<RowList>
											<InputRow
												data={{
													"data-neuralwatt-base-url": savedAddress,
													"data-neuralwatt-base-url-field": "",
												}}
												label={t("address")}
												onChange={setAddress}
												placeholder="https://api.neuralwatt.com/v1"
												value={shown}
											/>
											<PickRow
												data={{ "data-neuralwatt-api": saved.api, "data-neuralwatt-api-pick": selected }}
												label={t("api")}
												onPick={setApi}
												options={apiOptions(t)}
												presentation="dropdown"
												value={selected}
											/>
											<SwitchRow
												checked={chosenAttribution}
												data={{ "data-neuralwatt-attribution": chosenAttribution ? "on" : "off" }}
												description={t("attributionHint")}
												disabled={action.pending}
												label={t("attribution")}
												onChange={setAttribution}
											/>
											<PickRow
												data={{
													"data-neuralwatt-flex-tier": saved.preferredFlexTier,
													"data-neuralwatt-flex-tier-pick": chosenTier,
												}}
												label={t("flexTier")}
												onPick={setTier}
												options={FLEX_TIERS.map((value) => ({ value, label: value }))}
												presentation="dropdown"
												value={chosenTier}
											/>
										</RowList>
									</div>
									<RowNote>{t("addressHint")}</RowNote>
									<ErrorLine text={invalid ? t("addressInvalid") : action.error} />
									<Stack align="end">
										<Button
											type="submit"
											data-neuralwatt-save
											disabled={!dirty || invalid}
											pending={action.pending}
										>
											{t("save")}
										</Button>
									</Stack>
								</Stack>
							</Form>
						)}
					</Stack>
				</Collapsible.Panel>
			</Collapsible.Root>
		</>
	);
}

function apiOptions(t: (key: "apiOpenAi" | "apiAnthropic") => string) {
	return NEURALWATT_APIS.map((value) => ({
		value,
		label: value === "openai-completions" ? t("apiOpenAi") : t("apiAnthropic"),
	}));
}

function apiLabel(api: NeuralwattPluginApi): string {
	return api === "openai-completions" ? "OpenAI Chat Completions" : "Anthropic Messages";
}
