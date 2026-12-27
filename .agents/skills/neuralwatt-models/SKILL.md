---
name: neuralwatt-models
description: Update the offline fallback model table for the pi-neuralwatt extension. Use when adding or refreshing entries in packages/pi-neuralwatt-core/src/models/public-models.ts, checking Neuralwatt model availability, or syncing the fallback with the live Neuralwatt API.
---

# Update Neuralwatt fallback models

Keep `packages/pi-neuralwatt-core/src/models/public-models.ts` in sync with the live
Neuralwatt API. This file is the offline fallback for first start; the live
catalog is built from the API at runtime by `packages/pi-neuralwatt-core/src/models/catalog.ts`.

`public-models.ts` is a declarative family/variant table. Each family holds
shared pricing, modalities, and `reasoningMetadata`; each variant (`-fast`,
`-flex`, `-short`, ...) only declares `id`, `name`, `contextWindow`,
`maxOutputTokens`, `reasoning`, and any override. `buildNeuralwattFamily` in
`packages/pi-neuralwatt-core/src/models/build.ts` turns those into `NeuralwattCompiledModel`
values. Add variants to the existing family rather than copying a full model
literal.

## Default behavior

Take initiative.

Do not start by asking which model to update. First detect drift, then update whatever needs updating:

1. Fetch live model data from `https://api.neuralwatt.com/v1/models`.
2. Read the current fallback definitions in `packages/pi-neuralwatt-core/src/models/public-models.ts`.
3. Check Neuralwatt portal pages for pricing and capabilities when model additions or pricing/capability changes are needed.
4. Reconcile the differences.
5. Edit `packages/pi-neuralwatt-core/src/models/public-models.ts`.
6. Run the relevant tests.
7. Create a changeset when model metadata changed.
8. Commit only the relevant files.

Only ask the user if there is a real blocker, such as an unreachable source, missing credentials for runtime validation, or conflicting evidence you cannot resolve.

Do not push.

## Sources of truth

Use these in order:

1. Neuralwatt models endpoint: `https://api.neuralwatt.com/v1/models`
2. Drift reported by `pnpm check:models` (runs in `packages/pi-neuralwatt-core`) (`packages/pi-neuralwatt-core/scripts/check-models.ts`)
3. Neuralwatt changelog JSON Feed: `https://portal.neuralwatt.com/changelog.json` (human page: `https://portal.neuralwatt.com/changelog`). Announces model additions, alias moves, deprecations, pricing, and API behavior changes before or as they land. Cross-check an announcement against `/v1/models` and a live call before acting on it — announced dates can pass without the change shipping.
4. Neuralwatt portal pages:
   - `https://docs.neuralwatt.com/api/models.md`
   - `https://docs.neuralwatt.com/billing/faq.md`
5. Neuralwatt runtime behavior via direct `chat/completions` calls when needed
6. Existing fallback definitions for fields the live sources do not expose

Status and availability: `https://neuralwatt.betteruptime.com` is the human status page (no machine JSON API); `https://api.neuralwatt.com/health` is the machine health probe. A model answering `503` ("All servers for model ... are currently unavailable") is a capacity incident, not removal — recheck later before deleting it from the fallback. Classifier aliases can also disappear from the `/v1/models` listing while still served on `/v1/systemone`; see the classifier comparison in `scripts/check-models.ts`.

## Required workflow

### 1) Inspect current definitions

Read:

- `packages/pi-neuralwatt-core/src/models/public-models.ts`
- `packages/pi-neuralwatt-core/src/models/catalog.ts` (override maps for context caps, compat)
- `packages/pi-neuralwatt-core/scripts/check-models.ts` (the drift comparison logic)

Use the current file shape and comments as the formatting baseline.

Run `pnpm check:models` (runs in `packages/pi-neuralwatt-core`) to see current drift against the live API. It exits 1
with a markdown report when the fallback has drifted, 0 when it matches. This
is the same check the `model-sync` workflow runs twice daily to open an issue.
The fallback is only the first-start seed, so drift is not a build blocker.

### 2) Fetch Neuralwatt endpoint data

Query the full model list, then inspect affected models.

Without an API key:

```bash
curl -s https://api.neuralwatt.com/v1/models \
  | jq '.data[] | {id, owned_by, max_model_len}'
```

