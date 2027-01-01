# @aliou/pi-extension-template

## 0.26.0

### Minor Changes

- 554d547: Show how much energy a response used after a significant cache miss.
- a9bc171: Warn when Neuralwatt cuts a repetitive response short.

### Patch Changes

- 3ba42c7: Skip low-energy warnings when your allowance is on track to last until renewal.
- @aliou/neuralwatt-client@0.26.0
  - @aliou/pi-neuralwatt-provider@0.26.0

## 0.25.1

### Patch Changes

- 4cc6db5: Keep Neuralwatt's explanation when retrying a request won't help.
- 3aba7fa: Fix overage estimates for quarterly subscriptions.
- @aliou/neuralwatt-client@0.25.1
  - @aliou/pi-neuralwatt-provider@0.25.1

## 0.25.0

### Patch Changes

- @aliou/neuralwatt-client@0.25.0
  - @aliou/pi-neuralwatt-provider@0.25.0

## 0.24.1

### Patch Changes

- 190d4b2: Sync the offline fallback models with the live Neuralwatt API.
  
  - Added `gemma-4-31b-flex` (Gemma 4 31B (flex))
  - `deepseek-v4.1-flash` and `nw-flash` gained a native `minimal` reasoning effort; only `medium` is aliased upstream, onto `low`
- @aliou/neuralwatt-client@0.24.1
  - @aliou/pi-neuralwatt-provider@0.24.1

## 0.24.0

### Minor Changes

- 0a94986: Add selectable `flex-10`, `flex-35`, and `flex-50` models with reasoning-preserving tier switches and API-specific request routing. Configure the preferred tier used by Flex mode, or override it per toggle through `/neuralwatt:flex` and the `neuralwatt:flex:toggle` event.

### Patch Changes

- 174b4d7: Sync models for offline use (when not using `PI_OFFLINE=1`, models are synced live from the provider endpoint):
  
  - Removed `deepseek-ai/DeepSeek-V4.1-Flash-kestrel-1017` (no longer exposed by the API)
- @aliou/neuralwatt-client@0.24.0
  - @aliou/pi-neuralwatt-provider@0.24.0

## 0.23.0

### Patch Changes

- @aliou/neuralwatt-client@0.23.0
  - @aliou/pi-neuralwatt-provider@0.23.0

## 0.22.5

### Patch Changes

- 8cc3cc3: Validate System One responses and flex-mode routes with `@earendil-works/pi-schema` instead of `typebox`, so installs without `typebox` load the provider.
- ed07ed7: Split the repository into a pnpm workspace: the library surface moves to `@aliou/pi-neuralwatt-provider` and `@aliou/neuralwatt-client`, the coding-agent package moves to `packages/pi` with its `/provider` export kept as a shim.
- Updated dependencies [ed07ed7]
  - @aliou/pi-neuralwatt-provider@0.22.5
  - @aliou/neuralwatt-client@0.22.5

## 0.22.4

### Patch Changes

- f1c7023: Sync models for offline use (when not using `PI_OFFLINE=1`, models are synced live from the provider endpoint):

  - Added `qwen4-35b-fast` (Qwen4 35B Fast)
  - Removed `qwen3.6-35b`, `qwen3.6-35b-fast`, and `qwen3.6-35b-flex` (replaced upstream by the Qwen4 35B family)

## 0.22.3

### Patch Changes

- ae42650: Sync models for offline use (when not using `PI_OFFLINE=1`, models are synced live from the provider endpoint):

  - Added `qwen4-35b` and `qwen4-35b-flex` (Qwen4 35B)
  - Added `deepseek-ai/DeepSeek-V4.1-Flash-kestrel-1017` (DeepSeek V4.1 Flash 1017, kestrel-1 snapshot alias)
  - `nw-small`/`nw-small-flex` now track Qwen4 35B: 1M context, 262K output, new pricing ($0.06/$0.36/$0.003), updated reasoning contract

## 0.22.2

### Patch Changes

- 1282998: Sync models for offline use (when not using `PI_OFFLINE=1`, models are synced live from the provider endpoint):

  - Added `bison-1` (Base Labs bison-1 decision model, vision-capable) to the classifier table

## 0.22.1

### Patch Changes

- 1b8b837: Sync models for offline use (when not using `PI_OFFLINE=1`, models are synced live from the provider endpoint):

  - Added `nw-decision` (Neuralwatt Decision) tracking alias to the classifier fallback

## 0.22.0

### Minor Changes

- 5d03a3f: Add support for `neuralwatt:flex:toggle` events so integrations can switch flex mode programmatically.

### Patch Changes

- 5d03a3f: Make `/neuralwatt:flex` provider agnostic and resolve virtual selections through their sticky routed model.

## 0.21.1

### Patch Changes

- c71d5d4: Update the Qwen3.6 35B output token limit to match the live API.

## 0.21.0

### Minor Changes

- ebddddb: Add `/neuralwatt:flex` to toggle between standard and flex model variants, including models routed through a virtual model.

### Patch Changes

- ed3cf03: Seed System One classifier models in the offline fallback table and verify them in the model drift check, sharing the provider's served-model filter.

## 0.20.0

### Minor Changes

