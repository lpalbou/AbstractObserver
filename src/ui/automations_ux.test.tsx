// Operator field reports 2026-09-28 (Observer 0.1.14 on a remote VPS):
// the automation's folder is browsable from the web UI; Discuss opens a chat
// with the fork in place (shared panel-chat stack); state reads word + icon.
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { AutomationSummary } from "@abstractframework/ui-kit";

import { STATUS_ICONS, STATUS_LABELS } from "@abstractframework/ui-kit";
import { WorkflowSessionController, tabOpenPlan, workflowPendingInteraction } from "@abstractframework/panel-chat";

import { GatewayClient } from "../lib/gateway_client";
import { discussion_turn_target, observer_workflow_transport } from "./automation_discussion";
import { AutomationDetailView, AutomationStateLabel, AutomationsPage, automation_panel_props, route_row_action, type AutomationsHandlers } from "./automations_page";
import { INITIAL_AUTOMATIONS_STATE, discuss_index } from "./automations";

/** A minimal `replay_view_v1` (AbstractRuntime 0.15.0 shape) with an open question. */
const VIEW = {
  version: "replay_view_v1",
  root_run_id: "r1",
  workflow: { id: "basic-agent@0.0.5:81795ea9", bundle_id: "basic-agent", bundle_version: "0.0.5", flow_id: "81795ea9", entrypoint: "81795ea9" },
  session_id: "s1",
  status: "waiting",
  display_status: null,
  cursor: { token: "r1:3~ab", records: 3, runs: { r1: 3 } },
  runs: [{ run_id: "r1", parent_run_id: null, status: "waiting", order: ["", "", 0, "r1"] }],
  interaction: { kind: "ask_user", run_id: "r1", wait_key: "ask:1", step_id: "s-ask", seq: 3, prompt: "Which one?", choices: ["a", "b"], allow_free_text: true, details: null, tool_calls: null, activity_id: null, command: { type: "resume", run_id: "r1", payload: { wait_key: "ask:1" } }, answer_payload: "{response}" },
  open_waits: [],
  messages: [
    { id: "r1:input", role: "user", kind: "prompt", text: "Summarize run #3", run_id: "r1", order: ["2026-10-28T08:00:00+00:00", "r1", 0] },
    { id: "r1:s1:answer_user", role: "assistant", kind: "answer", text: "It sent 4 emails.", run_id: "r1", order: ["2026-10-28T08:00:02+00:00", "r1", 2] },
  ],
  activities: [],
  artifacts: [],
  usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2, llm_calls: 1 },
  warnings: [],
};

