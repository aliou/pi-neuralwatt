import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import {
  isNamedFlexTier,
  type NamedFlexTier,
} from "../../src/models/flex-tiers";
import { toggleFlexMode } from "./flex-mode";

export function registerFlexModeCommand(
  pi: ExtensionAPI,
  getPreferredTier: () => NamedFlexTier,
): void {
  pi.registerCommand("neuralwatt:flex", {
    description:
      "Toggle Flex mode; optionally pass flex-10, flex-35, or flex-50",
    handler: async (args, ctx) => {
      const value = args.trim();
      if (value && !isNamedFlexTier(value)) {
        ctx.ui.notify(
          "Neuralwatt: flex tier must be flex-10, flex-35, or flex-50",
          "error",
        );
        return;
      }
      const tier = value && isNamedFlexTier(value) ? value : undefined;
      const result = await toggleFlexMode(pi, ctx, getPreferredTier(), tier);
      switch (result.status) {
        case "toggled":
          ctx.ui.notify(
            `Neuralwatt: flex mode ${result.enabled ? "enabled" : "disabled"}`,
            "info",
          );
          return;
        case "unresolved-model":
          ctx.ui.notify(
            result.virtual
              ? "Neuralwatt: flex mode requires a routed virtual model"
              : "Neuralwatt: flex mode requires a selected model",
            "error",
          );
          return;
        case "missing-variant":
          ctx.ui.notify(
            `Neuralwatt: ${result.variant} variant is unavailable for ${result.modelName}`,
            "error",
          );
          return;
        case "switch-failed":
          ctx.ui.notify("Neuralwatt: could not switch models", "error");
      }
    },
  });
}