- ab5888b: Track daily free energy from the new `daily_free_energy` block on `/v1/quota`: a Daily Free Energy bar in the Subscription tab with a per-billing-period total, a quota-warning stage when the day's allowance runs low (re-arms at UTC rollover, configurable via `quotaWarnings.freeEnergy.{enabled,warningPct}`), and a debounced quota refetch after covered-model responses. Closes #144.

## 0.19.3

### Patch Changes

- 1f5106f: Sync the offline fallback model table with the live Neuralwatt API: remove the retired Kimi K3 models (`kimi-k3`, `kimi-k3-fast`, `kimi-k3-flex`) and update the `nw-large` tracking alias to its new target, Kimi K3.1 Pro (lower pricing and the K3.1 Pro effort contract including `medium`).

## 0.19.2

### Patch Changes

- 0c42dbd: Add Kimi K3.1 Pro and Kimi K3.1 Pro (flex) to the offline fallback model table (fixes #146). New Moonshot flagship family: 1M context, vision, reasoning efforts max/high/medium/low/none with `xhigh` → `max` and `minimal` → `low` aliases; flex variant priced at the 0.65 discount multiplier.

## 0.19.1

### Patch Changes

- c508eb3: Update the MiMo-V2.6-Pro offline fallback pricing to match the live API: input $0.87 → $0.435, output $1.74 → $0.87, cached input $0.036 → $0.0036 per million tokens. The `-flex` variant follows automatically via its 0.65 cost multiplier.

## 0.19.0

### Minor Changes

- d5b189c: Add a `hostedTools.enabled` setting that, when explicitly set to `false`, sends the `X-NW-Tools-Opt-Out` header on OpenAI-surface requests to disable Neuralwatt hosted tools. Unset leaves requests untouched.
- f029a14: Add a standalone `@aliou/pi-neuralwatt/provider` entry point with offline models, models-store-backed refresh, anonymous catalog access, and optional provenance headers. Ship built ESM and types under `dist/provider`, pin the pi-ai peer to 1.5.0, and declare typebox as an optional peer.

### Patch Changes

- 2b34448: Ship `CHANGELOG.md` in the npm tarball so pi can show the changelog when the extension updates.

## 0.18.1

### Patch Changes

- feb140a: Remove DeepSeek V4 Flash family from the offline fallback models. The model and its `-flex` and `-speed` variants are no longer served by the Neuralwatt API; DeepSeek V4.1 Flash remains available.
- 883818b: Apply project settings only after Pi trusts the project. Keep untrusted project endpoints out of catalog, quota, and prompt requests, and prevent edits to untrusted Local settings. Read quota feature toggles at runtime and apply trusted provider API selection at session startup.

## 0.18.0

### Minor Changes

- f5a2e13: Remove the built-in sub-bar integration. The `subBarIntegration` feature (live quota usage in the status bar) is no longer part of the package; it ships as a standalone one-off pi extension distributed as a GitHub gist (https://gist.github.com/aliou/9939544f3c5a4f917b0a8e5c0497cdb2) instead — installing the gist is now the opt-in. A config migration drops the dead `subBarIntegration` section and points users at the gist. The provider's internal quota events are unchanged, so the standalone bridge keeps working without any provider changes.

### Patch Changes

- a2a9d97: Remove Kimi K2.7 Code from the offline fallback model table. The model is no longer served by the Neuralwatt API; the fallback now matches the live catalog.

## 0.17.0

### Minor Changes

- 53c4e26: Add `provider.apiBaseUrl` config. It sets the base URL for the extension's catalog and quota requests and is the fallback for models that carry no `baseUrl` of their own — models.json overrides, custom providers, and proxy routing all take precedence. Defaults to the direct upstream.
- bbca292: Migrate to pi 1.0.0. The provider extension now injects a per-request `options.fetch` wrapper (pi-ai >= 0.83) instead of swapping `globalThis.fetch`, so 429 rate-limit headers are still captured and successful SSE bodies are still teed for live quota comments without touching the global fetch. Stream signatures use `TranscriptContext`, the model catalog narrows `ProviderModelConfig` to its chat member (`ProviderChatModelConfig`), and the peer floor moves to `@earendil-works/pi-ai` / `@earendil-works/pi-coding-agent` `>=0.86.0`. No user-facing behavior change.
- 99b9ee8: Support Neuralwatt decision models as Pi classifiers. Key-scoped `/v1/models` catalogs now compile `task: "decision"` entries (e.g. `clef-flash`) into classifier models stamped with the `typesafe-system-one` classifier API, served through a new System One module that posts `{ model, state, questions }` to `/v1/systemone` and returns pi-ai `ClassifierResult` answers with per-choice probabilities. Classifiers appear in `getAllModels()` (and `models.classify()` / `models.getAvailableOfType("classifier")`) but never in the chat-only `getModels()`, so `/model` is unaffected. The offline fallback catalog stays chat-only. Requires pi 1.0.0: the peer floor for `@earendil-works/pi-ai` and `@earendil-works/pi-coding-agent` moves to `>=1.0.0`.

### Patch Changes

- 3ccee9c: Refetch the model catalog when `provider.apiBaseUrl` changes. The cached catalog was keyed only by auth scope, so after switching to a gateway pi kept the upstream catalog for up to four hours and missed models only the gateway serves, such as the `clef-flash` classifier.
- a8f8f15: Fix provider loading on pi 1.1.0 by replacing the deep pi-ai import with a minimal Neuralwatt System One client. Restore classifier registration.

## 0.16.3

### Patch Changes

- 03eda9d: Sync the offline fallback model table with the live API: add mimo-v2.6-pro, the nw-large/nw-flash/nw-small tracking aliases (with flex variants), and deepseek-v4.1-flash-speed.

## 0.16.2

### Patch Changes

- 4bcbe4c: Fix reasoning replay on the openai-completions surface: prior-turn chain-of-thought is replayed in the `reasoning` field (the field K3 streams), but the served chat templates only render `reasoning_content`, so the model never saw its earlier thinking on any turn after the first. The surface now renames `reasoning` to `reasoning_content` on replayed assistant messages. This is a move, not a copy — an empty `reasoning_content` next to a populated `reasoning` is preferred by the gateway and would drop the replay again.
- b94900e: Update the qwen3.6-35b family (standard, fast, flex) context window and max output tokens in the offline fallback table from 131056 to 262128 to match the live Neuralwatt API.

## 0.16.1

### Patch Changes

- 2dcc7ce: Model sync: add DeepSeek V4.1 Flash (+ flex) with its full reasoning ladder, raise DeepSeek V4 Flash's max output tokens to 393216, and snapshot `effort_aliases` for every reasoning family so the anthropic-messages thinking map resolves unsupported levels offline.
- 4a6d641: Fix reasoning replay across turns: replayed chain-of-thought is sent as `reasoning` only, matching what the gateway streams and documents, so multi-turn conversations keep the model's prior reasoning instead of silently dropping it on every turn after the first. The persisted model store scope is bumped to v2 so previously cached catalogs are invalidated.

## 0.16.0

### Minor Changes

- e7b6b5d: Add a `provider.api` setting (`/neuralwatt:settings` → **API**, default `openai-completions`) that serves the catalog on Neuralwatt's Anthropic-compatible `POST /v1/messages` endpoint (vLLM-backed) — native tool use and thinking streams with the same model ids. Applies on `/reload`.

  - Thinking levels resolve per model from the catalog's `supported_efforts` + `effort_aliases` (vLLM's `output_config.effort` enum only accepts native values); reasoning off is expressed as `chat_template_kwargs.enable_thinking=false` because the endpoint accepts but ignores `thinking:{type:"disabled"}`.
  - Usage cost on this surface is rate-derived from the model's per-MTok pricing (the adapter discards the server's `cost` field).
  - Quota tracking works on both surfaces: `/v1/messages` streams emit the same `: energy` / `: cost` SSE comments as chat-completions, which the stream tee now feeds into the same quota events; per-response quota headers remain chat-completions-only and `/v1/quota` polling is unchanged. SSE cost comments that carry an absolute `allowance_remaining_usd` now update the credit balance directly on both surfaces.

