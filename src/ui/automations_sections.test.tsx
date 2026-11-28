// ADR 0048 + spec A ("hide failed"): the list draws the gateway's order in the kit's groups
// (`automationGroups` + `AutomationGroupFold`) — the main list, then "Failed · N" (open until
// folded) and "Paused · N" (folded until opened), each fold remembered per app ("observer") — and
// an explicit status filter draws every row it returned as one list.
import React from "react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import type { AutomationSummary } from "@abstractframework/ui-kit";

import { createAutomationsClient } from "@abstractframework/ui-kit";
import { AutomationsController, INITIAL_AUTOMATIONS_STATE, automation_groups, type AutomationsHost, type AutomationsState } from "./automations";
import { AutomationsListView, type AutomationsHandlers } from "./automations_page";
import { served_summary } from "./served_summary";

const base = (): AutomationSummary => served_summary(JSON.parse(readFileSync(join(__dirname, "fixtures/list-gateway-0.13.json"), "utf8")).items[0]);
const row = (id: string, title: string, status: string, section?: string): AutomationSummary =>
  ({ ...base(), automation_id: id, title, status, ...(section ? { section } : {}) }) as AutomationSummary;
const noop = {
  on_select() {}, on_row_action() {}, on_legacy_action() {}, on_confirm_archive() {}, on_cancel_archive() {},
  on_status_filter() {}, on_refresh() {}, on_new() {}, on_show_archived() {}, on_show_paused() {}, on_show_failed() {},
} as AutomationsHandlers;
const state = (items: AutomationSummary[], patch: Partial<AutomationsState> = {}): AutomationsState =>
  ({ ...INITIAL_AUTOMATIONS_STATE, items, loaded: true, ...patch });
const html = (st: AutomationsState) => renderToStaticMarkup(
  <AutomationsListView state={st} available={{ available: true, reason: "" }} h={noop} />);

const served = [row("b", "Bravo digest", "active", "active"), row("a", "Alpha monitor", "completed", "active"),
  row("f", "Python release watch", "failed", "failed"), row("p", "Consolidate my notes", "paused", "paused")];

/** The fold of `group` in the markup ("" when absent). */
const fold = (markup: string, group: string) => new RegExp(`<section class="af-auto-group" data-section="${group}"[^]*?</section>`).exec(markup)?.[0] ?? "";

describe("automation groups (ADR 0048, spec A)", () => {
  it("keeps the served order: the main list, then Failed (open), then Paused (folded)", () => {
    const g = automation_groups(state(served))!;
    expect(g.active.rows.map((r) => r.automation_id)).toEqual(["b", "a"]);
    expect(g.failed.rows.map((r) => r.automation_id)).toEqual(["f"]);
    expect(g.paused.rows.map((r) => r.automation_id)).toEqual(["p"]);
    const m = html(state(served));
    expect(m.indexOf("Bravo digest")).toBeLessThan(m.indexOf("Alpha monitor"));
    expect(m.indexOf("Alpha monitor")).toBeLessThan(m.indexOf('data-section="failed"'));
    expect(m.indexOf('data-section="failed"')).toBeLessThan(m.indexOf('data-section="paused"'));
    // Failed is open by default: its rows are drawn; Paused is folded: its rows are not.
    expect(fold(m, "failed")).toContain('aria-expanded="true"');
    expect(fold(m, "failed")).toContain("Python release watch");
    expect(fold(m, "paused")).toContain('aria-expanded="false"');
    expect(m).not.toContain("Consolidate my notes");
    // The labels carry the gateway's figures when it serves them.
    const counted = html(state(served, { paused_count: 7, failed_count: 4 }));
    expect(fold(counted, "failed")).toContain(">Failed · 4</span>");
    expect(fold(counted, "paused")).toContain(">Paused · 7</span>");
    // Folding Failed is "hide failed"; opening Paused shows its rows after Failed.
    const flipped = html(state(served, { show_failed: false, show_paused: true }));
    expect(fold(flipped, "failed")).toContain('aria-expanded="false"');
    expect(flipped).not.toContain("Python release watch");
    expect(fold(flipped, "paused")).toContain("Consolidate my notes");
  });

  it("no failed row: no Failed fold, whatever count the gateway serves", () => {
    const none = served.filter((r) => r.status !== "failed");
    expect(fold(html(state(none, { failed_count: 0 })), "failed")).toBe("");
  });

  it("an older gateway (no section) still folds a failed automation; a status filter draws one list", () => {
    const older = served.map(({ section: _s, ...r }: any) => r as AutomationSummary);
    const g = automation_groups(state(older))!;
    expect(g.active.rows.map((r) => r.automation_id)).toEqual(["b", "a", "p"]);
    expect(g.failed.rows.map((r) => r.automation_id)).toEqual(["f"]);
    expect(fold(html(state(older)), "paused")).toBe("");
    expect(automation_groups(state([served[3]], { status_filter: "paused" }))).toBeNull();
    const filtered = html(state([served[2]], { status_filter: "failed" }));
    expect(filtered).toContain("Python release watch");
    expect(filtered).not.toContain("af-auto-group");
  });
});

describe("the folds are remembered per app (kit storage, app key observer)", () => {
  const g = globalThis as { localStorage?: Storage };
  afterEach(() => {
    delete g.localStorage;
  });
  const memory = (): Storage => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, get length() { return m.size; } } as Storage;
  };
  const controller = () => new AutomationsController(createAutomationsClient({ fetch: () => Promise.reject(new Error("no network")), baseUrl: "" }), {} as AutomationsHost, []);

  it("defaults: Failed open, Paused folded; a choice survives a new controller (a reload)", () => {
    g.localStorage = memory();
    const first = controller();
    expect([first.state.show_failed, first.state.show_paused]).toEqual([true, false]);
    first.set_show_failed(false);
    first.set_show_paused(true);
    expect(g.localStorage.getItem("af_automation_group_open:observer:failed")).toBe("0");
    expect(g.localStorage.getItem("af_automation_group_open:observer:paused")).toBe("1");
    const reloaded = controller();
    expect([reloaded.state.show_failed, reloaded.state.show_paused]).toEqual([false, true]);
  });
});
