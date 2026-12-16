---
"@aliou/pi-neuralwatt": patch
---

Sync models for offline use (when not using `PI_OFFLINE=1`, models are synced live from the provider endpoint):

- Added `qwen4-35b` and `qwen4-35b-flex` (Qwen4 35B)
- Added `deepseek-ai/DeepSeek-V4.1-Flash-kestrel-1017` (DeepSeek V4.1 Flash 1017, kestrel-1 snapshot alias)
- `nw-small`/`nw-small-flex` now track Qwen4 35B: 1M context, 262K output, new pricing ($0.06/$0.36/$0.003), updated reasoning contract