### Patch Changes

- 2117f48: fix: remove model-id aliases that should have been dropped with the provider config section

  The provider no longer appends alias entries (HuggingFace-style ids such as `zai-org/GLM-5.2-FP8`) to the catalog; only canonical ids are registered. Aliases were unconditional leftovers from the config toggles removed earlier. Sessions pinned to an alias id must re-select the canonical model. Stale alias entries persisted in `~/.pi/agent/models-store.json` age out via the existing TTL/refresh path; no store migration is needed.

- abdb896: Update the Neuralwatt fallback model catalog with the DeepSeek V4 Flash Speed variant.

## 0.15.4

### Patch Changes

- 45373d6: Take flex model pricing from the API's already-discounted values instead of applying a local 0.65 multiplier at catalog build time.
- 48b331e: Sync the offline fallback model table with the live Neuralwatt API: remove GLM-5.2 and its variants (gone upstream), add glm-5.3-flash(-flex) and qwen-3.8-27b(-flex), and add flex variants for glm-5.3 and qwen3.6-35b.
- db99586: Type the new `service_tier`, `flex_discount_multiplier` (models) and `legacy_credits_usd`, `new_credits_usd` (quota balance) API fields.
- 96b01f4: Resolve the overage billing rate from the subscription plan and billing interval (per-plan $7.00–$8.50/kWh, $10/kWh pay-as-you-go, Standard monthly rate as fallback) instead of a flat $5/kWh.

## 0.15.3

### Patch Changes

- 51f9dbf: fix: exclude embeddings model from catalog and harden resolveMaxTokens
- d15f9c8: Make the model-store cache scaffold-aware. A fresh entry persisted without a key only carries the public scope, so logged-in users never saw preview, grant-gated, or private models — and a key-scoped entry could be replayed for an anonymous user. Each refresh now stamps the persisted entry with the scope it was fetched under (`public` / `key v1`) and treats a scope mismatch as stale: keyed refreshes bypass anonymous entries, anonymous refreshes and cache-only boots no longer replay key-scoped entries, and fresh same-scope entries still skip the network. Legacy entries without a stamp re-fetch once and are restamped. Supersedes the behavior proposed in #90.
- 76b4464: Remove the 327,680 context-window override from the Kimi K3 family. The endpoint no longer rejects requests above 327,680 tokens; both `/v1/models` (`max_model_len`, `limits.max_context_length`) and the live endpoints now agree on 1,048,560 for `kimi-k3`, `kimi-k3-fast`, and `kimi-k3-flex`. The fallback table and drift check follow the API again.

