// Operator 2026-11-27: an automation pinned to a model later deleted from disk
// (`mlx / Jundot/Qwen3.8-27B-oQ4e-mtp`) failed every run, and the Edit form had
// no way to change the model. The kit's Edit form gains an opt-in Model section
// (`AutomationPanelProps.modelPickerOptions`, ui-kit 0.9.31); the Observer
// switches it on with ONE model transport per gateway connection (the picker
// re-reads the gateway default whenever `fetchGatewayDefault` changes identity,
// so a transport rebuilt per render would refetch in a loop).
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createAutomationsClient } from "@abstractframework/ui-kit";

// @ts-expect-error — plain ESM helper without type declarations
import { MISSING_MODEL, MODEL_PINNED_ID, MODEL_UNPINNED_ID, REASONING_LEVELS, REASONING_MODEL, STUB_MODELS, STUB_TEXT_DEFAULT, loadFixture, startAutomationsStub } from "../../scripts/automations_stub_server.mjs";
import { GatewayClient } from "../lib/gateway_client";
import { AutomationsController, INITIAL_AUTOMATIONS_STATE, observer_automations_host } from "./automations";
import { AutomationsPage, automation_model_picker, automation_panel_props, type AutomationsHandlers, type PanelHostHandlers } from "./automations_page";

// What the page hands the header card (whose Edit dialog holds the Model section), render after
// render: the page mounts panel-chat's AutomationView, whose `header` is the card's props.
const handed = vi.hoisted(() => [] as unknown[]);
vi.mock("@abstractframework/panel-chat", async (importOriginal) => {
  const chat = await importOriginal<typeof import("@abstractframework/panel-chat")>();
  return {
    ...chat,
    AutomationView: (p: { header: { modelPickerOptions?: unknown } }) => {
      handed.push(p.header.modelPickerOptions);
      return null;
    },
  };
});

const SUMMARY = loadFixture("list").items.find((s: any) => !s.legacy && s.status === "active");

/** A request function that answers from a table and records every relative path it is asked for. */
function recording_gateway(answers: Record<string, { status?: number; body: unknown }>) {
  const paths: string[] = [];
  const gateway = {
    fetch_gateway: async (path: string) => {
      paths.push(path);
      const key = Object.keys(answers).find((k) => path.startsWith(k));
      if (!key) return new Response(JSON.stringify({ detail: `no answer for ${path}` }), { status: 404 });
      const a = answers[key];
      return new Response(JSON.stringify(a.body), { status: a.status ?? 200, headers: { "Content-Type": "application/json" } });
    },
  };
  return { gateway, paths };
}

describe("one model transport per gateway connection", () => {
  it("the same object for one client, a new one for another client", () => {
    const a = new GatewayClient({ base_url: "", auth_token: "" });
    const b = new GatewayClient({ base_url: "", auth_token: "" });
    const first = automation_model_picker(a);
    expect(automation_model_picker(a)).toBe(first);
    expect(first.fetchGatewayDefault).toBe(automation_model_picker(a).fetchGatewayDefault);
    expect(automation_model_picker(b)).not.toBe(first);
  });

  it("the Automations page hands the panel the same transport on every render, a new one on a new connection", () => {
    handed.length = 0;
    const ctl = {
      state: { ...INITIAL_AUTOMATIONS_STATE, selected_id: SUMMARY.automation_id, items: [SUMMARY], detail: { automation_id: SUMMARY.automation_id, summary: SUMMARY, occurrences: [], next_cursor: null } },
      subscribe: () => () => {},
      refresh: async () => {},
    } as any;
    const page = (gateway: GatewayClient) =>
      renderToStaticMarkup(
        <AutomationsPage ctl={ctl} gateway={gateway} active={false} available={{ available: true, reason: "" }} host={{ on_open_run: () => {}, on_open_session: () => {} }} h={{} as AutomationsHandlers} />,
      );
    const gw = new GatewayClient({ base_url: "", auth_token: "" });
    page(gw);
    page(gw);
    page(new GatewayClient({ base_url: "", auth_token: "tok" }));
    expect(handed).toHaveLength(3);
    expect(handed[0]).toBeTruthy();
    expect(handed[1]).toBe(handed[0]);
    expect(handed[2]).toBeTruthy();
    expect(handed[2]).not.toBe(handed[0]);
  });
});