With an API key, if `NEURALWATT_API_KEY` is available:

```bash
curl -s -H "Authorization: Bearer $NEURALWATT_API_KEY" https://api.neuralwatt.com/v1/models \
  | jq '.data[] | {id, owned_by, max_model_len}'
```

Useful narrow query:

```bash
curl -s https://api.neuralwatt.com/v1/models \
  | jq '.data[] | select(.id==$id) | {
      id,
      metadata: {provider: .metadata.provider, huggingface_id: .metadata.huggingface_id},
      owned_by,
      max_model_len
    }' --arg id 'provider/model-id'
```

### 3) Check portal data when needed

For pricing and capabilities, check:

- `https://docs.neuralwatt.com/billing/faq.md`
- `https://docs.neuralwatt.com/api/models.md`

Use browser/page extraction if needed. Do not invent pricing, image support, reasoning support, or max output tokens from the model name alone.

## Field mapping

The `/v1/models` endpoint returns `metadata` with pricing, capabilities, and limits. When available, map from the API:

From top-level fields:
- `id`
- `max_model_len` -> `contextWindow`
- `owned_by` -> used to detect fast variants (`owned_by === "neuralwatt"`)

From `metadata.pricing`:
- `input_per_million` -> `cost.input`
- `output_per_million` -> `cost.output`
- `cached_input_per_million` -> `cost.cacheRead`
- `cached_output_per_million` -> `cost.cacheWrite`

From `metadata.capabilities`:
- `vision` -> `input` (true = `["text", "image"]`, false = `["text"]`)
- `reasoning` -> `reasoning`
- `reasoning.supported_efforts` + `reasoning.mandatory` -> the Pi `thinkingLevelMap` via `buildThinkingLevelMap` (identity, no aliasing)
- `reasoning.effort_aliases` -> also snapshot it: the anthropic-messages surface map (`buildAnthropicThinkingLevelMap`) resolves unsupported Pi levels through aliases onto native vLLM efforts
- `developer_role` -> confirm `supportsDeveloperRole: false`

From `metadata.limits`:
- `max_output_tokens` -> `maxTokens` (null = use `max_model_len`; never invent a cap)

From `metadata`:
- `display_name` -> `name`
- `deprecated` -> skip model if true
- `pricing_tbd` -> skip model if true

Flex variants (`-flex`) are the same model, context window, and output cap as the
standard variant, admitted on spare capacity. The API lists them at discounted
prices, so declare fallback variants with `costMultiplier: 0.65` rather than
copying prices. A non-streaming request to a `-flex` model silently falls back
to standard tier and standard price. See https://docs.neuralwatt.com/guides/flex-tier.md.

System One classifier models (`metadata.capabilities.task === "decision"`)
live in `NEURALWATT_CLASSIFIERS` in the same file as plain literals — the
family/variant table and `buildNeuralwattFamily` are chat-only. Classifiers
have no reasoning, compat, or output tokens; `cost.cacheWrite` mirrors the
API's `cached_output_per_million ?? 0`. `pnpm check:models` (runs in `packages/pi-neuralwatt-core`) compares both
tables, each against its own `task` partition of the API.

All Neuralwatt models keep the provider compatibility defaults:

```ts
compat: {
  supportsDeveloperRole: false,
  maxTokensField: "max_tokens",
}
```

Reasoning models assign `thinkingLevelMap` at the model level. The map is derived
from the endpoint's `metadata.reasoning.supported_efforts` via `buildThinkingLevelMap`
in `packages/pi-neuralwatt-core/src/models/build.ts`. Do not hand-write `thinkingLevelMap`
literals on families. When the API exposes no `reasoning` block for a reasoning
model, omit `reasoningMetadata` so the helper falls back to a high-only map with
`off: null`.

## Decision rules