## 0.15.2

### Patch Changes

- d11a13b: Add `glm-5.3` to the offline fallback model table to match the live Neuralwatt API: GLM-5.2 pricing parity (1.45/4.5/0.145), 1M context, mandatory reasoning with `max`/`high`/`low` efforts and no `off` level.

## 0.15.1

### Patch Changes

- bb3898c: Stop the "legacy model IDs are disabled" warning from reappearing on every startup.

  The `disable-legacy-model-ids-by-default` migration gated on the absence of a top-level `includeLegacyModelIds` key instead of the stamped config version. On any already-nested config that key is always absent, so the migration re-ran each load: it re-injected the key, the flat-to-nested migration stripped it back out, the config was rewritten, and the warning fired again. The migration is removed because nothing reads `includeLegacyModelIds` anymore.

- 7a017cb: Sync the Kimi K2.7 Code fallback reasoning metadata with the live API.

  The API now reports mandatory reasoning with no selectable efforts (`supported_efforts: []`) for the Kimi K2.7 Code family, so every thinking level is nulled out instead of falling back to a high-only map.

## 0.15.0

### Minor Changes

- b3caf85: Build the model catalog from the live `/v1/models` response instead of local visibility buckets.

  Model refresh now fetches anonymously when no API key is configured, builds the catalog with overrides for Flex pricing, Kimi K3 context, Qwen chat-template compatibility, and aliases, persists successful results, and falls back to the bundled public models on failure. The `provider.includeLegacyModelIds`, `provider.includeAliasedModelIds`, and `provider.includeEarlyAccessModels` settings are removed because model visibility now comes from the API.

## 0.14.2

### Patch Changes

- bb8ac4f: Keep Neuralwatt listed in `/model` without an API key. `check` returned `undefined` when no key existed, so pi's availability gate filtered the provider out even though `resolve` already falls back to an anonymous credential (anonymous playground traffic authenticates at stream time, and aperture proxy mode authenticates gateway-side). `check` now returns that same anonymous credential.
- c02410e: Add Qwen3.8 27B FP8 as an early-access model

  Qwen/Qwen3.8-27B-FP8 is a pre-release dense 27B vision-language model with
  MTP speculative decoding and native 262K context, served on 2x H200. It is
  returned by the authenticated /v1/models catalog but absent from the public
  endpoint, so it is gated by `provider.includeEarlyAccessModels`. Binary
  thinking is toggled through `chat_template_kwargs.enable_thinking`
  (`thinkingFormat: "chat-template"`); the API exposes no `reasoning` block, so
  the thinking level map is the high-only fallback with `off: null`.

  https://huggingface.co/Qwen/Qwen3.8-27B-FP8

## 0.14.1

### Patch Changes

- 266caa8: Cap all Kimi K3 variants (`kimi-k3`, `kimi-k3-fast`, `kimi-k3-flex`) at the 327,680-token serving limit. The API advertises a 1,048,560-token context with no output cap, but the endpoint rejects requests above 327,680 total tokens with a 400, and Pi's derived `max_completion_tokens` (context window minus prompt tokens) overshot the cap. The drift check now whitelists this intentional divergence via `CONTEXT_WINDOW_OVERRIDES` and flags it as stale once the API metadata matches the serving limit again.

## 0.14.0

### Minor Changes

- 36ece2d: Register the Neuralwatt provider as a complete pi-ai `Provider` via `pi.registerProvider(provider)` instead of the name-plus-config form, with auth resolution that falls back to an anonymous credential so the model catalog refreshes without an API key.

## 0.13.0

### Minor Changes

- d58a55f: Derive reasoning levels from the endpoint's `supported_efforts`.

  `thinkingLevelMap` is now built by identity from each model's
  `metadata.reasoning.supported_efforts` (plus `mandatory`) via a single
  `buildThinkingLevelMap` helper, instead of hand-tuned per-family constants.
  Early-access models read the live `metadata.reasoning` block through the same
  helper. `default_effort` and `effort_aliases` are no longer consumed.

  Behavior changes for the public catalog:

  - DeepSeek V4 Flash: `low` is no longer exposed (the API aliases it to `high`;
    identity mapping drops it).
  - Kimi K3: `off` is now exposed (`mandatory: false` upstream).
  - Kimi K2.7 Code: high-only fallback map, unchanged in effect.

## 0.12.1

### Patch Changes

- b1547c9: Sync hardcoded model metadata with the live Neuralwatt catalog:

  - `gemma-4-31b` is now a reasoning model. Its chat template takes a boolean
    rather than a graded effort, so it exposes a single Pi thinking level at
    `max` (the model's only depth, since every non-`none` value resolves to
    `max`). It does not reason by default but produces reasoning traces when
    asked.
  - `glm-5.2-fast`, `glm-5.2-short-fast`, and `glm-5.2-short-fast-flex` are now
    reasoning models. The `-fast` pin disables thinking by default but keeps the
    parent's full `high`/`max`/`none` contract, so sending `reasoning_effort`
    re-enables thinking for that request. They now inherit the family's
    `thinkingLevelMap`; `kimi-k3-fast` stays non-reasoning because its pin
    survives the effort parameter.
  - Add the `kimi-k3-flex` Flex variant, billed at the 65% Flex multiplier.

