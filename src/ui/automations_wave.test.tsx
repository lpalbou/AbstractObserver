// The automations wave (untracked/automations-wave/SPEC.md v3) in the Observer:
// - C: ONE refresh timer — the open automation is re-read every 3 s while it has a run in
//   progress (its live line), else the 30 s list poll; never two reads at once;
// - C: the open automation's summary is the detail route's (only it carries `current_occurrence.live`);
// - D: a failed automation's row and panel enable exactly what `capabilities` lists, and its Active
//   switch sends `automation.resume`;
// - E: the Edit form offers "Choose per tool" when the page has the gateway's tool catalog.
// Against the automations stub with `failedLive` (real HTTP, the kit client and the kit panel).
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createAutomationsClient, normalizeToolCatalog, type AutomationSummary } from "@abstractframework/ui-kit";

// @ts-expect-error — plain ESM helper without type declarations
import { FAILED_DETAIL, FAILED_ID, FAILED_REASON, LIVE_STEPS_DONE, RUNNING_ID, startAutomationsStub } from "../../scripts/automations_stub_server.mjs";
import { GatewayClient } from "../lib/gateway_client";
import { AUTOMATIONS_POLL_MS, AutomationsController, automation_row_controls, observer_automations_host, poll_automations } from "./automations";
import { AutomationDetailView, AutomationsListView, type AutomationsHandlers, type PanelHostHandlers } from "./automations_page";

const NOW = Date.parse("2026-11-27T10:00:00Z");

type Stub = Awaited<ReturnType<typeof startAutomationsStub>>;

// --- the one timer -------------------------------------------------------------------------------

/** A controller double: each read is a promise the test settles; `subscribe` keeps the listener. */
function fake_controller(current: boolean) {
  const pending: Array<{ kind: "list" | "open"; done: () => void }> = [];
  let listener: (() => void) | null = null;
  const summary = (running: boolean) => ({ current_occurrence: running ? { index: 3, run_id: "r3", attempt: 1, status: "running" } : null }) as unknown as AutomationSummary;
  const ctl = {
    state: { detail: { summary: summary(current) } } as any,
    refresh: vi.fn(() => new Promise<void>((done) => pending.push({ kind: "list", done }))),
    refresh_open: vi.fn(() => new Promise<void>((done) => pending.push({ kind: "open", done }))),
    subscribe: (fn: () => void) => {
      listener = fn;
      return () => {
        listener = null;
      };
    },
  };
  return {
    ctl,
    pending,
    /** Settles the oldest read in flight. */
    async settle() {
      pending.shift()!.done();
      await Promise.resolve();
      await Promise.resolve();
    },
    set_running(running: boolean) {
      ctl.state = { detail: { summary: summary(running) } };
      listener?.();
    },
    get subscribed() {
      return listener !== null;
    },
  };
}

describe("one refresh timer (spec C)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("reads at once, then every 30 s while nothing runs (the whole list each time)", async () => {
    const f = fake_controller(false);
    const stop = poll_automations(f.ctl, { visible: () => true });
    expect(f.ctl.refresh).toHaveBeenCalledTimes(1);
    await f.settle();
    await vi.advanceTimersByTimeAsync(AUTOMATIONS_POLL_MS - 1);
    expect(f.ctl.refresh).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(f.ctl.refresh).toHaveBeenCalledTimes(2);
    expect(f.ctl.refresh_open).not.toHaveBeenCalled();
    stop();
  });

  it("every 3 s while the open automation has a run in progress: only it, the list each 30 s", async () => {
    const f = fake_controller(true);
    const stop = poll_automations(f.ctl, { visible: () => true });
    await f.settle();
    for (let i = 1; i <= 9; i++) {
      await vi.advanceTimersByTimeAsync(3000);
      expect(f.ctl.refresh_open).toHaveBeenCalledTimes(i);
      await f.settle();
    }
    // 30 s after the last list read: the tick re-reads the list (and the open automation with it).
    await vi.advanceTimersByTimeAsync(3000);
    expect(f.ctl.refresh).toHaveBeenCalledTimes(2);
    expect(f.ctl.refresh_open).toHaveBeenCalledTimes(9);
    stop();
  });

  it("never a second read while one is in flight", async () => {
    const f = fake_controller(true);
    const stop = poll_automations(f.ctl, { visible: () => true });
    await f.settle();
    await vi.advanceTimersByTimeAsync(3000);
    expect(f.ctl.refresh_open).toHaveBeenCalledTimes(1);
    // The read hangs for a minute: nothing else is asked meanwhile.
    await vi.advanceTimersByTimeAsync(60_000);
    expect(f.ctl.refresh_open).toHaveBeenCalledTimes(1);
    expect(f.ctl.refresh).toHaveBeenCalledTimes(1);
    expect(f.pending).toHaveLength(1);
    // Settled: the next read waits its full delay again.
    await f.settle();
    await vi.advanceTimersByTimeAsync(2999);
    expect(f.ctl.refresh).toHaveBeenCalledTimes(1);
    stop();
  });

  it("opening a running automation cuts the pending 30 s wait to 3 s; hidden = the usual cadence", async () => {
    const f = fake_controller(false);
    const stop = poll_automations(f.ctl, { visible: () => true });
    await f.settle();
    await vi.advanceTimersByTimeAsync(1000);
    f.set_running(true);
    await vi.advanceTimersByTimeAsync(3000);
    expect(f.ctl.refresh_open).toHaveBeenCalledTimes(1);
    stop();
    expect(f.subscribed).toBe(false);
    // Hidden: 30 s even with a run in progress.
    const h = fake_controller(true);
    const stop_h = poll_automations(h.ctl, { visible: () => false });
    await h.settle();
    await vi.advanceTimersByTimeAsync(AUTOMATIONS_POLL_MS - 1);
    expect(h.ctl.refresh_open).not.toHaveBeenCalled();
    expect(h.ctl.refresh).toHaveBeenCalledTimes(1);
    stop_h();
  });

  it("stopped: no read after stop, even when the one in flight settles", async () => {
    const f = fake_controller(true);
    const stop = poll_automations(f.ctl, { visible: () => true });
    stop();
    await f.settle();
    await vi.advanceTimersByTimeAsync(AUTOMATIONS_POLL_MS * 2);
    expect(f.ctl.refresh).toHaveBeenCalledTimes(1);
    expect(f.ctl.refresh_open).not.toHaveBeenCalled();
  });
});

