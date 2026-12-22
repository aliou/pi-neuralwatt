import { defineConfig } from "tsdown";

export default defineConfig({
  entry: [
    "extensions/provider/index.ts",
    "extensions/flex-mode/index.ts",
    "extensions/command-quotas/index.ts",
    "extensions/quota-warnings/index.ts",
    "provider.ts",
  ],
  outDir: "dist",
  format: "esm",
  dts: { eager: true },
  outExtensions: () => ({ js: ".js", dts: ".d.ts" }),
});