## 0.12.0

### Minor Changes

- fbd1b1c: Adopt `@aliou/pi-utils-settings` 0.19.1 versioned migrations.

  Bumps the dependency and adds semver `version` strings to all config migrations, leaving their content-based `shouldRun` gates intact. Switches schema generation to `pi-settings-schema`.

- 32ba87a: Add an `X-NW-Conversation-ID` header (set to the active Pi session id) to every Neuralwatt request so the gateway can correlate requests within a session.

## 0.11.4

### Patch Changes

- fcec3d3: Correct two model-catalog drifts found by the live API diff test.

  - `kimi-k2.7-code-fast` now declares `reasoning: true`. K2.7 Code cannot disable thinking; the `-fast` variant caps the reasoning budget (~64 tokens) rather than turning it off. Confirmed at runtime: the response includes populated `reasoning_content`. The variant inherits the family's binary thinking map (`high: "high"`, `off: null`).
  - Add `deepseek-v4-flash-flex`, the Flex-tier variant of DeepSeek V4 Flash. Same model, context window (1,048,560), output cap (65,536), and pricing as standard, declared with `costMultiplier: FLEX_COST_MULTIPLIER` for the 35% streaming discount. Runtime request confirmed.

  No cost changes: authenticated catalog prices match the hardcoded definitions for all models.

## 0.11.3

### Patch Changes

- 07eba55: Add Pi coding-agent 0.84 compatibility for the Neuralwatt model refresh: catalog reads and persistence now go through a runtime shape-detection shim (`src/refresh-store-compat.ts`) that uses the 0.84 `context.stored` snapshot and `context.publish({ persist })` transaction when available, and falls back to the legacy `context.store` read/write on older hosts. Early-access behavior is unchanged: the baseline catalog is persisted and returned when early access is off, cached early-access models merge with the static config when offline, and the full effective catalog persists after a successful network refresh. Abort handling is preserved. The `@earendil-works/pi-coding-agent`, `@earendil-works/pi-ai`, and `@earendil-works/pi-tui` peer ranges keep their existing floors and now also support 0.84.

## 0.11.2

### Patch Changes

- b6aabd5: Sync the model lineup with the latest Neuralwatt changes.

  - **Kimi K3 is now public**: graduated from early-access to the public catalog
    (still in preview with limited concurrency). Moved from `early-access.ts`
    to `public-models.ts` with its `-fast` variant (thinking disabled shorthand).
  - **Kimi K2.6 retired** (8/3): removed from public models, added to legacy
    aliases redirecting to Kimi K2.7 Code.
  - **Qwen 3.5 retired** (8/3): removed from public models, added to legacy
    aliases redirecting to Qwen 3.6.
  - **DeepSeek V4 Flash 0731 weights**: updated comment to note the new
    checkpoint; no routing change needed (automatic).
  - **Cache pricing at 10%**: already applied in the prior sync; DeepSeek V4
    Flash remains the exception at 20% of input rate.
  - **Flex drift test fix**: the API now advertises flex variants at standard
    pricing (the 35% discount is billing-time only), so the drift test skips
    price comparisons for flex models while still checking limits and
    capabilities.

- 117d234: Fix stale `ExtensionContext` crash in `quota-warnings` after session replacement. Both `quota-warnings` and `sub-bar-integration` captured the session ctx in a module-level variable and dereferenced it inside the shared-bus `neuralwatt:quotas:updated` handler; after `newSession`/`fork`/`switchSession`/`reload`, pi invalidates captured session-bound ctx and the deref threw. The quota subscription is now session-scoped: it subscribes in `session_start` (capturing the fresh ctx in the closure) and unsubscribes in `session_shutdown`, so the handler never runs with a stale ctx.

## 0.11.1

### Patch Changes

- 96a75e8: Move the binary-thinking families (Kimi K2.6, Kimi K2.7 Code, Qwen3.5 397B,
  Qwen3.6 35B) off the placeholder `medium` level. Moonshot documents no
  `reasoning_effort` support for Kimi K2.x (thinking is a binary on/off
  toggle, always-on for K2.7 Code), and Alibaba documents no
  `reasoning_effort` field for Qwen3.5/3.6 (hybrid `enable_thinking` only).
  The shared binary-thinking map now exposes a single `high` level, which
  stands in for standard full thinking, instead of an arbitrary `medium`.
  Not yet verified against the Neuralwatt gateway (no API key available).
- 62d611e: Fix the DeepSeek V4 Flash thinking level map. The entry exposed Pi's
  `minimal` and `medium` levels mapped to `low`/`medium`, but DeepSeek
  documents V4 Flash as accepting only `low`, `high`, and `max`
  `reasoning_effort` values (default `high`) — there is no `medium` tier.
  Pi's `low`/`high`/`max` now map directly, `off` still disables thinking,
  and `minimal`/`medium`/`xhigh` are unsupported holes. Not yet verified
  against the Neuralwatt gateway (no API key available); the map follows the
  official DeepSeek V4 thinking-mode docs.
