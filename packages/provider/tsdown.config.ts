import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/index.ts"],
  outDir: "dist",
  format: "esm",
  dts: { eager: true },
  outExtensions: () => ({ js: ".js", dts: ".d.ts" }),
});