function summary(over: Partial<AutomationSummary> = {}): AutomationSummary {
  return {
    automation_id: "a1",
    title: "Morning news",
    status: "active",
    trigger: { binding_id: "b", source_id: "schedule", source_version: 1, config: { every: "1d" } },
    context_mode: "independent",
    workspace_root: "/home/ubuntu/.local/share/abstractgateway/workspaces/session-automation-a1",
    current_occurrence: null,
    occurrence_count: 3,
    attention: { pending_waits: 0, unread: false, unseen_count: 0, cursor: "att1:0", items: [], waits: [] },
    legacy: false,
    revision: 1,
    updated_at: "2026-09-28T00:00:00Z",
    capabilities: ["revise", "pause", "resume", "run_now", "stop_current", "archive", "discuss"],
    session_kind: "automation",
    last_occurrence: { run_id: "r3", index: 3, status: "completed", attempts: 1, fired_at: "2026-09-28T00:00:00Z", excerpt: "news", notify: null },
    ...over,
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("state as word then icon (the kit's one rendering)", () => {
  it("renders 'Active' then the play icon, 'Paused' then the pause icon, in the row's state field", () => {
    for (const status of ["active", "paused"] as const) {
      const html = renderToStaticMarkup(<AutomationStateLabel status={status} />);
      expect(html).toContain('data-field="state"');
      expect(html).toMatch(new RegExp(`data-state="${status}"><span class="af-auto__status-word">${STATUS_LABELS[status]}</span><svg`));
    }
    expect(STATUS_ICONS.active).toBe("play");
    expect(STATUS_ICONS.paused).toBe("pause");
  });
});

describe("Discuss opens a chat in place", () => {
  it("a row Discuss forks at the latest FINISHED occurrence; other actions go to the app", () => {
    expect(route_row_action(summary(), "discuss")).toEqual({ kind: "discuss", index: 3 });
    const running = summary({ last_occurrence: { ...summary().last_occurrence!, status: "running" } });
    expect(route_row_action(running, "discuss")).toEqual({ kind: "discuss", index: 2 });
    expect(discuss_index(summary({ last_occurrence: { ...summary().last_occurrence!, index: 1, status: "running" } }))).toBeNull();
    expect(route_row_action(summary(), "pause")).toEqual({ kind: "forward" });
  });

  it("the next turn starts on the discussion's own workflow and session", () => {
    expect(discussion_turn_target("basic-agent@0.0.5:81795ea9")).toEqual({ bundle_id: "basic-agent@0.0.5", flow_id: "81795ea9" });
    expect(() => discussion_turn_target("controller")).toThrow(/bundle@version:flow/);
  });

  it("panel-chat's transport runs over the Observer's gateway client", async () => {
    const calls: string[] = [];
    const gw = {
      get_run: async (id: string) => (calls.push(`run:${id}`), { run_id: id }),
      get_run_history_bundle: async (id: string, o: any) => (calls.push(`history:${id}:${o.include_session}:${o.ledger_mode}`), {}),
      get_ledger: async (id: string, o: any) => (calls.push(`ledger:${id}:${o.after}`), { items: [], next_after: o.after }),
      stream_ledger: async (id: string, o: any) => {
        calls.push(`stream:${id}:${o.after}`);
        o.on_open?.();
      },
      submit_command: async (c: any) => (calls.push(`cmd:${c.type}`), {}),
    };
    const t = observer_workflow_transport(gw as any);
    let opened = false;
    await t.getRun("r1");
    await t.getHistory("r1");
    await t.getLedger("r1", 4);
    await t.streamLedger("r1", 5, () => {}, new AbortController().signal, () => (opened = true));
    await t.submitCommand({ command_id: "c", run_id: "r1", type: "cancel", payload: {} });
    expect(calls).toEqual(["run:r1", "history:r1:true:full", "ledger:r1:4", "stream:r1:5", "cmd:cancel"]);
    expect(opened).toBe(true);
  });

  it("the replay view rides the same connection: GET /view with its bearer, the stream with Last-Event-ID", async () => {
    const seen: Array<{ url: string; auth: string | null; last: string | null; inm: string | null }> = [];
    vi.stubGlobal("fetch", async (url: string, init: any) => {
      seen.push({ url, auth: init?.headers?.Authorization ?? null, last: init?.headers?.["Last-Event-ID"] ?? null, inm: init?.headers?.["If-None-Match"] ?? null });
      if (url.endsWith("/view/stream")) return new Response("event: done\ndata: {}\n\n", { status: 200, headers: { "Content-Type": "text/event-stream" } });
      return new Response(JSON.stringify(VIEW), { status: 200, headers: { ETag: `"${VIEW.cursor.token}"` } });
    });
    const t = observer_workflow_transport(new GatewayClient({ base_url: "http://vps:8080", auth_token: "tok" }));
    const read = await t.replayView!.getView("r 1", { ifNoneMatch: '"x"' });
    expect(read.notModified).toBe(false);
    const frames: string[] = [];
    await t.replayView!.streamView("r 1", { lastEventId: VIEW.cursor.token, signal: new AbortController().signal, onFrame: (f) => frames.push(f.event) });
    expect(frames).toEqual(["done"]);
    expect(seen).toEqual([
      { url: "http://vps:8080/api/gateway/runs/r%201/view", auth: "Bearer tok", last: null, inm: '"x"' },
      { url: "http://vps:8080/api/gateway/runs/r%201/view/stream", auth: "Bearer tok", last: VIEW.cursor.token, inm: null },
    ]);
  });

  it("the discussion renders from the gateway's replay view (no full history bundle, no ledger fold), labeled", async () => {
    const urls: string[] = [];
    let release!: () => void;
    vi.stubGlobal("fetch", async (url: string, init: any) => {
      urls.push(url);
      if (url.endsWith("/view/stream")) {
        const body = new ReadableStream({ start(c) { release = () => c.close(); init?.signal?.addEventListener("abort", () => { try { c.close(); } catch { /* closed */ } }); } });
        return new Response(body, { status: 200, headers: { "Content-Type": "text/event-stream" } });
      }
      if (url.endsWith("/view")) return new Response(JSON.stringify(VIEW), { status: 200, headers: { ETag: `"${VIEW.cursor.token}"` } });
      if (url.includes("/ledger/stream")) return new Response(new ReadableStream({ start(c) { init?.signal?.addEventListener("abort", () => { try { c.close(); } catch { /* closed */ } }); } }), { status: 200, headers: { "Content-Type": "text/event-stream" } });
      if (/\/runs\/r1$/.test(url)) return new Response(JSON.stringify({ run_id: "r1", status: "waiting", session_id: "s1" }), { status: 200 });
      // panel-chat 0.6.2 lists the conversation's turns from a small bundle (the runtime's selection): one turn here.
      if (url.includes("/runs/r1/history_bundle?include_session=true&include_subruns=false&ledger_max_items=1")) return new Response(JSON.stringify({ session: { session_id: "s1", turns: [{ run_id: "r1" }] } }), { status: 200 });
      return new Response("{}", { status: 404 });
    });
    const ctl = new WorkflowSessionController(observer_workflow_transport(new GatewayClient({ base_url: "", auth_token: "tok" })));
    await ctl.load("r1");
    await new Promise((r) => setTimeout(r, 20));
    const snap = ctl.getSnapshot();
    expect(snap.source).toBe("replay_view");
    expect(snap.messages.map((m) => m.content)).toEqual(["Summarize run #3", "It sent 4 emails."]);
    expect(workflowPendingInteraction(snap)?.wait.wait_key).toBe("ask:1");
    // No full history bundle: the only bundle read is the small turn listing.
    const bundles = urls.filter((u) => u.includes("history_bundle"));
    expect(bundles).toHaveLength(1);
    expect(bundles[0]).toContain("include_subruns=false&ledger_max_items=1");
    expect(urls.some((u) => /\/ledger\?/.test(u))).toBe(false);
    release?.();
    ctl.dispose();
  });

});

describe("the automation's folder in a web app: browse, open, download through the gateway", () => {
  it("fetch_gateway joins the base URL and carries this connection's bearer (the kit browser's transport)", async () => {
    const seen: Array<{ url: string; auth: string | null; accept: string | null }> = [];
    vi.stubGlobal("fetch", async (url: string, init: any) => {
      seen.push({ url, auth: init?.headers?.Authorization ?? null, accept: init?.headers?.Accept ?? null });
      return new Response("{}", { status: 200 });
    });
    const gw = new GatewayClient({ base_url: "http://vps:8080", auth_token: "tok" });
    await gw.fetch_gateway("api/gateway/runs/a1/workspace/files?path=x", { headers: { Accept: "application/json" } });
    expect(seen).toEqual([{ url: "http://vps:8080/api/gateway/runs/a1/workspace/files?path=x", auth: "Bearer tok", accept: "application/json" }]);
  });

  it("a model-written HTML or SVG file never opens as a page in the app's origin", () => {
    expect(tabOpenPlan("text/html; charset=utf-8")).toEqual({ mode: "open", type: "text/plain;charset=utf-8" });
    expect(tabOpenPlan("image/svg+xml")).toEqual({ mode: "open", type: "text/plain;charset=utf-8" });
  });

  it("the header's Files chip asks the page to open that run's folder; the page's notes show under the thread, out of the header", () => {
    const s = summary();
    const ctl = { state: { selected_id: "a1", busy: false, trigger_sources: [], detail: { automation_id: "a1", summary: s, occurrences: [], next_cursor: null } } } as any;
    const opened: string[] = [];
    const host = { on_open_run: () => {}, on_open_session: () => {}, on_open_workspace: (id: string) => opened.push(id) };
    const p = automation_panel_props(ctl, host)!;
    p.onOpenWorkspace!("a1");
    expect(opened).toEqual(["a1"]);
    // A lost message or a failed speaker needs the person: under the thread (the chat's footer), never
    // in the view's top, which a one-row header folds behind Controls.
    const html = renderToStaticMarkup(<AutomationDetailView ctl={ctl} host={host} h={{} as AutomationsHandlers} notice={<div data-probe="note" />} />);
    const top = html.slice(html.indexOf("pc-automation-view__top"), html.indexOf("pc-automation-chat"));
    expect(top).not.toContain('data-probe="note"');
    expect(html.indexOf('data-probe="note"')).toBeGreaterThan(html.indexOf("pc-chat-thread"));
    expect(html.slice(html.indexOf("pc-workflow-chat__footer"))).toContain('data-probe="note"');
    // The kit panel shows its folder control only when the host can open it.
    expect(renderToStaticMarkup(<AutomationDetailView ctl={ctl} host={host} h={{} as AutomationsHandlers} />)).toContain('data-action="open-workspace"');
    // The runs read as the shared chat cards (panel-chat ChatMessageCard).
    const occ = { run_id: "r3", index: 3, attempts: 1, fired_at: "2026-09-28T00:00:00Z", finished_at: "2026-09-28T00:01:00Z", status: "completed",
      trigger: { source_id: "schedule", summary: "every 1 day" }, user_turn: "Summarize the news", answer: "Three stories today.", notify: null, artifacts: [], waits: [], ledger_url: "/l" };
    const withRun = { ...ctl, state: { ...ctl.state, detail: { ...ctl.state.detail, occurrences: [occ] } } };
    const transcript = renderToStaticMarkup(<AutomationDetailView ctl={withRun} host={host} h={{} as AutomationsHandlers} />);
    expect(transcript).toMatch(/pc-chat-item pc-chat-item--[a-z]+[^>]*>[^]*Summarize the news/);
    expect(transcript).toMatch(/pc-chat-item[^]*Three stories today\./);
    const bare = { on_open_run: () => {}, on_open_session: () => {} };
    expect(automation_panel_props(ctl, bare)!.onOpenWorkspace).toBeUndefined();
  });
});

describe("gateway-supplied links (ledger, artifacts) open through the Observer's credentials", () => {
  const occ = {
    run_id: "r3", index: 3, attempts: 1, fired_at: "2026-09-28T00:00:00Z", finished_at: "2026-09-28T00:01:00Z", status: "completed",
    trigger: { source_id: "schedule", summary: "every 1 day" }, user_turn: "Summarize", answer: "Done.", notify: null,
    artifacts: [{ artifact_id: "a9", name: "digest.html", mime_type: "text/html", url: "/api/gateway/runs/r3/artifacts/a9/content" }],
    waits: [], ledger_url: "/api/gateway/runs/r3/ledger",
  };
  const ctl_with = () =>
    ({ state: { selected_id: "a1", busy: false, trigger_sources: [], detail: { automation_id: "a1", summary: summary(), occurrences: [occ], next_cursor: null } } }) as any;

  async function opened_urls(base_url: string): Promise<{ urls: string[]; auth: Array<string | null>; tabs: string[] }> {
    const urls: string[] = [];
    const auth: Array<string | null> = [];
    const tabs: string[] = [];
    vi.stubGlobal("fetch", async (u: string, init: any) => {
      urls.push(String(u));
      auth.push(init?.headers?.Authorization ?? null);
      return new Response("<script>alert(1)</script>", { status: 200, headers: { "Content-Type": "text/html" } });
    });
    vi.stubGlobal("window", { open: (u: string) => tabs.push(u), setTimeout: () => 0 });
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: (b: Blob) => `blob:${b.type}`, revokeObjectURL: () => {} }));
    const gw = new GatewayClient({ base_url, auth_token: base_url ? "tok" : "" });
    const p = automation_panel_props(ctl_with(), { on_open_run: () => {}, on_open_session: () => {}, fetch_gateway: gw.fetch_gateway })!;
    const { AutomationPanelWithMarkdown } = await import("@abstractframework/panel-chat");
    // The panel renders buttons (never raw hrefs) for the ledger and the artifact.
    const html = renderToStaticMarkup(<AutomationPanelWithMarkdown {...p} />);
    expect(html).toContain('data-action="open-ledger-json"');
    // Card chrome (spec F): the run's files are the answer card's chips, never the panel's own list.
    expect(html).not.toContain('data-action="open-artifact"');
    expect(html).not.toContain("af-auto-artifacts");
    expect(html).not.toContain('href="/api/gateway/');
    // What those buttons call: the kit's open through our fetch.
    const { openGatewayResource } = await import("@abstractframework/panel-chat");
    await openGatewayResource(gw.fetch_gateway, occ.ledger_url, { name: "ledger.json" });
    await openGatewayResource(gw.fetch_gateway, occ.artifacts[0].url, { name: "digest.html" });
    return { urls, auth, tabs };
  }

  it("mounted (same origin): relative to the base, through the app's session", async () => {
    const r = await opened_urls("");
    expect(r.urls).toEqual(["api/gateway/runs/r3/ledger", "api/gateway/runs/r3/artifacts/a9/content"]);
    expect(r.tabs.every((t) => t === "blob:text/plain;charset=utf-8")).toBe(true); // HTML opens as text, never a page
  });

  it("direct gateway URL: <base>/api/gateway/… with this connection's bearer", async () => {
    const r = await opened_urls("http://gw:8080");
    expect(r.urls).toEqual(["http://gw:8080/api/gateway/runs/r3/ledger", "http://gw:8080/api/gateway/runs/r3/artifacts/a9/content"]);
    expect(r.auth).toEqual(["Bearer tok", "Bearer tok"]);
  });

  // Operator 2026-11-27: an automation reads as a chat; the old run frame (its Run details with the
  // ledger buttons) is gone. The chat's file chips read through the gateway's fetch (next test).
  it("the Automations page mounts the header card and the automation's chat, no run frame", () => {
    const base = ctl_with();
    const ctl = { state: { ...INITIAL_AUTOMATIONS_STATE, ...base.state, items: [base.state.detail.summary] }, subscribe: () => () => {}, refresh: async () => {} } as any;
    const gw = new GatewayClient({ base_url: "", auth_token: "" });
    const html = renderToStaticMarkup(
      <AutomationsPage ctl={ctl} gateway={gw} active={false} available={{ available: true, reason: "" }} host={{ on_open_run: () => {}, on_open_session: () => {} }} h={{} as AutomationsHandlers} />,
    );
    expect(html).toContain("af-auto-headcard");
    expect(html).toContain("pc-automation-chat");
    expect(html).not.toContain('data-action="open-ledger-json"');
    expect(html).not.toContain('data-chrome="card"');
  });

  it("the panel is handed the Observer's credentialed fetch", () => {
    const f = async () => new Response("");
    expect(automation_panel_props(ctl_with(), { on_open_run: () => {}, on_open_session: () => {}, fetch_gateway: f })!.fetchGateway).toBe(f);
  });
});