- 45e5d01: Sync model pricing with the live Neuralwatt catalog.

  Cache-read prices dropped across families (glm-5.2 0.3625 -> 0.145,
  kimi-k2.6 0.1725 -> 0.069, kimi-k2.7-code 0.2375 -> 0.095,
  qwen3.5-397b 0.1725 -> 0.069, qwen3.6-35b 0.0725 -> 0.029, gemma-4-31b
  0.036 -> 0.0144), and DeepSeek V4 Flash moved to public pricing
  (input 0.104 -> 0.14, output 0.207 -> 0.28, cacheRead 0.026 -> 0.028).

  The drift test now also recognizes creator-scoped alias IDs from
  `aliases.ts`, so the live `deepseek-ai/DeepSeek-V4-Flash` entry no longer
  fails the catalog check.

- 45791ae: Fix the `kimi-k3` thinking level map. The early-access entry inherited the
  generic "binary thinking" fallback (`medium` only), but Moonshot documents
  K3 as always-reasoning with `reasoning_effort` values `low`, `high`, and
  `max` (default `max`). Pi's `low`/`high`/`max` now map to the provider
  values, and `off`, `minimal`, `medium`, and `xhigh` are unsupported holes.
  Verified against the Neuralwatt gateway: the authenticated catalog reports
  `capabilities.reasoning_effort: true` for `kimi-k3`, and requests with
  `reasoning_effort` `low`/`high`/`max` succeed with reasoning traces.

## 0.11.0

### Minor Changes

- 4d10d48: Add a separate alias model ID setting for active creator-scoped Neuralwatt model IDs.

## 0.10.6

### Patch Changes

- c553f63: Price `-flex` models at the Flex tier discount.

  Flex variants were priced like their standard counterparts. They are billed at
  65% of standard (35% off), so cost estimates were overstated by more than a
  third. Note that the discount only applies to streaming requests: a
  non-streaming request to a `-flex` model falls back to the standard tier and the
  standard price.

- ba8d520: Correct model output limits and restructure the model catalog.

  `maxTokens` now mirrors the API rule `metadata.limits.max_output_tokens ?? max_model_len`
  instead of defaulting to 65536. This raises the output cap on `glm-5.2`,
  `glm-5.2-fast`, `glm-5.2-flex`, `kimi-k2.6{,-fast,-flex}`, `kimi-k2.7-code{,-flex}`,
  `qwen3.5-397b{,-fast}`, `qwen3.6-35b{,-fast}`, and early-access `kimi-k3`; it lowers
  `glm-5.2-short-flex` and `glm-5.2-short-fast-flex` to their real 32000 cap.

  Flex variants now cost 65% of their standard counterpart, matching the documented
  35% Flex tier discount.

  Adds `kimi-k2.7-code-fast`. Public models are now declared as a family/variant
  table built by a shared builder that early-access model discovery reuses, and the drift
  test enforces the `maxTokens` rule and skips when the API is unreachable.

- 620ce1c: Rename "hidden models" to "early access models".

  These models are not hidden, they are pre-release: Neuralwatt ships them to
  authorized accounts first and most go public later.

  `provider.includeHiddenModels` is now `provider.includeEarlyAccessModels`.
  Existing configs are rewritten on load.

## 0.10.5

### Patch Changes

- f167e39: Add Kimi K3 to the hidden catalog, move DeepSeek V4 Flash to the public catalog
  with Neuralwatt's published metadata, and retain Gemma 4 31B's former model ID
  as a legacy alias.

## 0.10.4

### Patch Changes

- 576fdde: Add the early-access DeepSeek V4 Flash model to the hidden catalog and refresh
  the public Neuralwatt model metadata.

## 0.10.3

### Patch Changes

- eb21c5c: Quota warnings now progress through the billing stages and compute overage cap progress instead of emitting a binary "in overage" alert.

  - Subscribed in overage with a cap: warn about overage cap progress, derived from (kwh_used - kwh_included) at $5/kWh. Credits are skipped because a cap means they're never reached.
  - Subscribed in overage with no cap, or cap exhausted: fall through to balance credits.
  - Unsubscribed with a cap: warn about overage cap progress, billed at $10/kWh.
  - Each stage uses its own alert key so a later stage suppresses the earlier one instead of re-reporting a depleted pool.
  - Usage totals (monthly/lifetime USD) are no longer used as a threshold basis; they're not directly tied to the subscription kWh quota.

## 0.10.2

### Patch Changes

- ad8c81b: Expose Gemma 4 31B in the public Neuralwatt model catalog.

## 0.10.1

### Patch Changes

- 935def8: Add the API-omitted Gemma 4 31B model to hidden-model discovery.

## 0.10.0

### Minor Changes

- 970c4de: Expose Pi's `max` thinking level (introduced in Pi 0.80.6) on GLM-5.2 reasoning models. GLM-5.2 natively supports `high` and `max` reasoning efforts, so Pi's `max` level now maps directly to the provider's `max` value; `xhigh` is marked as an unsupported hole between `high` and `max`. Verified `reasoning_effort: "max"` against the Neuralwatt API (glm-5.2 produces extended thinking). Peer dependency range tightened to `>=0.80.6` for the Pi core packages since the source now references the `max` thinking level.

## 0.9.0

### Minor Changes

- ad515e8: Update to Pi 0.80.8 provider authentication and refreshable model catalogs. Cache the complete Neuralwatt catalog through Pi's model store and preserve stale hidden models when refresh fails.

## 0.8.1

### Patch Changes

