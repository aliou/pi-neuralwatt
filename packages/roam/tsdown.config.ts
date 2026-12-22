import { defineConfig } from "tsdown";

export default defineConfig({
	entry: {
		core: "build-core.ts",
		flex: "../pi-neuralwatt-core/src/lib/flex-variant.ts",
	},
	outDir: "dist",
	format: "esm",
	dts: { eager: true },
	tsconfig: "../../tsconfig.base.json",
	deps: {
		alwaysBundle: [/^@aliou\//],
		neverBundle: [/^@earendil-works\//],
	},
	outExtensions: () => ({ js: ".js", dts: ".d.ts" }),
});
