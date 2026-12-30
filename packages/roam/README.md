# Neuralwatt

Neuralwatt's models as a first-class provider in Pi Roam. Add it from the
model picker's "Add a model provider" sheet: sign in with a Neuralwatt
API key and the provider's models appear in every model list.

The API key is stored in the Pi's secrets and is never shown or logged.
Discovery is authenticated, so key-scoped models (previews, grants) show
up alongside the public catalog; offline, the built-in model list is
used.

Install from Roam's **Plugins → Add plugin** with
`npm:@aliou/pi-roam-neuralwatt`, or run
`pi-roam plugin install npm:@aliou/pi-roam-neuralwatt`.

## Settings

- **Attribution headers** — send `Referer` and `X-NW-Conversation-ID`
  with each request, so usage is attributed in Neuralwatt's dashboard.
  Per provider, on by default.
- **Preferred Flex tier** — the flex variant the **Toggle Flex**
  command switches to. Per provider, `flex-35` by default.
- **Advanced** — the API base URL (for gateways and proxies; it receives
  the API key and is probed before it is saved) and the request surface
  (OpenAI-compatible or Anthropic-compatible).
- **Sign in again** — replace the API key.

## Composer

The session's command menu (⌘K) offers **Toggle Flex** while the chosen
model and one of its flex variants are both offered: it switches between
the base model and the preferred tier's variant, keeping the thinking
level. The named tiers (`flex-10`, `flex-35`, `flex-50`) also appear as
models of their own in the model picker.

## Development

From the workspace root, `pnpm test:roam` builds the shared code and runs
the plugin's tests. To load a checkout in Roam, run `pnpm build`, then add
the workspace root as a folder source.
