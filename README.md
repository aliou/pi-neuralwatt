# pi-neuralwatt

Pi extension providing a Neuralwatt inference API provider, as a pnpm
workspace:

- `packages/pi` — `@aliou/pi-neuralwatt`, the coding-agent package
- `packages/provider` — `@aliou/pi-neuralwatt-provider`, the standalone
  library factory
- `packages/neuralwatt-client` — `@aliou/neuralwatt-client`, the
  Neuralwatt HTTP API client
- `packages/roam` — `@aliou/pi-roam-neuralwatt`, the Pi Roam plugin
- `packages/pi-neuralwatt-core` — private shared core (catalog, provider
  assembly, API adapters), bundled into the published packages

Run `pnpm install`, `pnpm build` and `pnpm test` from the root.
