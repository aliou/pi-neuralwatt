import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SettingsCommandOptions } from "@aliou/pi-utils-settings";
import type {
  Api,
  Model,
  Provider,
  ProviderResponse,
} from "@earendil-works/pi-ai";
import { normalizeContext } from "@earendil-works/pi-ai/utils/transcript";
import {
  createEventBus,
  type ExtensionCommandContext,
  type ExtensionContext,
  type ExtensionEvent,
  type RegisteredCommand,
  VIRTUAL_MODEL_STATE_ENTRY,
} from "@earendil-works/pi-coding-agent";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { loadExtensions } from "../node_modules/@earendil-works/pi-coding-agent/dist/core/extensions/loader";
import {
  initTheme,
  theme,
} from "../node_modules/@earendil-works/pi-coding-agent/dist/modes/interactive/theme/theme";
import { DEFAULT_CONFIG } from "../src/config/defaults";
import type {
  NeuralwattConfig,
  ResolvedNeuralwattConfig,
} from "../src/config/types";
import {
  NEURALWATT_FLEX_TOGGLE_EVENT,
  NEURALWATT_QUOTAS_UPDATED_EVENT,
} from "../src/events";

const root = await mkdtemp(join(tmpdir(), "neuralwatt-trust-"));
const agentDir = join(root, "agent");
const cwd = join(root, "project");
await mkdir(join(cwd, ".pi", "extensions"), { recursive: true });
vi.stubEnv("PI_CODING_AGENT_DIR", agentDir);
vi.spyOn(process, "cwd").mockReturnValue(cwd);
const { buildQuotasFromHeaders } = await import("./provider/quota-store");
const { default: factory } = await import("./provider/index");
const { default: flexFactory } = await import("./flex-mode/index");
const { default: quotaFactory } = await import("./command-quotas/index");
const { default: warningsFactory } = await import("./quota-warnings/index");
const { configLoader } = await import("./_shared/config");

afterEach(() => {
  vi.unstubAllGlobals();
});

