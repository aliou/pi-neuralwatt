---
"@aliou/pi-neuralwatt": patch
"@aliou/pi-neuralwatt-provider": patch
"@aliou/neuralwatt-client": patch
---

Split the repository into a pnpm workspace: the library surface moves to `@aliou/pi-neuralwatt-provider` and `@aliou/neuralwatt-client`, the coding-agent package moves to `packages/pi` with its `/provider` export kept as a shim,.