- Start from test failures, but update all clearly stale entries you find in the same pass.
- Add new models when the Neuralwatt endpoint exposes them and they fit the existing provider scope.
- Remove models only when they are truly gone from Neuralwatt, not because of a temporary fetch issue.
- Set `contextWindow` from `max_model_len` on the Neuralwatt endpoint.
- Keep pricing from the portal or existing pricing when the portal has not changed.
- Set `maxTokens` to `metadata.limits.max_output_tokens ?? max_model_len`. Use `resolveMaxTokens` in `packages/pi-neuralwatt-core/src/models/build.ts`.
- Derive `thinkingLevelMap` from `metadata.reasoning` via `buildThinkingLevelMap`.
- Keep `reasoning`, `input`, and `fast` from portal/runtime evidence or existing conventions when the API does not expose them.
- Do not add `compat` fields beyond current repo conventions unless live behavior requires it.
- Do not ask the user which models to update unless there is a true ambiguity you cannot resolve.

## Required runtime checks

Do not rely only on metadata for `reasoning` or multimodal support when the evidence is mixed or when adding a new model with unclear behavior.

Use the environment variable `NEURALWATT_API_KEY`. Never print it.

### Reasoning check

```bash
curl -sS https://api.neuralwatt.com/v1/chat/completions \
  -H "Authorization: Bearer $NEURALWATT_API_KEY" \
  -H 'Content-Type: application/json' \
  -d @- <<'JSON'
{
  "model": "provider/model-id",
  "messages": [{"role": "user", "content": "Reply with ok"}],
  "reasoning_effort": "low",
  "max_tokens": 64
}
JSON
```

Treat `reasoning` as supported if the request succeeds and clearly accepts reasoning mode.

### Image input check

```bash
curl -sS https://api.neuralwatt.com/v1/chat/completions \
  -H "Authorization: Bearer $NEURALWATT_API_KEY" \
  -H 'Content-Type: application/json' \
  -d @- <<'JSON'
{
  "model": "mistralai/Devstral-Small-2-24B-Instruct-2512",
  "messages": [
    {
      "role": "user",
      "content": [
        {"type": "text", "text": "What is in this image? Reply in 3 words max."},
        {"type": "image_url", "image_url": {"url": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9WnR0i8AAAAASUVORK5CYII="}}
      ]
    }
  ],
  "max_tokens": 32
}
JSON
```

If Neuralwatt rejects image input, keep `input: ["text"]`.

## Changeset and commit workflow

When model metadata changed:

1. Create a changeset with `pnpm changeset` or write a valid changeset manually.
2. Use a patch bump for model syncs (additions, removals, and metadata updates).
3. Use this changeset summary, followed by one bullet per changed model
   (additions, removals, and notable metadata updates — even a single one
   gets a bullet):

   ```md
   ---
   "@aliou/pi-neuralwatt": patch
   ---

   Sync the offline fallback models with the live Neuralwatt API.

   - Added `nw-decision` (Neuralwatt Decision)
   ```

4. Re-run verification before committing:

```bash
pnpm check:models
pnpm test
pnpm typecheck
pnpm lint
```

5. Check `git status`.
6. Check for open drift issues with `gh issue list --label model-sync --state open`.
7. Commit with the title `chore: sync models for offline use`. When an open
   model-sync issue exists, put `Fixes #N` in the commit body (never the
   title) so the issue closes when the commit reaches `main`. When a
   previous model-sync commit exists in the same push, amend it instead of
   stacking commits. Example body:

   ```text
   Add the new nw-decision tracking alias to NEURALWATT_CLASSIFIERS.

   Fixes #161
   ```

8. Stage only relevant files, usually:
   - `packages/pi-neuralwatt-core/src/models/public-models.ts`
   - `.changeset/*.md`

Never use `git add .` or `git add -A`.

Do not add issue-closing keywords for issues this commit does not fully resolve.

Do not push.

## Output expectations

When done, summarize:

1. Newly added models.
2. Removed models.
3. Corrected model fields, especially context windows, max tokens, pricing, reasoning, or input modalities.
4. Test/check results.
5. Commit hash.

## Known repo paths

Use these exact paths in this repo:

- `packages/pi-neuralwatt-core/src/models/public-models.ts`
- `packages/pi-neuralwatt-core/src/models/catalog.ts`
- `packages/pi-neuralwatt-core/src/models/build.ts`
- `src/models/refresh.ts`
- `src/models/refresh.test.ts`
- `src/models.test.ts` (deterministic invariant + derivation tests)
- `packages/pi-neuralwatt-core/scripts/check-models.ts` (live-API drift check, run on a schedule)