// --- against the stub ----------------------------------------------------------------------------

let stub: Stub;
let ctl: AutomationsController;

const handlers: AutomationsHandlers = {
  on_select: () => {},
  on_row_action: () => {},
  on_legacy_action: () => {},
  on_confirm_archive: () => {},
  on_cancel_archive: () => {},
  on_status_filter: () => {},
  on_refresh: () => {},
  on_new: () => {},
  on_show_archived: () => {},
  on_show_paused: () => {},
  on_show_failed: () => {},
};
const host: PanelHostHandlers = { on_open_run: () => {}, on_open_session: () => {} };

function unescape(html: string): string {
  return html.replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

describe("against the stub gateway with the failed-automation change", () => {
  beforeEach(async () => {
    stub = await startAutomationsStub({ now: () => NOW, failedLive: true });
    const client = createAutomationsClient({ fetch: (u, i) => fetch(u, i), baseUrl: stub.url });
    const gateway = new GatewayClient({ base_url: stub.url, auth_token: "" });
    ctl = new AutomationsController(client, observer_automations_host(gateway, () => "cmd-host", () => new Date(NOW).toISOString()), []);
    await ctl.refresh();
  });
  afterEach(async () => {
    await stub.close();
  });

  it("the open automation's summary is the detail route's: the live line survives a list refresh", async () => {
    await ctl.select(RUNNING_ID);
    expect(ctl.state.detail!.summary.current_occurrence?.live?.steps_done).toBe(LIVE_STEPS_DONE);
    await ctl.refresh();
    expect(ctl.state.detail!.summary.current_occurrence?.live?.steps_done).toBe(LIVE_STEPS_DONE);
    // The list row itself carries no live line (detail route only).
    expect(ctl.state.items.find((s) => s.automation_id === RUNNING_ID)!.current_occurrence?.live).toBeUndefined();
  });

  it("refresh_open re-reads only the open automation, and joins a read in flight", async () => {
    await ctl.select(RUNNING_ID);
    const before = stub.requests.length;
    await Promise.all([ctl.refresh_open(), ctl.refresh_open()]);
    const paths = stub.requests.slice(before).map((r: { path: string }) => r.path);
    expect(paths.filter((p: string) => p === `/api/gateway/automations/${RUNNING_ID}`)).toHaveLength(1);
    expect(paths.some((p: string) => p.startsWith("/api/gateway/automations?"))).toBe(false);
  });

  it("a failed automation: the row enables what capabilities list; its Active switch turns it back on", async () => {
    const failed = ctl.state.items.find((s) => s.automation_id === FAILED_ID)!;
    expect(failed.capabilities.sort()).toEqual(["archive", "discuss", "resume", "revise"]);
    const c = automation_row_controls(failed, false);
    expect([c.active.enabled, c.resume.enabled, c.edit.enabled, c.archive.enabled, c.discuss.enabled]).toEqual([true, true, true, true, true]);
    expect([c.pause.enabled, c.run_now.enabled]).toEqual([false, false]);
    // The row's switch (off, enabled) asks for "resume".
    const list = unescape(renderToStaticMarkup(<AutomationsListView state={ctl.state} available={{ available: true, reason: "" }} h={handlers} />));
    const row = new RegExp(`<li class="auto_row[^"]*" data-automation-id="${FAILED_ID}"[^]*?</li>`).exec(list)?.[0] ?? "";
    expect(row).toMatch(/role="switch"[^>]*data-action="active"[^>]*aria-checked="false"/);
    expect(row).not.toMatch(/data-action="active"[^>]*aria-disabled="true"/);
    for (const a of ["edit", "archive", "discuss"]) expect(row).not.toMatch(new RegExp(`<button[^>]*disabled=""[^>]*data-action="${a}"`));
    // The command the switch sends, through the page's controller: automation.resume.
    await ctl.row_action(failed, "resume");
    const cmd = stub.requests.filter((r: { method: string; path: string }) => r.method === "POST" && r.path === `/api/gateway/automations/${FAILED_ID}/commands`);
    expect(cmd.map((r: { body: { type: string } }) => r.body.type)).toEqual(["automation.resume"]);
    expect(ctl.state.items.find((s) => s.automation_id === FAILED_ID)!.status).toBe("active");
  });

  it("the panel of a failed automation says it has not restarted by itself, then why it stopped (the kit's failed note, two lines)", async () => {
    await ctl.select(FAILED_ID);
    const html = unescape(renderToStaticMarkup(<AutomationDetailView ctl={ctl} host={host} h={handlers} />));
    expect(html).toContain(`<span>This automation hit a problem and has not restarted by itself. You can restart it now.</span><span data-fact="failed_reason">${FAILED_REASON}</span>`);
  });

  it("a stopped automation: Restart in its row (in place of Run now) and in the header notice; it comes back active with a next run", async () => {
    const failed = ctl.state.items.find((s) => s.automation_id === FAILED_ID)!;
    const list = unescape(renderToStaticMarkup(<AutomationsListView state={ctl.state} available={{ available: true, reason: "" }} h={handlers} />));
    const row = new RegExp(`<li class="auto_row[^"]*" data-automation-id="${FAILED_ID}"[^]*?</li>`).exec(list)?.[0] ?? "";
    expect(row).toMatch(/<button type="button" class="btn btn_sm auto_action primary" data-action="restart"(?![^>]*disabled)[^>]*><svg[^]*?<span>Restart<\/span><\/button>/);
    expect(row).not.toContain('data-action="run_now"');
    await ctl.select(FAILED_ID);
    const html = unescape(renderToStaticMarkup(<AutomationDetailView ctl={ctl} host={host} h={handlers} />));
    expect(html).toMatch(/data-fact="failed"[^>]*>[^]*?data-action="notice-restart"[^>]*>[^]*?<span>Restart<\/span>/);
    // The raw error is under Details only, never in the header.
    expect(html).not.toContain(FAILED_DETAIL);
    await ctl.row_action(failed, "resume");
    const back = ctl.state.items.find((s) => s.automation_id === FAILED_ID)!;
    expect([back.status, back.section, Boolean(back.next_run_at)]).toEqual(["active", "active", true]);
    const after = unescape(renderToStaticMarkup(<AutomationsListView state={ctl.state} available={{ available: true, reason: "" }} h={handlers} />));
    expect(new RegExp(`<li class="auto_row[^"]*" data-automation-id="${FAILED_ID}"[^]*?</li>`).exec(after)?.[0] ?? "").not.toContain('data-action="restart"');
  });

  it("the Edit form offers Choose per tool exactly when the page has the tool catalog", async () => {
    await ctl.select(RUNNING_ID);
    const catalog = normalizeToolCatalog(await (await fetch(`${stub.url}/api/gateway/discovery/tools`)).json());
    expect(catalog.length).toBeGreaterThan(0);
    const edit = { open: true, on_change: () => {} };
    const withCatalog = renderToStaticMarkup(<AutomationDetailView ctl={ctl} host={host} h={handlers} edit={edit} toolCatalog={catalog} />);
    const without = renderToStaticMarkup(<AutomationDetailView ctl={ctl} host={host} h={handlers} edit={edit} />);
    expect(withCatalog).toMatch(/data-action="tool-choice"[^]*?data-value="per_tool"/);
    expect(without).toContain('data-action="tool-choice"');
    expect(without).not.toContain('data-value="per_tool"');
  });
});
