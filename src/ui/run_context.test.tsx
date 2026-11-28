// "Context" of an automation run: what the run was given (operator 2026-11-27: "a clean simple way to
// check the context that was used in the trigger, eg the accumulated runs"). The pure mapping of the
// gateway's two answers (GET runs/{id}/input_data, GET runs/{id}) into the dialog's parts, each part
// absent when the inputs lack it, numbers read from the receipt only; the body in every state; and,
// against the hermetic stub, the dialog reading the occurrence's own run.
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AUTOMATION_EDIT_WORDS } from "@abstractframework/ui-kit";

import { createAutomationsClient } from "@abstractframework/ui-kit";
import { RunContextBody, run_context_view, summary_sentence, type RunContextReader } from "./run_context";
import { GatewayClient } from "../lib/gateway_client";
import { AutomationsController, automation_row_view, observer_automations_host } from "./automations";
import { AutomationDetailView, type AutomationsHandlers, type PanelHostHandlers } from "./automations_page";
// @ts-expect-error — plain ESM script, no types
import { CONTEXT_ID, CONTEXT_RECEIPT, CONTEXT_RUNS, CONTEXT_SYSTEM, RUNNING_ID, RUNNING_PAST_RUNS, startAutomationsStub, stubRunId } from "../../scripts/automations_stub_server.mjs";

const W = AUTOMATION_EDIT_WORDS.context;
const turn = (role: string, content: unknown, run_id: string) => ({ role, content, metadata: { kind: "session_turn", run_id, ts: "2026-11-01T00:00:00Z" } });
const RECEIPT = { policy: "most_recent_whole_turns", max_tokens: 100000, replayed_messages: 4, replayed_tokens: 90992, dropped_messages: 18, dropped_tokens: 63607, dropped_counts_complete: true };
const TRIGGER = "[Trigger manual@1 · occurrence 47 · fired 2026-11-27T19:00:44Z]\nWrite the digest.";
const INPUT = {
  run_id: "r47",
  input_data: {
    use_context: true,
    context: {
      task: "You are an expert journalist.",
      messages: [
        turn("user", "[Trigger schedule@1 · occurrence 45]\nWrite the digest.\nmore", "r45"),
        turn("assistant", "\n# Digest 45\n\nBody 45.", "r45"),
        turn("user", [{ type: "text", text: "Task 46" }, { type: "image_url", image_url: { url: "data:x" } }], "r46"),
        turn("assistant", "Answer 46", "r46"),
        // This run's own turn, after the earlier ones in a finished run's record: never carried in.
        { role: "user", content: TRIGGER, metadata: { kind: "agent_turn", message_id: "m1" } },
        { role: "assistant", content: "[skim_websearch]: …", metadata: { kind: "tool_observation", tool_name: "skim_websearch" } },
      ],
    },
    provider: "endpoint:airelay",
    model: "gpt-6.1-terra",
    system: "Write for voice.",
    prompt: TRIGGER,
    tools: ["fetch_url", "web_search"],
  },
};