- a3d331b: Suppress repeated Neuralwatt quota warnings by applying the 60-minute cooldown to repeated critical warnings and throttling SSE quota emissions.

## 0.8.0

### Minor Changes

- e5e562a: Migrate Neuralwatt settings to nested per-feature configuration.

  Old flat config is migrated automatically, and a backup file is written next to the migrated config. Feature behavior is unchanged.

## 0.7.6

### Patch Changes

- d707a7e: Add public Neuralwatt flex model variants.
- ed64814: Remove deprecated Kimi K2.5 and Kimi K2.5 Fast from public model list, add as legacy aliases to Kimi K2.6

## 0.7.5

### Patch Changes

- 0d33249: Fix reasoning disable for glm-5.2 and glm-5.2-short. The `thinkingLevelMap` had no `off` entry, so turning thinking off sent no `reasoning_effort` and the model fell back to its default (reasoning on). Verified against the API that `reasoning_effort: "none"` produces zero reasoning content for both models; mapped `off: "none"` accordingly.

## 0.7.4

### Patch Changes

- cf60c30: Fix "No models match pattern" warning for models that graduated from hidden to public.
  A stale hidden-models cache could register newly public models twice, making Pi treat the scoped model as ambiguous. Now hidden models are deduped against the public list at registration, and `session_start` always rewrites the cache (even when empty) and re-registers the provider so graduated entries are purged.

## 0.7.3

### Patch Changes

- 42012c9: Add glm-5.2-short and glm-5.2-short-fast as public models (they graduated from private/hidden to the public /v1/models list).
- dc41261: Fix rate-limit errors always showing the generic fallback message.

  `wrapNeuralwattStreamSimple` captures 429 headers and formats a detailed,
  layer-specific message (e.g. "Concurrent request limit reached (6/5 active,
  user-scoped)"). But the `message_end` handler then overwrote any error
  containing "429" with "Neuralwatt rate limit reached, but Pi did not receive
  layer-specific rate-limit headers" — clobbering the wrap's output.

  The fallback only fired because `after_provider_response` never observes 429s:
  the OpenAI SDK throws before Pi's `onResponse` hook runs, so
  `pendingRateLimitInfo` is always undefined for 429s.

  Now skip the fallback when the wrap has already formatted a message (detected
  via the `429 rate limit:` prefix). The fallback is retained only for genuinely
  headerless 429s (e.g. anonymous playground limits, or infra in front of
  Neuralwatt).

## 0.7.2

### Patch Changes

- 6338c0a: Fix "No models match pattern" warnings for scoped hidden models.

  Hidden models were fetched inside `session_start`, but Pi validates scoped
  models during startup before `session_start` fires, so saved scoped entries
  like `neuralwatt/glm-5.2-short` warned every launch.

  Switch to stale-while-revalidate: the provider extension factory synchronously
  restores the previous session's fetch from
  `~/.pi/agent/cache/neuralwatt-hidden-models.json` so the provider is registered
  with hidden models at load time. `session_start` revalidates from the live API,
  writes the cache back, and re-registers the provider. First run with no cache
  still warns once.

## 0.7.1

### Patch Changes

- 83ad6f8: Convert `glm-5.1` into a legacy alias of `glm-5.2`. GLM-5.1 is fully deprecated on Neuralwatt and now serves the GLM-5.2 deployment via server redirect. Aliasing inherits GLM-5.2's reasoning depths (high, max) and pricing; the latter is expected to converge as the redirect rolls out. The standalone `glm-5.1` canonical entry is removed. `glm-5.1-fast` is unchanged.
- 5f62126: Reorganize Neuralwatt models into public, legacy, and hidden sections.

  - Move model definitions into `src/extensions/provider/models/` with separate files for public models, legacy aliases, and hidden-model discovery.
  - Add an `includeHiddenModels` setting (default `false`) that fetches accessible-but-unadvertised models from the authenticated `/v1/models` endpoint once per session start.
  - Move Neuralwatt API client calls into `src/lib/neuralwatt-api.ts`.
  - Update public model `cacheRead` pricing and move phased-out GLM-5.1 IDs to legacy aliases.

## 0.7.0

### Minor Changes

- 9384557: Handle Neuralwatt stream rate limits before the OpenAI SDK drops response headers. Show layer-specific 429 messages, keep Pi auto-retry detection working, and parse SSE quota comments for live quota updates.

### Patch Changes

- 57e5ac2: Sync model list with live Neuralwatt API. Remove deprecated glm-5-fast (no longer served). Fix zai-org/GLM-5.1-FP8 context window from 202736 to 1048560 (matches the GLM-5.2-backed 1048K deployment).
- 7ba08db: Sync model list with live Neuralwatt API. Add glm-5.2-fast and promote zai-org/GLM-5.1-FP8 from legacy alias to a standalone canonical entry (now serving a GLM-5.2 test build). Update glm-5.1 and glm-5.1-fast context windows to 1048560 (GLM-5.2-backed, 1048K).

## 0.6.3

### Patch Changes

- 53884f1: Fix GLM-5.2 thinkingLevelMap to match Neuralwatt's reasoning_effort normalization.

  GLM-5.2 has two native reasoning depths (high, max) plus thinking-off. Only expose
  the levels the model actually distinguishes: high -> high, xhigh -> max, and disable
  thinking (null) for minimal/low/medium so users get the behavior the level name implies
  instead of Neuralwatt silently normalizing low/medium to high.