afterAll(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

async function setup(
  trusted: boolean,
  globalApi = "openai-completions",
  activate = factory,
  enabled = true,
  preferredFlexTier = "flex-35",
) {
  const localDir = join(cwd, ".pi", "extensions");
  await mkdir(join(agentDir, "extensions"), { recursive: true });
  await mkdir(localDir, { recursive: true });
  await writeFile(
    join(agentDir, "extensions", "neuralwatt.json"),
    JSON.stringify({
      provider: { api: globalApi, apiBaseUrl: "https://global.example/v1" },
      flex: { preferredTier: preferredFlexTier },
      quotaCommand: { enabled },
      quotaWarnings: { enabled },
    }),
  );
  const localPath = join(localDir, "neuralwatt.json");
  const local = JSON.stringify({
    provider: {
      api: "anthropic-messages",
      apiBaseUrl: "https://project.example/v1",
    },
    quotaCommand: { enabled: !enabled },
    quotaWarnings: { enabled: !enabled },
    subBarIntegration: { enabled: true },
  });
  await writeFile(localPath, local);
  const fetch = vi.fn<typeof globalThis.fetch>(
    async () => new Response("unavailable", { status: 503 }),
  );
  vi.stubGlobal("fetch", fetch);
  const handlers = new Map<
    string,
    Array<(event: unknown, ctx: ExtensionContext) => unknown>
  >();
  const providers: Provider[] = [];
  const notify = vi.fn();
  const setModel = vi.fn(async (_model: Model<Api>) => true);
  const bus = createEventBus();
  const commands = new Map<string, RegisteredCommand>();
  await activate({
    events: bus,
    getSettings: () => ({}),
    registerProvider: (provider: Provider) => providers.push(provider),
    setModel,
    registerCommand: (name: string, command: RegisteredCommand) =>
      commands.set(name, command),
    on: (
      event: string,
      handler: (event: unknown, ctx: ExtensionContext) => unknown,
    ) => {
      const eventHandlers = handlers.get(event) ?? [];
      eventHandlers.push(handler);
      handlers.set(event, eventHandlers);
    },
  } as never);
  const ctx = {
    cwd,
    isProjectTrusted: () => trusted,
    model: { provider: "neuralwatt" },
    modelRegistry: { getApiKeyForProvider: async () => "test-key" },
    hasUI: true,
    ui: { notify, custom: async () => undefined },
  } as unknown as ExtensionContext;
  return {
    fetch,
    bus,
    ctx,
    commands,
    providers,
    notify,
    setModel,
    localPath,
    local,
    localDir,
    emit: async (event: string | ExtensionEvent, eventContext = ctx) => {
      const payload = typeof event === "string" ? { type: event } : event;
      let result: unknown;
      for (const handler of handlers.get(payload.type) ?? []) {
        const value = await handler(payload, eventContext);
        result = value ?? result;
      }
      return result;
    },
    start: async () => {
      for (const handler of handlers.get("session_start") ?? []) {
        await handler({ type: "session_start" }, ctx);
      }
    },
  };
}

async function refresh(provider: Provider) {
  await provider.refreshModels?.({
    allowNetwork: true,
    force: true,
    credential: { type: "api_key", key: "test-key" },
    signal: new AbortController().signal,
    publish: async (publication) => {
      publication.update?.();
      return true;
    },
  });
}

describe("project configuration", () => {
  it("uses the global URL before session startup", async () => {
    const { fetch, providers, localPath, local } = await setup(false);
    await refresh(providers[0]);
    expect(fetch.mock.calls[0]?.[0]).toBe("https://global.example/v1/models");
    expect(providers[0].getModels()[0].baseUrl).toBe(
      "https://global.example/v1",
    );
    const saved = await readFile(localPath, "utf8");
    expect(saved).toBe(local);
  });

  it("keeps untrusted project settings out of quota, catalog and prompt requests", async () => {
    const { fetch, providers, start, notify, localPath, local, localDir } =
      await setup(false);
    await start();
    const provider = providers[providers.length - 1];
    await refresh(provider);
    const model = provider.getModels()[0];
    await provider
      .streamSimple(model, normalizeContext({ messages: [] }), {
        apiKey: "test-key",
      })
      .result();
    expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([
      "https://global.example/v1/quota",
      "https://global.example/v1/models",
      "https://global.example/v1/chat/completions",
    ]);
    for (const [, init] of fetch.mock.calls) {
      expect(new Headers(init?.headers).get("authorization")).toBe(
        "Bearer test-key",
      );
    }
    expect(model.api).toBe("openai-completions");
    expect(notify).toHaveBeenCalledWith(
      expect.stringContaining("project not trusted"),
      "info",
    );
    await expect(configLoader.save("local", {})).rejects.toThrow();
    const saved = await readFile(localPath, "utf8");
    expect(saved).toBe(local);
    const entries = await readdir(localDir);
    expect(entries).toEqual(["neuralwatt.json"]);
  });

  it("applies trusted project settings before quota requests and replaces the API", async () => {
    const { fetch, providers, start } = await setup(true);
    expect(providers[0].getModels()[0].api).toBe("openai-completions");
    await start();
    expect(providers).toHaveLength(2);
    const provider = providers[1];
    expect(provider.getModels()[0].api).toBe("anthropic-messages");
    expect(provider.getModels()[0].baseUrl).toBe("https://project.example");
    await refresh(provider);
    expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([
      "https://project.example/v1/quota",
      "https://project.example/v1/models",
    ]);
  });

  it("uses the default URL when global settings are absent", async () => {
    const { fetch, providers, start } = await setup(false);
    await rm(join(agentDir, "extensions", "neuralwatt.json"));
    await configLoader.load();
    await start();
    await refresh(providers[0]);
    expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([
      `${DEFAULT_CONFIG.provider.apiBaseUrl}/quota`,
      `${DEFAULT_CONFIG.provider.apiBaseUrl}/models`,
    ]);
    expect(providers[0].getModels()[0].baseUrl).toBe(
      DEFAULT_CONFIG.provider.apiBaseUrl,
    );
  });

  it("keeps the provider when the trusted API matches the registered API", async () => {
    const { providers, start } = await setup(true, "anthropic-messages");
    await start();
    expect(providers).toHaveLength(1);
    expect(providers[0].getModels()[0].baseUrl).toBe("https://project.example");
  });
});

describe("provider rate limits", () => {
  it.each([
    ["openai-completions", { "x-should-retry": "false" }],
    ["openai-completions", {}],
    ["anthropic-messages", { "x-should-retry": "false" }],
    ["anthropic-messages", {}],
  ] as const)(
    "keeps the %s 429 explanation with headers %j",
    async (api, headers) => {
      const { fetch, providers, emit } = await setup(false, api);
      const provider = providers[0];
      const model = provider.getModels()[0];
      const message =
        "This request exceeds the cold-prefill limit. Send a shorter prompt.";
      fetch.mockResolvedValueOnce(
        Response.json(
          {
            error: {
              code: "tpm_uncached_request_too_large",
              message,
              retryable: false,
            },
          },
          { status: 429, headers },
        ),
      );

      const onResponse = vi.fn(async (response: ProviderResponse) => {
        await emit({ type: "after_provider_response", ...response });
      });
      const result = await provider
        .streamSimple(model, normalizeContext({ messages: [] }), {
          apiKey: "test-key",
          maxRetries: 0,
          onResponse,
        })
        .result();

      expect(onResponse).toHaveBeenCalledOnce();
      const normalized = await emit({ type: "message_end", message: result });
      expect(normalized).toMatchObject({
        message: {
          stopReason: "error",
          errorMessage: `429 rate limit: ${message}`,
        },
      });
    },
  );
});

describe("feature configuration", () => {
  it.each([false, true])(
    "checks quota command settings at invocation with trusted=%s",
    async (trusted) => {
      const { commands, start, ctx, fetch } = await setup(
        trusted,
        "openai-completions",
        quotaFactory,
        false,
      );
      const command = commands.get("neuralwatt:quota");
      expect(command).toBeDefined();
      await start();
      await command?.handler("", ctx as ExtensionCommandContext);
      expect(fetch).toHaveBeenCalledTimes(trusted ? 1 : 0);
    },
  );

  it("configures the preferred Flex tier in settings", async () => {
    const { ctx } = await setup(true);
    const loaded = await loadExtensions(
      [new URL("./provider/index.ts", import.meta.url).pathname],
      cwd,
      createEventBus(),
    );
    expect(loaded.errors).toEqual([]);
    const settings = loaded.extensions[0].commands.get("neuralwatt:settings");
    initTheme("dark", false);
    let checked = false;
    const custom = vi.fn(
      async (
        create: Parameters<ExtensionCommandContext["ui"]["custom"]>[0],
      ) => {
        const panel = create(
          { requestRender: vi.fn() } as never,
          theme,
          {} as never,
          vi.fn(),
        ) as unknown as Pick<
          SettingsCommandOptions<NeuralwattConfig, ResolvedNeuralwattConfig>,
          "buildSections" | "configStore" | "onSettingChange"
        >;
        const resolved = panel.configStore.getConfig();
        const sections = panel.buildSections(null, resolved, {
          theme,
        } as never);
        const features = sections.find(({ label }) => label === "Features");
        expect(
          features?.items.find(({ id }) => id === "preferredFlexTier"),
        ).toMatchObject({ currentValue: "flex-35" });
        expect(
          panel.onSettingChange?.("preferredFlexTier", "flex-50", {}),
        ).toEqual({ flex: { preferredTier: "flex-50" } });
        expect(
          panel.onSettingChange?.("preferredFlexTier", "flex-75", {}),
        ).toBeNull();
        checked = true;
        return undefined;
      },
    );
    await settings?.handler("", {
      ...ctx,
      ui: { ...ctx.ui, custom },
    } as unknown as ExtensionCommandContext);
    expect(checked).toBe(true);
  });

  it.each([false, true])(
    "applies provider settings saves across independent entry points starting enabled=%s",
    async (enabled) => {
      const { ctx, fetch } = await setup(
        false,
        "openai-completions",
        factory,
        enabled,
      );
      const loaded = await loadExtensions(
        [
          new URL("./provider/index.ts", import.meta.url).pathname,
          new URL("./command-quotas/index.ts", import.meta.url).pathname,
        ],
        cwd,
        createEventBus(),
      );
      expect(loaded.errors).toEqual([]);
      for (const extension of loaded.extensions) {
        for (const handler of extension.handlers.get("session_start") ?? []) {
          await handler({ type: "session_start" }, ctx);
        }
      }
      const settings = loaded.extensions[0].commands.get("neuralwatt:settings");
      const quota = loaded.extensions[1].commands.get("neuralwatt:quota");
      expect(settings).toBeDefined();
      expect(quota).toBeDefined();
      initTheme("dark", false);
      for (const next of [!enabled, enabled]) {
        const custom = vi.fn(
          async (
            create: Parameters<ExtensionCommandContext["ui"]["custom"]>[0],
          ) => {
            const panel = create(
              { requestRender: vi.fn() } as never,
              theme,
              {} as never,
              vi.fn(),
            ) as unknown as Pick<
              SettingsCommandOptions<
                NeuralwattConfig,
                ResolvedNeuralwattConfig
              >,
              "configStore" | "onSave"
            >;
            await panel.configStore.save("global", {
              quotaCommand: { enabled: next },
            });
            expect(panel.configStore.getConfig().quotaCommand.enabled).toBe(
              next,
            );
            await panel.onSave?.(ctx as ExtensionCommandContext);
          },
        );
        await settings?.handler("", {
          ...ctx,
          ui: { ...ctx.ui, custom },
        } as unknown as ExtensionCommandContext);
        await new Promise((resolve) => setImmediate(resolve));
        fetch.mockClear();
        await quota?.handler("", ctx as ExtensionCommandContext);
        expect(fetch).toHaveBeenCalledTimes(next ? 1 : 0);
      }
    },
  );

  it.each([false, true])(
    "loads quota warning settings before subscribing with trusted=%s",
    async (trusted) => {
      const { bus, start, notify } = await setup(
        trusted,
        "openai-completions",
        warningsFactory,
      );
      await start();
      const quotas = buildQuotasFromHeaders(
        {
          "x-allowance-remaining-usd": "1",
          "x-subscription-plan": "standard",
          "x-energy-included": "10",
          "x-energy-remaining": "1",
        },
        undefined,
      );
      expect(quotas).toBeDefined();
      bus.emit(NEURALWATT_QUOTAS_UPDATED_EVENT, { quotas, source: "header" });
      await new Promise((resolve) => setImmediate(resolve));
      expect(notify).toHaveBeenCalledTimes(trusted ? 0 : 1);
      if (!trusted)
        expect(notify).toHaveBeenCalledWith(
          expect.stringContaining("Neuralwatt quota warning"),
          "error",
        );
    },
  );
});

const neuralwattModel: Model<Api> = {
  id: "m1",
  name: "m1",
  api: "openai-completions",
  provider: "neuralwatt",
  baseUrl: "https://api.example/v1",
  input: ["text"],
  cost: { input: 1, output: 2, cacheRead: 0.5, cacheWrite: 0.5 },
  reasoning: false,
  contextWindow: 200000,
  maxTokens: 8192,
};
const flexModel: Model<Api> = {
  ...neuralwattModel,
  id: "m1-flex",
  name: "m1 (flex)",
  cost: { input: 0.65, output: 1.3, cacheRead: 0.325, cacheWrite: 0.325 },
};
const namedFlexModel: Model<Api> = {
  ...flexModel,
  id: "m1-flex-35",
  name: "m1 (flex-35)",
};
const flex50Model: Model<Api> = {
  ...flexModel,
  id: "m1-flex-50",
  name: "m1 (flex-50)",
};
const neuralwattFlexCatalog = [neuralwattModel, flexModel, namedFlexModel];
const virtualModel = {
  ...neuralwattModel,
  id: "auto",
  name: "Auto",
  api: "pi-virtual",
  provider: "latest",
} as Model<Api>;
const otherModel: Model<Api> = {
  ...neuralwattModel,
  provider: "acme",
  id: "vendor/m1",
  name: "vendor m1",
};
const otherFlexModel: Model<Api> = {
  ...otherModel,
  id: "vendor/m1-flex",
  name: "vendor m1 (flex)",
};
const otherNamedFlexModel: Model<Api> = {
  ...otherFlexModel,
  id: "vendor/m1-flex-35",
  name: "vendor m1 (flex-35)",
};
const otherFlexCatalog = [otherModel, otherFlexModel, otherNamedFlexModel];
const apertureModel: Model<Api> = {
  ...neuralwattModel,
  provider: "aperture",
  id: "neuralwatt/m1",
  name: "neuralwatt m1",
};
const apertureFlexModel: Model<Api> = {
  ...apertureModel,
  id: "neuralwatt/m1-flex",
  name: "neuralwatt m1 (flex)",
};

const apertureNamedFlexModel: Model<Api> = {
  ...apertureFlexModel,
  id: "neuralwatt/m1-flex-35",
  name: "neuralwatt m1 (flex-35)",
};
const apertureFlexCatalog = [
  apertureModel,
  apertureFlexModel,
  apertureNamedFlexModel,
];

function virtualRouteEntry(
  provider: string,
  modelId: string,
  selection = virtualModel,
) {
  return {
    type: "custom",
    id: `${selection.provider}-${selection.id}-${provider}-${modelId}`,
    parentId: null,
    timestamp: new Date(0).toISOString(),
    customType: VIRTUAL_MODEL_STATE_ENTRY,
    data: {
      provider: selection.provider,
      modelId: selection.id,
      state: { provider, modelId },
    },
  };
}

function flexModeCommandContext(
  runtime: Awaited<ReturnType<typeof setup>>,
  model: Model<Api> | undefined,
  branch: unknown[],
  catalog: Model<Api>[],
) {
  const find = (provider: string, modelId: string) =>
    catalog.find(
      (entry) => entry.provider === provider && entry.id === modelId,
    );
  return {
    ...runtime.ctx,
    model,
    sessionManager: { getBranch: () => branch },
    modelRegistry: {
      ...runtime.ctx.modelRegistry,
      find,
    },
  } as unknown as ExtensionCommandContext;
}

async function loadFlexModeExtensions(preferredFlexTier = "flex-35") {
  const runtime = await setup(
    true,
    "openai-completions",
    flexFactory,
    true,
    preferredFlexTier,
  );
  await runtime.start();
  const command = runtime.commands.get("neuralwatt:flex");
  if (!command) throw new Error("neuralwatt:flex command not registered");
  return { runtime, command };
}

describe("neuralwatt:flex", () => {
  it.each([
    ["standard", neuralwattModel, "m1-flex-35", "enabled"],
    ["flex", flexModel, "m1", "disabled"],
  ])("toggles a selected %s model", async (_name, model, targetId, state) => {
    const { runtime, command } = await loadFlexModeExtensions();
    const context = flexModeCommandContext(
      runtime,
      model,
      [],
      neuralwattFlexCatalog,
    );
    await command.handler("", context);
    await vi.waitFor(() => expect(runtime.setModel).toHaveBeenCalledTimes(1));
    expect(runtime.setModel.mock.calls[0]?.[0]).toMatchObject({
      provider: "neuralwatt",
      id: targetId,
    });
    expect(runtime.notify).toHaveBeenCalledWith(
      `Neuralwatt: flex mode ${state}`,
      "info",
    );
  });

  it.each([
    ["standard", otherModel, "vendor/m1-flex-35", "enabled"],
    ["flex", otherFlexModel, "vendor/m1", "disabled"],
  ])(
    "toggles a selected %s model from any provider",
    async (_name, model, targetId, state) => {
      const { runtime, command } = await loadFlexModeExtensions();
      const context = flexModeCommandContext(
        runtime,
        model,
        [],
        otherFlexCatalog,
      );
      await command.handler("", context);
      await vi.waitFor(() => expect(runtime.setModel).toHaveBeenCalledTimes(1));
      expect(runtime.setModel.mock.calls[0]?.[0]).toMatchObject({
        provider: "acme",
        id: targetId,
      });
      expect(runtime.notify).toHaveBeenCalledWith(
        `Neuralwatt: flex mode ${state}`,
        "info",
      );
    },
  );

  it("uses the configured preferred tier", async () => {
    const { runtime, command } = await loadFlexModeExtensions("flex-50");
    const context = flexModeCommandContext(
      runtime,
      neuralwattModel,
      [],
      [...neuralwattFlexCatalog, flex50Model],
    );
    await command.handler("", context);
    expect(runtime.setModel).toHaveBeenCalledWith(
      expect.objectContaining({ id: "m1-flex-50" }),
    );
  });

  it("accepts a tier argument for the current toggle", async () => {
    const { runtime, command } = await loadFlexModeExtensions();
    const context = flexModeCommandContext(
      runtime,
      neuralwattModel,
      [],
      [...neuralwattFlexCatalog, flex50Model],
    );
    await command.handler("flex-50", context);
    expect(runtime.setModel).toHaveBeenCalledWith(
      expect.objectContaining({ id: "m1-flex-50" }),
    );
  });

  it("rejects an unknown tier argument", async () => {
    const { runtime, command } = await loadFlexModeExtensions();
    const context = flexModeCommandContext(
      runtime,
      neuralwattModel,
      [],
      neuralwattFlexCatalog,
    );
    await command.handler("flex-75", context);
    expect(runtime.notify).toHaveBeenCalledWith(
      "Neuralwatt: flex tier must be flex-10, flex-35, or flex-50",
      "error",
    );
    expect(runtime.setModel).not.toHaveBeenCalled();
  });

  it.each([
    ["standard", "m1", "m1-flex-35", "enabled"],
    ["flex", "m1-flex", "m1", "disabled"],
  ])(
    "toggles a virtual model routed to a %s Neuralwatt model",
    async (_name, routedId, targetId, state) => {
      const { runtime, command } = await loadFlexModeExtensions();
      const context = flexModeCommandContext(
        runtime,
        virtualModel,
        [virtualRouteEntry("neuralwatt", routedId)],
        neuralwattFlexCatalog,
      );
      await command.handler("", context);
      await vi.waitFor(() => expect(runtime.setModel).toHaveBeenCalledTimes(1));
      expect(runtime.setModel.mock.calls[0]?.[0]).toMatchObject({
        provider: "neuralwatt",
        id: targetId,
      });
      expect(runtime.notify).toHaveBeenCalledWith(
        `Neuralwatt: flex mode ${state}`,
        "info",
      );
    },
  );

  it("uses the latest matching virtual route across providers", async () => {
    const { runtime, command } = await loadFlexModeExtensions();
    const context = flexModeCommandContext(
      runtime,
      virtualModel,
      [
        virtualRouteEntry("neuralwatt", "m1"),
        virtualRouteEntry("acme", "vendor/m1-flex"),
      ],
      [...neuralwattFlexCatalog, ...otherFlexCatalog],
    );
    await command.handler("", context);
    expect(runtime.setModel).toHaveBeenCalledWith(
      expect.objectContaining({ provider: "acme", id: "vendor/m1" }),
    );
  });

  it.each([
    ["without a sticky route", []],
    [
      "with an unavailable routed model",
      [virtualRouteEntry("acme", "missing")],
    ],
    [
      "with a route for another virtual selection",
      [
        virtualRouteEntry("neuralwatt", "m1", {
          ...virtualModel,
          id: "fast",
        }),
      ],
    ],
  ])("reports a virtual model %s", async (_name, branch) => {
    const { runtime, command } = await loadFlexModeExtensions();
    const context = flexModeCommandContext(runtime, virtualModel, branch, [
      neuralwattModel,
      flexModel,
    ]);
    await command.handler("", context);
    expect(runtime.notify).toHaveBeenCalledWith(
      "Neuralwatt: flex mode requires a routed virtual model",
      "error",
    );
    expect(runtime.setModel).not.toHaveBeenCalled();
  });

  it("reports a missing selected model", async () => {
    const { runtime, command } = await loadFlexModeExtensions();
    const context = flexModeCommandContext(
      runtime,
      undefined,
      [],
      neuralwattFlexCatalog,
    );
    await command.handler("", context);
    expect(runtime.notify).toHaveBeenCalledWith(
      "Neuralwatt: flex mode requires a selected model",
      "error",
    );
    expect(runtime.setModel).not.toHaveBeenCalled();
  });

  it("reports a model without a flex variant", async () => {
    const { runtime, command } = await loadFlexModeExtensions();
    const context = flexModeCommandContext(
      runtime,
      neuralwattModel,
      [],
      [neuralwattModel],
    );
    await command.handler("", context);
    expect(runtime.notify).toHaveBeenCalledWith(
      "Neuralwatt: flex variant is unavailable for m1",
      "error",
    );
    expect(runtime.setModel).not.toHaveBeenCalled();
  });

  it("reports a rejected model switch", async () => {
    const { runtime, command } = await loadFlexModeExtensions();
    runtime.setModel.mockResolvedValueOnce(false);
    const context = flexModeCommandContext(
      runtime,
      neuralwattModel,
      [],
      neuralwattFlexCatalog,
    );
    await command.handler("", context);
    expect(runtime.notify).toHaveBeenCalledWith(
      "Neuralwatt: could not switch models",
      "error",
    );
  });
});

describe("neuralwatt:flex:toggle", () => {
  it.each([
    ["standard", neuralwattModel, "m1-flex-35", true],
    ["flex", flexModel, "m1", false],
  ] as const)(
    "toggles a selected %s model",
    async (_name, model, targetId, enabled) => {
      const { runtime } = await loadFlexModeExtensions();
      const context = flexModeCommandContext(
        runtime,
        model,
        [],
        neuralwattFlexCatalog,
      );
      await runtime.emit("model_select", context);
      const respond = vi.fn();
      runtime.bus.emit(NEURALWATT_FLEX_TOGGLE_EVENT, { enabled, respond });
      await vi.waitFor(() => expect(respond).toHaveBeenCalledWith({ enabled }));
      expect(runtime.setModel).toHaveBeenCalledWith(
        expect.objectContaining({ provider: "neuralwatt", id: targetId }),
      );
    },
  );

  it("accepts a tier override", async () => {
    const { runtime } = await loadFlexModeExtensions();
    const context = flexModeCommandContext(
      runtime,
      neuralwattModel,
      [],
      [...neuralwattFlexCatalog, flex50Model],
    );
    await runtime.emit("model_select", context);
    const respond = vi.fn();
    runtime.bus.emit(NEURALWATT_FLEX_TOGGLE_EVENT, {
      enabled: true,
      tier: "flex-50",
      respond,
    });
    await vi.waitFor(() =>
      expect(respond).toHaveBeenCalledWith({ enabled: true }),
    );
    expect(runtime.setModel).toHaveBeenCalledWith(
      expect.objectContaining({ id: "m1-flex-50" }),
    );
  });

  it.each([
    ["standard", apertureModel, "neuralwatt/m1-flex-35", true],
    ["flex", apertureFlexModel, "neuralwatt/m1", false],
  ] as const)(
    "toggles an Aperture dedicated %s model within its provider",
    async (_name, model, targetId, enabled) => {
      const { runtime } = await loadFlexModeExtensions();
      const context = flexModeCommandContext(
        runtime,
        model,
        [],
        [...apertureFlexCatalog, ...neuralwattFlexCatalog],
      );
      await runtime.emit("model_select", context);
      const respond = vi.fn();
      runtime.bus.emit(NEURALWATT_FLEX_TOGGLE_EVENT, { enabled, respond });
      await vi.waitFor(() => expect(respond).toHaveBeenCalledWith({ enabled }));
      expect(runtime.setModel).toHaveBeenCalledWith(
        expect.objectContaining({ provider: "aperture", id: targetId }),
      );
    },
  );

  it.each([
    [neuralwattModel, true, false],
    [flexModel, false, true],
  ] as const)(
    "responds with the current state when the variant is missing",
    async (model, enabled, currentState) => {
      const { runtime } = await loadFlexModeExtensions();
      const context = flexModeCommandContext(runtime, model, [], [model]);
      await runtime.emit("model_select", context);
      const respond = vi.fn();
      runtime.bus.emit(NEURALWATT_FLEX_TOGGLE_EVENT, { enabled, respond });
      await vi.waitFor(() =>
        expect(respond).toHaveBeenCalledWith({ enabled: currentState }),
      );
      expect(runtime.setModel).not.toHaveBeenCalled();
    },
  );

  it("responds with flex disabled when the model cannot be resolved", async () => {
    const { runtime } = await loadFlexModeExtensions();
    const context = flexModeCommandContext(runtime, undefined, [], []);
    await runtime.emit("model_select", context);
    const respond = vi.fn();
    runtime.bus.emit(NEURALWATT_FLEX_TOGGLE_EVENT, { enabled: true, respond });
    await vi.waitFor(() =>
      expect(respond).toHaveBeenCalledWith({ enabled: false }),
    );
    expect(runtime.setModel).not.toHaveBeenCalled();
  });

  it.each([
    [neuralwattModel, false],
    [namedFlexModel, true],
  ] as const)(
    "responds without switching when flex already matches the request",
    async (model, enabled) => {
      const { runtime } = await loadFlexModeExtensions();
      const context = flexModeCommandContext(
        runtime,
        model,
        [],
        neuralwattFlexCatalog,
      );
      await runtime.emit("model_select", context);
      const respond = vi.fn();
      runtime.bus.emit(NEURALWATT_FLEX_TOGGLE_EVENT, { enabled, respond });
      await vi.waitFor(() => expect(respond).toHaveBeenCalledWith({ enabled }));
      expect(runtime.setModel).not.toHaveBeenCalled();
    },
  );

  it("does not respond when the model switch is rejected", async () => {
    const { runtime } = await loadFlexModeExtensions();
    runtime.setModel.mockResolvedValueOnce(false);
    const context = flexModeCommandContext(
      runtime,
      neuralwattModel,
      [],
      neuralwattFlexCatalog,
    );
    await runtime.emit("model_select", context);
    const respond = vi.fn();
    runtime.bus.emit(NEURALWATT_FLEX_TOGGLE_EVENT, { enabled: true, respond });
    await vi.waitFor(() => expect(runtime.setModel).toHaveBeenCalledTimes(1));
    expect(respond).not.toHaveBeenCalled();
  });
});