describe("run_context_view (inputs → the dialog's parts)", () => {
  it("builds on earlier runs: the receipt's numbers, the carried messages oldest first, the instructions, the trigger, the details", () => {
    const d = run_context_view(INPUT, { run_id: "r47", session_history: RECEIPT }, TRIGGER);
    expect(d.summary).toEqual({ kind: "builds_on", messages: 4, tokens: 90992, budget: 100000 });
    expect(summary_sentence(d.summary)).toBe("Builds on earlier runs: 4 earlier messages carried in, 90,992 of 100,000 tokens.");
    expect(d.count_differs).toBeNull();
    expect(d.earlier.map((m) => [m.who, m.first_line, m.run_id])).toEqual([
      ["task", "[Trigger schedule@1 · occurrence 45]", "r45"],
      ["answer", "# Digest 45", "r45"],
      ["task", "Task 46", "r46"],
      ["answer", "Answer 46", "r46"],
    ]);
    expect(d.earlier[1].text).toBe("\n# Digest 45\n\nBody 45.");
    expect(d.instructions).toEqual([
      { kind: "system", text: "Write for voice." },
      { kind: "context_task", text: "You are an expert journalist." },
    ]);
    expect(d.trigger).toBe(TRIGGER);
    expect(d.details).toEqual({ model: "endpoint:airelay / gpt-6.1-terra", tools: ["fetch_url", "web_search"] });
    expect(d.raw).toBe(INPUT);
  });

  it("starts fresh: no receipt and no earlier messages → the sentence, no list", () => {
    const d = run_context_view({ input_data: { use_context: false, prompt: TRIGGER } }, { run_id: "r", session_history: null }, TRIGGER);
    expect(d.summary).toEqual({ kind: "starts_fresh" });
    expect(summary_sentence(d.summary)).toBe(W.starts_fresh);
    expect(d.earlier).toEqual([]);
  });

  it("each optional part is absent when the inputs lack it", () => {
    const d = run_context_view({ input_data: {} }, {}, "");
    expect(d.instructions).toEqual([]);
    expect(d.earlier).toEqual([]);
    expect(d.details).toEqual({ model: null, tools: null });
    expect(d.trigger).toBe("");
    const html = renderToStaticMarkup(<RunContextBody state={{ status: "ready", data: d }} />);
    for (const part of ["instructions", "earlier", "trigger", "details"]) expect(html).not.toContain(`data-part="${part}"`);
    expect(html).toContain('data-part="raw"');
    // An inputs answer with nothing usable at all still maps (null, a list, a string).
    for (const bad of [null, [], "x", { input_data: null }, { input_data: { context: { messages: "x" } } }]) expect(run_context_view(bad, null, "").summary).toEqual({ kind: "starts_fresh" });
  });

  it("a model without a provider, an empty tool list, a tools list of objects", () => {
    expect(run_context_view({ input_data: { model: "qwen3:8b", tools: [] } }, null, "").details).toEqual({ model: "qwen3:8b", tools: [] });
    expect(run_context_view({ input_data: { tools: [{ name: "web_search" }, { other: 1 }] } }, null, "").details.tools).toEqual(["web_search"]);
  });

  it("a figure the receipt does not carry is not shown; a count that differs is said", () => {
    const partial = run_context_view(INPUT, { session_history: { replayed_messages: 4 } }, TRIGGER);
    expect(partial.summary).toEqual({ kind: "builds_on_no_numbers" });
    expect(summary_sentence(partial.summary)).toBe(W.builds_on_no_numbers);
    const noReceipt = run_context_view(INPUT, { session_history: null }, TRIGGER);
    expect(noReceipt.summary).toEqual({ kind: "builds_on_no_numbers" });
    const differs = run_context_view(INPUT, { session_history: { ...RECEIPT, replayed_messages: 72 } }, TRIGGER);
    expect(differs.count_differs).toEqual({ counted: 72, listed: 4 });
    expect(renderToStaticMarkup(<RunContextBody state={{ status: "ready", data: differs }} />)).toContain("The run&#x27;s record counts 72 earlier messages; 4 are listed here.");
  });
});

describe("RunContextBody", () => {
  it("loading and failure in plain words", () => {
    const loading = renderToStaticMarkup(<RunContextBody state={{ status: "loading" }} />);
    expect(loading).toContain(W.loading);
    expect(loading).toContain('role="status"');
    const failed = renderToStaticMarkup(<RunContextBody state={{ status: "failed", reason: "get_run_input_data failed: Run 'x' not found" }} />);
    expect(failed).toContain('role="alert"');
    expect(failed).toContain("Could not read what this run was given: get_run_input_data failed: Run &#x27;x&#x27; not found");
  });

  it("ready: summary, folded instructions, folded earlier runs (who + first line), the trigger, folded details, folded raw — in that order", () => {
    const html = renderToStaticMarkup(<RunContextBody state={{ status: "ready", data: run_context_view(INPUT, { session_history: RECEIPT }, TRIGGER) }} />);
    const at = (s: string) => html.indexOf(s);
    const order = ['data-fact="summary"', 'data-part="instructions"', 'data-part="earlier"', 'data-part="trigger"', 'data-part="details"', 'data-part="raw"'].map(at);
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).not.toMatch(/<details class="pc-run-ctx__fold"[^>]* open/);
    // The earlier messages are the shared chat card (panel-chat), the task a user card, the answer an assistant card.
    expect(html).toMatch(new RegExp(`<li data-who="task"[^>]*><div class="pc-chat-item pc-chat-item--user">[^]*?<span class="pc-chat-role">${W.from_task}</span>`));
    expect(html).toMatch(new RegExp(`<li data-who="answer"[^>]*><div class="pc-chat-item pc-chat-item--assistant">[^]*?<span class="pc-chat-role">${W.from_answer}</span>`));
    expect(html).toContain("<h1>Digest 45</h1>");
    expect(html).toContain(`<dd data-fact="model">endpoint:airelay / gpt-6.1-terra</dd>`);
    expect(html).toContain(`<dd data-fact="tools">fetch_url, web_search</dd>`);
    // Plain words only.
    expect(html).not.toMatch(/input_data<|session_history|replay/);
  });
});