- 56b63c1: Fix Kimi K2.7 Code model ID to match the Neuralwatt /v1/models listing.

  The live API exposes this model as `kimi-k2.7-code` (lowercase, no namespace),
  not `moonshotai/Kimi-K2.7-Code`. The previous ID caused the models validation
  test to report it as missing and prevented requests from routing correctly.

## 0.6.2

### Patch Changes

- 1b208ed: Add GLM-5.2 model (ZhipuAI, 1M context, reasoning with reasoning_effort)

## 0.6.1

### Patch Changes

- 1dece73: Mark Kimi K2.7 Code as thinking-only by setting `off` to `null` in its `thinkingLevelMap`.

## 0.6.0

### Minor Changes

- 64a0791: Add a setting for showing legacy Neuralwatt model IDs. Legacy IDs now default to disabled, and existing config files are migrated with a notice pointing users to `/neuralwatt:settings`.

### Patch Changes

- 2d60a83: Add Kimi K2.7 Code model

## 0.5.3

### Patch Changes

- c68086f: Update Neuralwatt model metadata and keep legacy quantized model IDs as temporary aliases.

## 0.5.2

### Patch Changes

- 30805b8: Add Devstral tool-result role ordering compatibility.

## 0.5.1

### Patch Changes

- 41f28c5: Update the Neuralwatt provider API key configuration for Pi 0.77.0 env interpolation rules.
- 575a9e3: Update Pi package metadata and local type-checking dependencies for Pi 0.77.0.

## 0.5.0

### Minor Changes

- 3c467b3: Remove live model sync from provider endpoint. Models are now purely hardcoded in `src/extensions/provider/models.ts` and validated against the Neuralwatt `/v1/models` API at test time.

  Removed:

  - `src/lib/fetch-models.ts` (live model fetch + `mapApiModel`)
  - `src/utils/is-offline.ts` and its test (only used by fetch flow)
  - `src/extensions/provider/provider-payload.ts` (`buildModelsPayload` wrapper)
  - `NeuralwattModelConfig` type extension (uses `ProviderModelConfig` directly)
  - `fast` field on model entries
  - Live re-registration on `session_start`

  Simplified:

  - `NEURALWATT_MODELS_CACHE` → `NEURALWATT_MODELS`
  - Provider registers once on startup with hardcoded list
  - Tests now fetch live API and compare prices, context windows, reasoning, vision, and model existence

### Patch Changes

- c10a189: Add `requiresReasoningContentOnAssistantMessages` compat flag for reasoning models. Neuralwatt docs confirm these models need `reasoning_content` on replayed assistant turns to preserve chain-of-thought across turns in agentic conversations.

## 0.4.2

### Patch Changes

- 391bac0: Update Qwen3.6 model pricing from live Neuralwatt metadata.

## 0.4.1

### Patch Changes

- 023320c: Update contextWindow values to match live API max_model_len for all 14 models

## 0.4.0

### Minor Changes

- 2b6e1ec: Migrate Pi core package dependencies from `@mariozechner/*` to `@earendil-works/*` namespace.

  - `@mariozechner/pi-coding-agent` → `@earendil-works/pi-coding-agent` 0.74.0
  - `@mariozechner/pi-tui` → `@earendil-works/pi-tui` 0.74.0
  - `@aliou/pi-utils-settings` bumped to `^0.15.0`
  - `@aliou/pi-utils-ui` bumped to `^0.4.0`

### Patch Changes

- 85389e7: Normalize Neuralwatt context overflow errors so Pi can trigger native auto-compaction and retry.

## 0.3.0

### Minor Changes

- 5e722f6: Update Pi dependencies to 0.72.0 and migrate reasoning model controls to `thinkingLevelMap`.

### Patch Changes

- 9034be4: Respect `PI_OFFLINE` environment variable. Live model fetching on session start is now skipped when `PI_OFFLINE` is set to `1`, `true`, or `yes`, keeping the hardcoded cache active.

## 0.2.0

### Minor Changes

- 6f4672e: Fetch live models from Neuralwatt API on session start. The extension registers with a hardcoded model cache immediately on startup, then fetches `/v1/models` on session start and re-registers the provider with live data (including pricing, capabilities, and limits from the new API metadata). A notification is shown when live models differ from the cache. Falls back to the hardcoded cache if the fetch fails.

### Patch Changes

- 0669972: Align model definitions with Neuralwatt API metadata: set reasoning true for GPT-OSS 20B, set reasoning false for Kimi K2.6 Fast, and remove unsupported supportsReasoningEffort from GLM-5.1, Kimi K2.5, Kimi K2.6, MiniMax M2.5, Qwen3.5 397B, and Qwen3.6 35B. Add supportsReasoningEffort to GPT-OSS 20B.

## 0.1.2

### Patch Changes

- 579e814: Add Kimi K2.6 and Kimi K2.6 Fast models, remove stale qwen3.5-35b-fast

## 0.1.1

### Patch Changes

- 236264a: Fix settings documentation in README.

## 0.1.0

### Minor Changes

- 6b95048: Initial release of pi-neuralwatt — Neuralwatt inference API provider with energy transparency.

## 0.0.1

### Patch Changes

- Initial release