describe("the transport goes through the Observer's credentialed request", () => {
  it("asks the gateway's discovery routes by their relative API paths", async () => {
    const { gateway, paths } = recording_gateway({
      "api/gateway/discovery/providers/mlx/models": { body: { provider: "mlx", models: ["mlx-community/Qwen3-4B-4bit"] } },
      "api/gateway/discovery/providers": { body: { items: [{ id: "mlx", label: "MLX" }] } },
      "api/gateway/discovery/models/capabilities": { body: { capabilities: { thinking_support: false } } },
      "api/gateway/config/capability-defaults": { body: { routes: [{ key: "output.text", provider: "lmstudio", model: "qwen/qwen3-4b", source: "abstractcore.capability_defaults" }] } },
    });
    const t = automation_model_picker(gateway);
    expect(await t.fetchProviders!()).toEqual([{ name: "mlx", display_name: "MLX" }]);
    expect(await t.fetchModels!("mlx")).toEqual(["mlx-community/Qwen3-4B-4bit"]);
    expect(await t.fetchModelCapabilities!("mlx-community/Qwen3-4B-4bit", "mlx")).toEqual({ capabilities: { thinking_support: false } });
    expect(await t.fetchGatewayDefault!()).toMatchObject({ provider: "lmstudio", model: "qwen/qwen3-4b" });
    expect(paths).toEqual([
      "api/gateway/discovery/providers?include_models=false",
      "api/gateway/discovery/providers/mlx/models?capability_route=output.text",
      "api/gateway/discovery/models/capabilities?model_name=mlx-community%2FQwen3-4B-4bit&provider=mlx",
      "api/gateway/config/capability-defaults",
    ]);
  });

  it("a refusal is thrown with the gateway's own reason", async () => {
    const { gateway } = recording_gateway({ "api/gateway/discovery/providers": { status: 503, body: { detail: "The model registry is not reachable." } } });
    await expect(automation_model_picker(gateway).fetchProviders!()).rejects.toThrow(
      "GET /api/gateway/discovery/providers?include_models=false (HTTP 503): The model registry is not reachable.",
    );
  });
});

describe("the Edit form gets the Model section", () => {
  type Stub = Awaited<ReturnType<typeof startAutomationsStub>>;
  let stub: Stub;
  let gateway: GatewayClient;
  let ctl: AutomationsController;
  let n = 0;

  beforeEach(async () => {
    stub = await startAutomationsStub({ now: () => Date.parse("2026-09-27T07:10:00Z"), modelPins: true });
    gateway = new GatewayClient({ base_url: stub.url, auth_token: "" });
    const client = createAutomationsClient({ fetch: (u, i) => fetch(u, i), baseUrl: stub.url, newId: () => `id-${++n}` });
    ctl = new AutomationsController(client, observer_automations_host(gateway, () => "cmd-host", () => "2026-09-27T07:10:00Z"), []);
    await ctl.refresh();
  });

  afterEach(async () => {
    await stub.close();
  });

  it("automation_panel_props hands the panel the host's transport; none without one", async () => {
    await ctl.select(MODEL_PINNED_ID);
    const model_picker = automation_model_picker(gateway);
    const host: PanelHostHandlers = { on_open_run: () => {}, on_open_session: () => {}, model_picker };
    expect(automation_panel_props(ctl, host)!.modelPickerOptions).toBe(model_picker);
    expect(automation_panel_props(ctl, { on_open_run: () => {}, on_open_session: () => {} })!).not.toHaveProperty("modelPickerOptions");
  });

  it("the stub: one automation pinned to a model its provider no longer lists, one with nothing pinned", async () => {
    await ctl.select(MODEL_PINNED_ID);
    const pinned = ctl.state.detail!.definition!.target.input_data as Record<string, any>;
    expect(pinned).toMatchObject({ provider: MISSING_MODEL.provider, model: MISSING_MODEL.model, _runtime: { provider: MISSING_MODEL.provider, model: MISSING_MODEL.model } });
    const t = automation_model_picker(gateway);
    const listed = await t.fetchModels!(MISSING_MODEL.provider);
    expect(listed).toEqual(STUB_MODELS[MISSING_MODEL.provider]);
    expect(listed).not.toContain(MISSING_MODEL.model);
    expect(await t.fetchGatewayDefault!()).toMatchObject(STUB_TEXT_DEFAULT);
    // One model advertises reasoning levels (the picker offers them from the capabilities alone).
    expect(await t.fetchModelCapabilities!(REASONING_MODEL, "mlx")).toMatchObject({ capabilities: { thinking_support: true, reasoning_levels: REASONING_LEVELS } });
    expect(await t.fetchModelCapabilities!(STUB_MODELS.mlx[0], "mlx")).toMatchObject({ capabilities: { thinking_support: false } });
    await ctl.select(MODEL_UNPINNED_ID);
    const unpinned = ctl.state.detail!.definition!.target.input_data as Record<string, any>;
    expect(unpinned).not.toHaveProperty("provider");
    expect(unpinned).not.toHaveProperty("model");
    expect(unpinned).not.toHaveProperty("_runtime");
  });

  it("a saved model change reaches the gateway as changes.target and the stub keeps it", async () => {
    await ctl.select(MODEL_PINNED_ID);
    const d = ctl.state.detail!;
    const p = automation_panel_props(ctl, { on_open_run: () => {}, on_open_session: () => {}, model_picker: automation_model_picker(gateway) })!;
    const t = d.definition!.target;
    const next = { provider: "mlx", model: STUB_MODELS.mlx[0] };
    const input_data = { ...(t.input_data as Record<string, any>), ...next, _runtime: { ...(t.input_data as any)._runtime, ...next } };
    await p.onRevise!({ target: { bundle_ref: t.bundle_ref!, flow_id: t.flow_id!, input_data } } as any, d.summary.revision ?? null, { command_id: "cmd-model" });
    const patch = stub.requests.filter((r: any) => r.method === "PATCH" && r.path === `/api/gateway/automations/${MODEL_PINNED_ID}`).pop();
    expect(patch.body.changes).toEqual({ target: { bundle_ref: "basic-agent@1.0.0", flow_id: "main", input_data } });
    const r = await fetch(`${stub.url}/api/gateway/automations/${MODEL_PINNED_ID}`);
    expect((await r.json()).definition.target.input_data).toEqual(input_data);
  });
});