describe("Context against the stub (real HTTP)", () => {
  let stub: any;
  beforeAll(async () => {
    stub = await startAutomationsStub({ port: 0, failedLive: true });
  });
  afterAll(async () => {
    await stub?.close();
  });

  it("the occurrence's own run id carries the inputs (12 earlier messages) and the receipt", async () => {
    const gw = new GatewayClient({ base_url: stub.url, auth_token: "" });
    const rid = stubRunId(CONTEXT_ID, CONTEXT_RUNS);
    const [input, run] = await Promise.all([gw.get_run_input_data(rid), gw.get_run(rid)]);
    const d = run_context_view(input, run, "x");
    expect(d.summary).toEqual({ kind: "builds_on", messages: CONTEXT_RECEIPT.replayed_messages, tokens: CONTEXT_RECEIPT.replayed_tokens, budget: CONTEXT_RECEIPT.max_tokens });
    expect(d.earlier).toHaveLength(12);
    expect(d.count_differs).toBeNull();
    expect(d.instructions[0]).toEqual({ kind: "system", text: CONTEXT_SYSTEM });
    const fresh = stubRunId(RUNNING_ID, RUNNING_PAST_RUNS);
    const f = run_context_view(await gw.get_run_input_data(fresh), await gw.get_run(fresh), "x");
    expect(f.summary).toEqual({ kind: "starts_fresh" });
  });
});

describe("the Observer panel: one way to look at a run's context; each run said once", () => {
  let stub: any;
  let ctl: AutomationsController;
  const NOW = Date.parse("2026-11-27T10:00:00Z");
  const noop = () => {};
  const handlers = new Proxy({}, { get: () => noop }) as unknown as AutomationsHandlers;
  beforeAll(async () => {
    stub = await startAutomationsStub({ now: () => NOW, failedLive: true });
    const gateway = new GatewayClient({ base_url: stub.url, auth_token: "" });
    ctl = new AutomationsController(createAutomationsClient({ fetch: (u, i) => fetch(u, i), baseUrl: stub.url }), observer_automations_host(gateway, () => "cmd", () => new Date(NOW).toISOString()), []);
    await ctl.refresh();
  });
  afterAll(async () => {
    await stub?.close();
  });
  const reader: RunContextReader = { input_data: async () => ({}), run: async () => ({}) };
  const count = (html: string, s: string) => html.split(s).length - 1;

  it("with a context reader: Context in every run's task footer; without: none; never 'What the agent received'", async () => {
    await ctl.select(CONTEXT_ID);
    const host: PanelHostHandlers = { on_open_run: noop, on_open_session: noop, read_run_context: reader };
    const html = renderToStaticMarkup(<AutomationDetailView ctl={ctl} host={host} h={handlers} />);
    expect(count(html, 'data-action="open-context"')).toBe(CONTEXT_RUNS);
    expect(html).not.toContain("af-auto-received");
    const plain = renderToStaticMarkup(<AutomationDetailView ctl={ctl} host={{ on_open_run: noop, on_open_session: noop }} h={handlers} />);
    expect(plain).not.toContain('data-action="open-context"');
    expect(plain).not.toContain("af-auto-received");
  });

  it("a run notified with its whole answer shows the answer once; one notified differently shows the sent message after its answer", async () => {
    await ctl.select(CONTEXT_ID);
    const html = renderToStaticMarkup(<AutomationDetailView ctl={ctl} host={{ on_open_run: noop, on_open_session: noop }} h={handlers} />);
    // A run's two chat messages: its task's card and the card after it (the answer).
    const cards = html.split(/(?=<div class="pc-chat-(?:item|hint)\b)/);
    const row = (i: number) => { const at = cards.findIndex((c) => c.includes(`data-foot="task" data-run-id="${stubRunId(CONTEXT_ID, i)}"`)); return `${cards[at]}${cards[at + 1]}`; };
    expect(count(row(7), "Run 7: three stories")).toBe(1);
    expect(row(7)).not.toContain('data-notify="true"');
    const r6 = row(6);
    expect(r6.indexOf('data-notify="true"')).toBeGreaterThan(r6.indexOf("Run 6: three stories"));
    expect(r6).toContain(AUTOMATION_EDIT_WORDS.run.notify_sent);
  });

  it("a list row says the run in progress once", () => {
    const running = ctl.state.items.find((s) => s.automation_id === RUNNING_ID)!;
    const v = automation_row_view(running, NOW);
    expect(v.current).toBe(`Run #${RUNNING_PAST_RUNS + 1} running`);
    expect(v.last_status).toBe("");
    const done = ctl.state.items.find((s) => s.automation_id === CONTEXT_ID)!;
    expect(automation_row_view(done, NOW).last_status).toBe(`#${CONTEXT_RUNS} completed`);
  });
});
