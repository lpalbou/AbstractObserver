// The automations wave in the Observer (untracked/automations-wave/SPEC.md v3) and the Edit form's
// Model section (ui-kit 0.9.31), hermetic: the Observer's dev server in-process, every /api request
// answered by the automations stub (scripts/automations_stub_server.mjs with `modelPins` and
// `failedLive`), every request to any other origin aborted and listed. Never touches a live gateway
// or a running app.
//
//   node scripts/automation_model_edit.shots.mjs [--out untracked/automations-wave/shots]
//        [--port 18977] [--pw <node_modules holding playwright-core>]
//
// One browser, two viewports (1440 x 900, 400 x 860), a fresh stub per viewport. Per viewport, the
// wave first:
//   w-list-failed-open    the list: main, "Failed · 1" open, "Paused · 2" folded
//   w-list-failed-folded  Failed folded; w-list-failed-reload: still folded after a reload
//   w-running-open        the running automation selected: its newest run's start at the top, the
//                         live line under its Running badge; then a refresh (3 s) moves nothing and
//                         "Load earlier runs" keeps the run in view at the same place
//   w-edit-interval       the Edit dialog on the every-24-hours automation: all six sections
//   w-edit-per-tool       "Choose per tool" open
//   w-edit-discard        Escape with an unsaved change: the Discard question
//   w-edit-flow-missing   the paused automation whose flow is not installed: Save disabled until
//                         another flow is chosen (w-edit-flow-chosen)
//   w-context-run         a run of the builds-on-earlier-runs automation: trigger, then the answer once
//                         (it notified with its whole answer), one "Context" button, no "What the
//                         agent received"; w-context-notify: a run that sent a different message shows
//                         it after its answer
//   w-context-open        its Context dialog: the summary line (the receipt's numbers), the 12 earlier
//                         messages folded, the trigger message; w-context-earlier: one unfolded
//   w-context-fresh       the Context of a run that starts fresh
// then the Model section:
//   a-edit-model    Edit form open on the automation pinned to a model its provider no longer lists
//   a-model-list    the Model list open on it
//   a-reasoning     a model that advertises reasoning levels chosen: "Reasoning effort" offered
//   b-edit-model    Edit form open on the automation with nothing pinned
//   c-edit-empty    Edit form open on an automation pinned to a provider that lists no models
//                   (no warning: an empty list proves nothing; the model reads "(saved)")
//   a-details       (a)'s Details dialog (the Model row)
// Since 2026-11-27 an automation is a chat (the kit's AutomationHeaderCard, then panel-chat's
// AutomationChat): w-running-open checks the opening at the first unseen answer (else the newest
// task) and the live line in the answer's footer; w-load-earlier uses the thread's own control;
// x-chip-edit: a header chip opens the Edit dialog at its section; every x walk runs `viewChecks`
// (header card first, thread second, no run's words outside a message, no "[Trigger", no 32-hex id,
// no run frame, the title on one line at 1440).
// and the v4 addendum (spec F/G/H, one message, one header), `x-*`:
//   x-header        one header: title, state, ONE Run now/Stop, Edit, Details, Archive; the task; the
//                   chips; no fold above or in it (x-details: the Details dialog; x-workspaces: the
//                   Workspaces chip opens the chooser in the kit's modal)
//   x-run-done      a completed run: the stamp INSIDE both cards, a speaker on the answer, copy, the
//                   PDF as a named chip with its icon, the trigger's attachment, no raw id anywhere
//   x-run-live      a run in progress: the card's working state + the live line in its footer
//   x-failed, x-paused   the failed / paused automation's header: its reason once
//   x-context       the Context view: earlier runs as chat cards labelled by their run
// then four saves on (a), each checked on the PATCH body the stub received: "Reasoning & speed"
// opened, nothing chosen, the title changed → no `target`; a title-only edit → only `title`;
// another model → the new provider/model at both levels of `target.input_data` (top level and
// `_runtime`) and nothing else; the default → them removed at both levels; and on the interval
// automation: every 24 hours → daily at 08:00 sends only `trigger`, `schedule@2`, no
// `start_at`/`anchor`; a title-only save sends only `title`; the failed automation's Active switch
// sends `automation.resume`.
// Output: <out>/<screen>.<viewport>.png and <out>/report.json (checks, texts read on screen,
// page errors, blocked requests, every 404). Exit code 1 when a check fails, when a request
// reaches another local port or the dev server's own gateway proxy, or on a 404 that is not on
// NOT_FOUND_ALLOWED below.
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

import {
  FILE_ATTACHMENT,
  FILE_OFFLOADS,
  FILE_PDF,
  CONTEXT_ID,
  CONTEXT_NOTIFY_OTHER,
  CONTEXT_RECEIPT,
  CONTEXT_RUNS,
  FAILED_DETAIL,
  FAILED_REASON,
  stubRunId,
  EMPTY_LIST_MODEL,
  FAILED_ID,
  FLOW_MISSING_ID,
  INTERVAL_ID,
  LIVE_STEPS_DONE,
  MISSING_MODEL,
  MODEL_EMPTY_LIST_ID,
  MODEL_PINNED_ID,
  MODEL_UNPINNED_ID,
  REASONING_LEVELS,
  REASONING_MODEL,
  RUNNING_ID,
  RUNNING_PAST_RUNS,
  STUB_MODELS,
  startAutomationsStub,
} from "./automations_stub_server.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1]]] : acc), []),
);
const OUT = path.resolve(ROOT, args.out || "untracked/automations-wave/shots");
const PORT = Number(args.port || 18977);
const PW_ROOT = args.pw || path.resolve(ROOT, "../abstractcode/web/node_modules");
// `--only x`: the v4 walk alone (spec F/G/H), for a quick look; the full walk otherwise.
const ONLY = args.only || "";
const pw = createRequire(path.join(PW_ROOT, "noop.js"))("playwright-core");
fs.mkdirSync(OUT, { recursive: true });

const VIEWPORTS = [
  { name: "1440", width: 1440, height: 900, touch: false },
  { name: "400", width: 400, height: 860, touch: true },
];
const NEW_MODEL = { provider: MISSING_MODEL.provider, model: STUB_MODELS[MISSING_MODEL.provider][0] };

// The 404s this harness expects, each with why. Any other 404 fails the run (a route the feature
// needs that the stub does not answer would otherwise pass silently).
const NOT_FOUND_ALLOWED = [
  // Gateway routes the automations stub does not serve; none is part of the Model section.
  { path: /^\/api\/gateway\/entities$/, why: "the Entities strip (not on this page's subject)" },
  { path: /^\/api\/gateway\/me\/email$/, why: "email status for the Edit form's email options (they show as not set up)" },
  { path: /^\/api\/gateway\/me\/email\/accounts$/, why: "mailboxes for email triggers (none here)" },
  { path: /^\/api\/gateway\/triggers\/connections$/, why: "trigger connections, for naming feed/mail triggers (schedules only here)" },
  { path: /^\/api\/gateway\/voice\/defaults$/, why: "voice defaults for the app's dictation button" },
];
const allowed404 = (url) => {
  const p = new URL(url).pathname;
  return NOT_FOUND_ALLOWED.find((a) => a.path.test(p));
};

async function assertFree(port) {
  await new Promise((ok, fail) => {
    const s = net.createServer();
    s.once("error", () => fail(new Error(`port ${port} is in use: pick another with --port`)));
    s.listen(port, "127.0.0.1", () => s.close(ok));
  });
}

await assertFree(PORT);
// Nothing should reach the dev server's own gateway proxy (the browser routes answer every /api
// request), but if anything did, it goes to a stub, never to the default :8080.
const guard = await startAutomationsStub({ port: 0, modelPins: true, failedLive: true });
process.env.ABSTRACTOBSERVER_GATEWAY_URL = guard.url;
const { createServer } = await import("vite");
const vite = await createServer({
  configFile: path.join(ROOT, "vite.config.ts"),
  root: ROOT,
  server: { port: PORT, host: "127.0.0.1", strictPort: true },
  // Re-bundle the kit: a re-packed kit of the same version keeps the lockfile, so the dependency
  // cache would otherwise serve the previous build.
  optimizeDeps: { force: true },
  logLevel: "error",
});
await vite.listen();
const ORIGIN = `http://127.0.0.1:${PORT}`;

const report = { origin: ORIGIN, viewports: {}, blocked: [], errors: [], not_found: [], guard_requests: 0 };
const checks = [];
const check = (vp, name, ok, detail) => {
  checks.push({ viewport: vp, name, ok: Boolean(ok), ...(detail !== undefined ? { detail } : {}) });
  process.stdout.write(`${ok ? "ok  " : "FAIL"} ${vp} ${name}${ok || detail === undefined ? "" : `: ${JSON.stringify(detail)}`}\n`);
};

const json = (route, body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
// The tool catalog and the flow list come from the stub (the Edit form's "Choose per tool" and Flow).
const EMPTY = { "/api/gateway/runs": { items: [] }, "/api/gateway/apps": { apps: [] } };

async function routeAll(ctx, stub) {
  await ctx.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "data:" || u.protocol === "blob:") return route.continue();
    if (u.origin !== ORIGIN) {
      report.blocked.push(`${route.request().method()} ${u.href}`);
      return route.abort();
    }
    const p = u.pathname;
    if (p === "/api/connection/gateway") return json(route, { ok: true, gateway_url: stub.url, has_session: true, gateway: { ok: true, principal: { user_id: "stub-user" } } });
    if (EMPTY[p] && route.request().method() === "GET") return json(route, EMPTY[p]);
    if (p.startsWith("/api/gateway/")) return route.fulfill({ response: await route.fetch({ url: `${stub.url}${p}${u.search}` }) });
    if (p.startsWith("/api/")) return json(route, { detail: { reason_code: "not_found", message: `Not served in this harness: ${p}` } }, 404);
    return route.continue();
  });
}

async function nav(page, label) {
  const item = page.locator(".shell_nav_item", { hasText: label }).first();
  if (!(await item.isVisible())) {
    await page.locator("[data-nav-toggle]").first().click();
    await item.waitFor({ state: "visible", timeout: 5000 });
  }
  await item.click();
  await page.waitForTimeout(400);
}

async function closeDialogs(page) {
  for (let i = 0; i < 3; i++) {
    if (!(await page.locator("[role=dialog]:visible, .modal_backdrop:visible").count())) return;
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
  }
}

const row = (page, id) => page.locator(`.auto_row[data-automation-id="${id}"]`);
const MODEL_FIELD = '.af-edit-dialog .af-auto__revise [data-field="model"]';
const modelField = (page) => page.locator(MODEL_FIELD);
const dialog = (page) => page.locator(".af-modal.af-edit-dialog");

/** Opens the Edit dialog of `id` (from its row) and waits until the Model section has stopped loading. */
async function openEdit(page, id, { scrollToModel = true } = {}) {
  await row(page, id).locator('[data-action="edit"]').click();
  await dialog(page).waitFor({ timeout: 10000 });
  await modelField(page).waitFor({ timeout: 10000 });
  await page.waitForFunction((sel) => {
    const f = document.querySelector(sel);
    return f && !/Loading/.test(f.textContent || "");
  }, MODEL_FIELD, { timeout: 10000 });
  if (scrollToModel) await modelField(page).scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
}

/** Leaves the Edit dialog without saving (answering "Discard changes" when it asks). */
async function closeEdit(page) {
  const discard = page.locator('[data-action="edit-discard"]');
  if (!(await discard.isVisible().catch(() => false))) {
    await page.locator('[data-action="edit-cancel"]').first().click();
    await page.waitForTimeout(200);
  }
  if (await discard.isVisible().catch(() => false)) await discard.click();
  await dialog(page).waitFor({ state: "detached", timeout: 5000 });
  await page.waitForTimeout(200);
}

/**
 * The automation's header card, shown: panel-chat's AutomationView turns it into one row with
 * Controls when the full card would leave the runs less than most of the height (a short window);
 * Controls opens it over the runs. Every step that clicks Run now, Edit, Details, Archive, a chip or
 * the notice opens it first.
 */
async function openHeader(page) {
  await page.locator(".auto_detail_chat .pc-chat-thread").waitFor({ timeout: 10000 });
  await page.waitForTimeout(150);
  const toggle = page.locator('.auto_detail_chat .pc-automation-view[data-header="compact"] [data-action="toggle-header"]');
  if ((await toggle.count()) && (await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  await page.locator(".auto_detail_chat .af-auto-headcard").waitFor({ timeout: 10000 });
}

/** Opens a fold of the list ("failed" | "paused") when it is folded. */
async function openFold(page, group) {
  const t = page.locator(`[data-action="fold-${group}"]`).first();
  if ((await t.getAttribute("aria-expanded")) !== "true") await t.click();
  await page.waitForTimeout(200);
}

/** Picks `model` in the Model list of the open Edit form. */
async function chooseModel(page, model) {
  // The trigger toggles: open the list only when it is not open already.
  if (!(await page.locator('[role=listbox][aria-label="Model"]').isVisible())) await modelField(page).locator('[aria-haspopup="listbox"][aria-label="Model"]').click();
  await page.locator('[role=listbox][aria-label="Model"] [role=option]', { hasText: model }).first().click();
  await page.waitForTimeout(400);
}

/** The definition's target as the stub holds it now. */
async function targetOf(stub) {
  return (await (await fetch(`${stub.url}/api/gateway/automations/${MODEL_PINNED_ID}`)).json()).definition.target;
}

/** Presses Save; the `changes` of the PATCH the stub received for it (null when none came). */
async function save(page, stub, label, id = MODEL_PINNED_ID) {
  const patches = () => stub.requests.filter((r) => r.method === "PATCH" && r.path === `/api/gateway/automations/${id}`);
  const n = patches().length;
  await page.locator('[data-action="edit-save"]').first().click();
  for (let i = 0; i < 50; i++) {
    if (patches().length > n) {
      await page.waitForTimeout(800);
      return patches()[n].body?.changes ?? null;
    }
    await page.waitForTimeout(100);
  }
  process.stdout.write(`no PATCH after the ${label} save\n`);
  return null;
}

/** input_data with an empty `_runtime` dropped (an empty object pins nothing). */
function withoutEmptyRuntime(input) {
  if (!input || typeof input !== "object") return input;
  const out = { ...input };
  if (out._runtime && typeof out._runtime === "object" && !Object.keys(out._runtime).length) delete out._runtime;
  return out;
}

/** What scrolls sideways or sticks out of the window: the page itself, any scroll box in the panel, any model-section element. */
async function layout(page) {
  return page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    const name = (el) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === "string" ? `.${el.className.trim().split(/\s+/).join(".")}` : ""}`;
    const sideways = [...document.querySelectorAll(".auto_detail, .auto_detail *, .auto_list, .auto_list *, .af-modal, .af-modal *")]
      // The header card's chips are ONE swipeable row on a phone, by design (not an overflow).
      .filter((el) => !el.matches(".af-auto-headcard .af-auto__chips"))
      .filter((el) => ["auto", "scroll"].includes(getComputedStyle(el).overflowX) && el.scrollWidth > el.clientWidth + 1)
      .map((el) => {
        // The widest child that sticks out, to name the culprit.
        const box = el.getBoundingClientRect();
        const wide = [...el.querySelectorAll("*")].filter((c) => c.getBoundingClientRect().right > box.right + 1).slice(0, 3).map((c) => `${name(c)}${c.closest("[data-automation-id]") ? ` in ${c.closest("[data-automation-id]").getAttribute("data-automation-id")}` : ""}`);
        return `${name(el)} (${el.scrollWidth} > ${el.clientWidth}: ${wide.join(", ")})`;
      });
    const outside = [...document.querySelectorAll(".af-modal, .af-modal *, .auto_list *, [role=listbox], [role=listbox] *")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && (r.right > w + 0.5 || r.left < -0.5);
      })
      .map(name);
    return { clientWidth: w, scrollWidth: document.documentElement.scrollWidth, sideways, outside };
  });
}

async function shot(page, vp, name) {
  const file = path.join(OUT, `${name}.${vp.name}.png`);
  await page.screenshot({ path: file });
  const l = await layout(page);
  report.viewports[vp.name][name] = { file: path.relative(ROOT, file), layout: l };
  check(vp.name, `${name}: nothing scrolls sideways or sticks out`, l.scrollWidth <= l.clientWidth && !l.sideways.length && !l.outside.length, l);
  return l;
}

// --- the automations wave ----------------------------------------------------------------------

const NEWEST_RUN_ID = `${RUNNING_ID.slice(0, 24)}${String(RUNNING_PAST_RUNS + 1).padStart(12, "0")}`;
// An automation is a chat (operator 2026-11-27): a run is its task message (the shared chat card
// whose footer names the run) and the card right after it (its answer, its failure, or a hint line).
const TASK_SEL = (runId) => `.auto_detail .pc-chat-item:has(> .pc-chat-footer [data-foot="task"][data-run-id="${runId}"])`;
const occ = (page, runId) => page.locator(TASK_SEL(runId));
const answerOf = (page, runId) => page.locator(`${TASK_SEL(runId)} + :is(.pc-chat-item, .pc-chat-hint)`);

/** Where a run's task message sits in the area that scrolls it (the nearest scrolling ancestor, else the page). */
async function rowPlace(page, runId) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    let p = el.parentElement;
    while (p && p !== document.body && p !== document.documentElement) {
      const cs = getComputedStyle(p);
      if (/(auto|scroll)/.test(cs.overflowY) && p.scrollHeight > p.clientHeight + 1) break;
      p = p.parentElement;
    }
    const inner = p && p !== document.body && p !== document.documentElement;
    const a = inner ? p.getBoundingClientRect() : { top: 0, height: window.innerHeight };
    const top = Math.max(a.top, 0);
    const bottom = Math.min(a.top + a.height, window.innerHeight);
    const r = el.getBoundingClientRect();
    const sc = inner ? p : document.scrollingElement;
    return { row_top: Math.round(r.top), area_top: Math.round(top), area_bottom: Math.round(bottom), scroll_top: sc.scrollTop, scroll_max: sc.scrollHeight - sc.clientHeight, page_scroll: window.scrollY, scroller: inner ? String(p.className) : "page" };
  }, TASK_SEL(runId));
}

/**
 * The automation view's own rules (operator 2026-11-27), on whatever automation is open: the pane's
 * first child is the header card and its second the thread; no run's words outside a chat message
 * card (the header's Task chip names the automation's task: a parameter); no text starts with
 * "[Trigger"; no 32-hex id; no run frame, unseen block, "After the run" or "Discuss this run"; the
 * title on one line at 1440.
 */
async function viewChecks(page, vp, label) {
  const v = await page.evaluate(() => {
    const pane = document.querySelector(".auto_detail_chat");
    // panel-chat's AutomationView: its top (the header card) first, the runs second.
    const view = pane?.querySelector(".pc-automation-view");
    const kids = view ? [...view.children] : [];
    const cards = [...(pane?.querySelectorAll(".pc-chat-item, .pc-chat-hint") || [])];
    // Each card's longest line of words (a paragraph's text is the same in the markdown it came from).
    const words = cards
      .map((c) => (c.querySelector(".pc-chat-body, .pc-chat-hint__text")?.innerText || "").split("\n").map((l) => l.trim()).sort((a, b) => b.length - a.length)[0] || "")
      .filter((t) => t.length >= 16)
      .map((t) => t.slice(0, 60));
    const clone = pane ? pane.cloneNode(true) : null;
    if (clone) for (const el of clone.querySelectorAll(".pc-chat-item, .pc-chat-hint, .af-auto__chip[data-fact='task']")) el.remove();
    const outside = clone ? clone.textContent || "" : "";
    const starts = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if ((n.textContent || "").trim().startsWith("[Trigger")) starts.push((n.textContent || "").trim().slice(0, 60));
    for (const el of document.querySelectorAll(".pc-chat-body")) if ((el.textContent || "").trim().startsWith("[Trigger")) starts.push((el.textContent || "").trim().slice(0, 60));
    const title = pane?.querySelector(".af-auto-headcard .af-auto__title");
    const lh = title ? parseFloat(getComputedStyle(title).lineHeight) || parseFloat(getComputedStyle(title).fontSize) * 1.3 : 1;
    return {
      first: String(kids[0]?.className || ""),
      second: String(kids[1]?.className || ""),
      leaked: words.filter((t) => outside.includes(t)),
      starts,
      frames: pane ? pane.querySelectorAll(".af-auto-occ, .af-auto__attention, [data-section='after-the-run'], [data-action='discuss']").length : -1,
      title_lines: title ? Math.round(title.getBoundingClientRect().height / lh) : 0,
    };
  });
  check(vp.name, `${label}: the view's top holds the header card, its second child is the thread`, /\bpc-automation-view__top\b/.test(v.first) && /\bpc-workflow-chat\b/.test(v.second), { first: v.first, second: v.second });
  check(vp.name, `${label}: no run's words outside a chat message card`, v.leaked.length === 0, v.leaked);
  check(vp.name, `${label}: no text on the page starts with "[Trigger"`, v.starts.length === 0, v.starts);
  check(vp.name, `${label}: no run frame, unseen block, After the run or Discuss`, v.frames === 0, v.frames);
  const ids = await rawIds(page);
  check(vp.name, `${label}: no 32-hex id on the page`, ids.length === 0, ids);
  if (vp.name === "1440") check(vp.name, `${label}: the title is on one line`, v.title_lines === 1, v.title_lines);
  return v;
}

/** Waits until the stub has served `n` more reads of `GET /automations/{id}` (the detail route). */
async function detailReads(page, stub, id, n, timeoutMs) {
  const reads = () => stub.requests.filter((r) => r.method === "GET" && r.path === `/api/gateway/automations/${id}`).length;
  const start = reads();
  const t0 = Date.now();
  while (reads() < start + n && Date.now() - t0 < timeoutMs) await page.waitForTimeout(100);
  return { reads: reads() - start, ms: Date.now() - t0 };
}

async function waveWalk(page, vp, stub) {
  const r = (report.viewports[vp.name].wave = {});
  // 1. The list: Failed open by default, Paused folded; Failed folded, still folded after a reload.
  const failedFold = page.locator('[data-action="fold-failed"]').first();
  await failedFold.waitFor({ timeout: 10000 });
  await failedFold.scrollIntoViewIfNeeded();
  r.fold_labels = await page.locator(".af-auto-group__label").allInnerTexts();
  check(vp.name, "list: Failed · 1 then Paused · 2", JSON.stringify(r.fold_labels) === JSON.stringify(["Failed · 1", "Paused · 2"]), r.fold_labels);
  check(vp.name, "list: Failed is open by default, its automation shown", (await failedFold.getAttribute("aria-expanded")) === "true" && (await row(page, FAILED_ID).isVisible()));
  check(vp.name, "list: Paused is folded by default", (await page.locator('[data-action="fold-paused"]').getAttribute("aria-expanded")) === "false" && (await row(page, FLOW_MISSING_ID).count()) === 0);
  const order = await page.evaluate(() => {
    const body = document.querySelector("#auto_list_body");
    const all = [...body.querySelectorAll(".auto_rows, .af-auto-group")];
    return all.map((el) => (el.classList.contains("af-auto-group") ? `fold:${el.getAttribute("data-section")}` : el.closest(".af-auto-group") ? null : "main")).filter(Boolean);
  });
  check(vp.name, "list: the main list, then Failed, then Paused", JSON.stringify(order) === JSON.stringify(["main", "fold:failed", "fold:paused"]), order);
  await shot(page, vp, "w-list-failed-open");
  await failedFold.click();
  await page.waitForTimeout(300);
  check(vp.name, "list: Failed folded hides its automation", (await failedFold.getAttribute("aria-expanded")) === "false" && (await row(page, FAILED_ID).count()) === 0);
  await failedFold.scrollIntoViewIfNeeded();
  await shot(page, vp, "w-list-failed-folded");
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector(".app-shell", { timeout: 20000 });
  await closeDialogs(page);
  if (!(await page.locator('[data-action="fold-failed"]').count())) await nav(page, "Automations");
  await page.locator('[data-action="fold-failed"]').first().waitFor({ timeout: 10000 });
  await page.waitForTimeout(400);
  check(vp.name, "list: Failed still folded after a reload", (await page.locator('[data-action="fold-failed"]').first().getAttribute("aria-expanded")) === "false" && (await row(page, FAILED_ID).count()) === 0);
  await page.locator('[data-action="fold-failed"]').first().scrollIntoViewIfNeeded();
  await shot(page, vp, "w-list-failed-reload");
  await openFold(page, "failed");

  // 2. The running automation: opens at its first unseen answer, else at its newest run's task; the
  // live line in its answer's footer.
  await row(page, RUNNING_ID).locator(".auto_row_main").click();
  await occ(page, NEWEST_RUN_ID).waitFor({ timeout: 10000 });
  await page.locator(".auto_detail_chat").evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(1200);
  await viewChecks(page, vp, "running");
  r.opened = await page.evaluate(() => {
    const list = document.querySelector(".auto_detail .pc-chat-thread");
    const box = list.getBoundingClientRect();
    const fresh = list.querySelector(".pc-auto-foot__new");
    const want = fresh ? fresh.closest(".pc-chat-item, .pc-chat-hint") : [...list.querySelectorAll('[data-foot="task"]')].pop()?.closest(".pc-chat-item");
    const t = want ? Math.round(want.getBoundingClientRect().top - box.top) : null;
    return { at: fresh ? "unseen" : "newest", offset: t, height: Math.round(box.height), end: list.scrollTop >= list.scrollHeight - list.clientHeight - 2 };
  });
  check(vp.name, "running: opens at its first unseen answer, else its newest run's task: at the top, or the thread is at its end with it in view", r.opened.offset !== null && r.opened.offset >= -2 && r.opened.offset < r.opened.height && (r.opened.offset <= 40 || r.opened.end), r.opened);
  const opened = await rowPlace(page, NEWEST_RUN_ID);
  const live = answerOf(page, NEWEST_RUN_ID).locator(".pc-chat-footer .af-auto-live");
  r.live_text = (await live.count()) ? await live.first().innerText() : null;
  check(vp.name, "running: the live line in its answer's footer (elapsed · what it does, steps so far)", r.live_text !== null && /\b\d+:\d\d\b/.test(r.live_text) && /search/i.test(r.live_text) && r.live_text.includes(`${LIVE_STEPS_DONE} steps so far`), r.live_text);
  await shot(page, vp, "w-running-open");
  // A refresh every 3 s (two of them) moves nothing.
  const waited = await detailReads(page, stub, RUNNING_ID, 2, 9000);
  r.refresh = waited;
  check(vp.name, "running: re-read every 3 s while it runs", waited.reads >= 2 && waited.ms < 8000, waited);
  await page.waitForTimeout(300);
  const after = await rowPlace(page, NEWEST_RUN_ID);
  r.after_refresh = after;
  check(vp.name, "running: a refresh does not move the scroll position", after && opened && Math.abs(after.row_top - opened.row_top) <= 1 && after.scroll_top === opened.scroll_top && after.page_scroll === opened.page_scroll, { opened, after });
  await shot(page, vp, "w-running-refreshed");
  // The thread's "load earlier" control keeps the run the person reads where it was.
  const more = page.locator('.auto_detail [data-action="load-earlier"]').first();
  r.load_more_label = (await more.count()) ? await more.innerText() : null;
  check(vp.name, "load earlier: the thread's control names how many runs are older", /^Earlier runs \(\d+ more\)$/.test(r.load_more_label || ""), r.load_more_label);
  const tasks = () => page.locator('.auto_detail [data-foot="task"]').count();
  const anchorId = await page.evaluate(() => {
    const list = document.querySelector(".auto_detail .pc-chat-thread");
    const box = list.getBoundingClientRect();
    return [...list.querySelectorAll('[data-foot="task"]')].find((f) => f.closest(".pc-chat-item").getBoundingClientRect().bottom > box.top + 4)?.getAttribute("data-run-id") ?? null;
  });
  const before = await rowPlace(page, anchorId);
  const shown = await tasks();
  // Pressed where it is (a click that scrolled the thread to the top would ask by the scroll instead).
  await more.evaluate((b) => b.click());
  await page.waitForFunction((n) => document.querySelectorAll('.auto_detail [data-foot="task"]').length > n, shown, { timeout: 10000 });
  await page.waitForTimeout(600);
  const kept = await rowPlace(page, anchorId);
  r.load_more = { anchorId, shown, before, kept, now: await tasks() };
  check(vp.name, "load earlier: the same run stays at the same place", kept && before && Math.abs(kept.row_top - before.row_top) <= 2, r.load_more);
  await shot(page, vp, "w-load-earlier");

  // 3. The failed automation's panel: the kit's failed note, two lines (it has not restarted by itself; then
  // the gateway's fact about what happened).
  await row(page, FAILED_ID).locator(".auto_row_main").click();
  const note = page.locator(".auto_detail .af-auto__failed");
  await note.waitFor({ timeout: 10000 });
  r.failed_note = await note.innerText();
  check(vp.name, "failed: the panel says it has not restarted by itself, then why it stopped", r.failed_note.startsWith(`This automation hit a problem and has not restarted by itself. You can restart it now.\n${FAILED_REASON}`), r.failed_note);
  await shot(page, vp, "w-failed-panel");

  // 4. The Edit dialog on the interval automation: all six sections, Choose per tool, Discard.
  await openEdit(page, INTERVAL_ID, { scrollToModel: false });
  r.sections = await dialog(page).locator("section.af-edit__section").evaluateAll((els) => els.map((e) => e.getAttribute("data-section")));
  check(vp.name, "edit: all six sections in order", JSON.stringify(r.sections) === JSON.stringify(["what", "model", "schedule", "memory", "tools", "results"]), r.sections);
  check(vp.name, "edit: Save is disabled while nothing changed", await page.locator('[data-action="edit-save"]').isDisabled());
  // A disabled Save is still a filled button; the focused Title's ring is not the accent colour.
  r.look = await page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.color = "var(--accent)";
    document.body.appendChild(probe);
    const accent = getComputedStyle(probe).color;
    probe.remove();
    const save = getComputedStyle(document.querySelector('.af-edit-dialog [data-action="edit-save"]')).backgroundColor;
    const title = document.querySelector('.af-edit-dialog [name="title"]');
    title.focus();
    const cs = getComputedStyle(title);
    return { accent, save, ring: { outline: cs.outlineStyle === "none" ? null : cs.outlineColor, shadow: cs.boxShadow, border: cs.borderColor } };
  });
  const transparent = (c) => !c || c === "transparent" || /rgba\([^)]*,\s*0\)$/.test(c);
  check(vp.name, "edit: a disabled Save is a filled button", !transparent(r.look.save), r.look);
  // Colours compared by their red, green and blue (a ring may carry an alpha).
  const rgbs = (c) => [...String(c || "").matchAll(/rgba?\((\d+),\s*(\d+),\s*(\d+)/g)].map((m) => `${m[1]},${m[2]},${m[3]}`);
  const accentRgb = rgbs(r.look.accent)[0];
  const ringRgbs = [...rgbs(r.look.ring.outline), ...rgbs(r.look.ring.shadow)];
  check(vp.name, "edit: the focused Title has a ring, not in the accent colour", Boolean(accentRgb) && ringRgbs.length > 0 && !ringRgbs.includes(accentRgb), { ...r.look, accentRgb, ringRgbs });
  await shot(page, vp, "w-edit-interval");
  await dialog(page).locator('[data-section="results"]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await shot(page, vp, "w-edit-interval-end");
  const perTool = dialog(page).locator('[data-action="tool-choice"] [data-value="per_tool"]');
  check(vp.name, "edit: Choose per tool is offered (the tool catalog is passed)", (await perTool.count()) === 1);
  await perTool.click();
  const editor = dialog(page).locator('[data-field="per-tool"]');
  await editor.waitFor({ timeout: 5000 });
  await editor.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  r.per_tool_text = (await editor.innerText()).slice(0, 400);
  check(vp.name, "edit: Choose per tool lists the catalog's tool groups", /\bWeb\b/.test(r.per_tool_text) && /\bFiles\b/.test(r.per_tool_text), r.per_tool_text);
  r.per_tool_section = await dialog(page).locator('[data-section="tools"]').innerText();
  check(vp.name, "edit: per tool on an automation with no tool list says it replaces the flow's tools", r.per_tool_section.includes("Choosing per tool replaces the flow's own tools with this selection."), r.per_tool_section.slice(0, 300));
  await shot(page, vp, "w-edit-per-tool");
  await dialog(page).locator('[name="title"]').fill("Daily standup notes, edited");
  await dialog(page).locator('[name="title"]').press("Escape");
  const asking = dialog(page).locator('.af-edit__bar[data-asking="true"]');
  await asking.waitFor({ timeout: 5000 }).catch(() => {});
  check(vp.name, "edit: Escape with unsaved changes asks Discard / Keep editing", (await asking.count()) === 1 && (await page.locator('[data-action="edit-discard"]').isVisible()) && (await page.locator('[data-action="edit-keep"]').isVisible()));
  check(vp.name, "edit: the dialog stays open while it asks", await dialog(page).isVisible());
  await shot(page, vp, "w-edit-discard");
  await page.locator('[data-action="edit-discard"]').click();
  await dialog(page).waitFor({ state: "detached", timeout: 5000 });

  // 5. The paused automation whose flow is not installed: Save only once another flow is chosen.
  await openFold(page, "paused");
  await openEdit(page, FLOW_MISSING_ID, { scrollToModel: false });
  const flow = dialog(page).locator('[data-field="flow"]');
  r.flow_text = await flow.innerText();
  check(vp.name, "flow missing: the Flow reads (not installed)", /not installed/i.test(r.flow_text), r.flow_text);
  await dialog(page).locator('[name="title"]').fill("Release notes digest, renamed");
  check(vp.name, "flow missing: Save stays disabled after a title change", await page.locator('[data-action="edit-save"]').isDisabled());
  await shot(page, vp, "w-edit-flow-missing");
  await flow.locator('[aria-haspopup="listbox"]').first().click();
  await page.locator('[role=option]', { hasText: "News digest" }).first().click();
  await page.waitForTimeout(500);
  check(vp.name, "flow missing: Save is enabled once another flow is chosen", await page.locator('[data-action="edit-save"]').isEnabled());
  check(vp.name, "flow missing: the not-installed note is gone once another flow is chosen", (await dialog(page).locator("[data-flow-missing]").count()) === 0);
  await shot(page, vp, "w-edit-flow-chosen");
  const flowSave = await save(page, stub, "flow", FLOW_MISSING_ID);
  r.flow_save = flowSave;
  check(vp.name, "flow missing: the save sends the chosen flow", flowSave?.target?.bundle_ref === "news-digest@1.2.0" && flowSave?.title === "Release notes digest, renamed", flowSave);
  // What the gateway says about why it is paused (`paused_reason`): shown only if the kit shows it.
  await row(page, FLOW_MISSING_ID).locator(".auto_row_main").click();
  await page.waitForTimeout(800);
  r.paused_reason_shown = await page.evaluate(() => document.body.innerText.includes("is not installed on this gateway"));
}

async function waveSaves(page, vp, stub) {
  const r = report.viewports[vp.name].wave;
  // Every 24 hours → daily at 08:00: only `trigger`, schedule@2, no start_at / anchor.
  await openEdit(page, INTERVAL_ID, { scrollToModel: false });
  const kind = dialog(page).locator('select[name="schedule_kind"]');
  await kind.scrollIntoViewIfNeeded();
  await kind.selectOption("daily");
  const at = dialog(page).locator('input[name="calendar_at"]');
  await at.waitFor({ timeout: 5000 });
  await at.fill("08:00");
  await page.waitForTimeout(800);
  await shot(page, vp, "w-edit-schedule-daily");
  const sched = await save(page, stub, "schedule", INTERVAL_ID);
  r.schedule_save = sched;
  const cfg = sched?.trigger?.config ?? {};
  check(vp.name, "schedule save: only the trigger is sent", sched && JSON.stringify(Object.keys(sched)) === '["trigger"]', sched && Object.keys(sched));
  check(vp.name, "schedule save: schedule@2, daily at 08:00", sched?.trigger?.source_id === "schedule" && sched?.trigger?.source_version === 2 && cfg.kind === "daily" && cfg.at === "08:00", sched?.trigger);
  check(vp.name, "schedule save: no start_at, no anchor", !("start_at" in cfg) && !("anchor" in cfg), cfg);
  // A title-only save: only `title`.
  await openEdit(page, INTERVAL_ID, { scrollToModel: false });
  await dialog(page).locator('[name="title"]').fill("Daily standup notes, renamed");
  const title = await save(page, stub, "interval title", INTERVAL_ID);
  r.title_save = title;
  check(vp.name, "title save: only the title is sent", title && JSON.stringify(Object.keys(title)) === '["title"]' && title.title === "Daily standup notes, renamed", title);
  // The failed automation's Active switch: automation.resume.
  await openFold(page, "failed");
  const commands = () => stub.requests.filter((q) => q.method === "POST" && q.path === `/api/gateway/automations/${FAILED_ID}/commands`);
  const n = commands().length;
  const sw = row(page, FAILED_ID).locator('[data-action="active"]');
  check(vp.name, "failed: its Active switch is off and enabled", (await sw.getAttribute("aria-checked")) === "false" && (await sw.getAttribute("aria-disabled")) !== "true" && (await sw.isEnabled()));
  await sw.click();
  for (let i = 0; i < 50 && commands().length === n; i++) await page.waitForTimeout(100);
  r.resume = commands().slice(n).map((q) => q.body?.type);
  check(vp.name, "failed: turning Active on sends automation.resume", JSON.stringify(r.resume) === '["automation.resume"]', r.resume);
  await page.waitForTimeout(1500);
  check(vp.name, "failed: back in the main list, active", (await page.locator('[data-action="fold-failed"]').count()) === 0 && (await row(page, FAILED_ID).locator('[data-action="active"]').getAttribute("aria-checked")) === "true");
  await row(page, FAILED_ID).scrollIntoViewIfNeeded();
  await shot(page, vp, "w-failed-resumed");
}

/**
 * A stopped automation is restarted from the button in its notice (operator 2026-11-28): the
 * header's Restart, then the list row's Restart, each sending automation.resume and bringing it
 * back active with a next run; Details shows the raw error under "Technical details". Leaves
 * FAILED_ID stopped for the walks after it.
 */
async function restartWalk(page, vp, stub) {
  const r = (report.viewports[vp.name].restart = {});
  const commands = () => stub.requests.filter((q) => q.method === "POST" && q.path === `/api/gateway/automations/${FAILED_ID}/commands`);
  const stopped = async () => {
    stub.stopAgain(FAILED_ID);
    await page.locator('[data-action="refresh"]').first().click();
    await page.locator('[data-action="fold-failed"]').first().waitFor({ timeout: 10000 });
    await openFold(page, "failed");
  };
  const sent = async (n) => {
    for (let i = 0; i < 50 && commands().length === n; i++) await page.waitForTimeout(100);
    return commands().slice(n).map((q) => ({ type: q.body?.type, command_id: Boolean(q.body?.command_id) }));
  };
  const backOn = async () => {
    await page.waitForTimeout(1500);
    const sw = row(page, FAILED_ID).locator('[data-action="active"]');
    return { failed_group: await page.locator('[data-action="fold-failed"]').count(), active: await sw.getAttribute("aria-checked"), next: (await row(page, FAILED_ID).locator('[data-field="next"]').innerText()).trim() };
  };
  // The header notice's Restart.
  await stopped();
  await row(page, FAILED_ID).locator(".auto_row_main").click();
  await openHeader(page);
  const notice = page.locator('.auto_detail header [data-fact="failed"]');
  const restart = notice.locator('[data-action="notice-restart"]');
  await restart.waitFor({ timeout: 10000 });
  r.notice = { text: await notice.innerText(), button: (await restart.innerText()).trim(), primary: await restart.evaluate((b) => b.classList.contains("af-auto__btn--primary")) };
  check(vp.name, "restart: the header notice carries a filled Restart button", r.notice.button === "Restart" && r.notice.primary && (await restart.isEnabled()), r.notice);
  check(vp.name, "restart: the raw error is not in the notice", !r.notice.text.includes(FAILED_DETAIL), r.notice.text);
  await page.locator(".auto_detail .af-auto").evaluate((el) => el.scrollIntoView({ block: "start" }));
  await shot(page, vp, "r-header-stopped");
  let n = commands().length;
  await restart.click();
  r.header_sent = await sent(n);
  check(vp.name, "restart (header): automation.resume with a command id", JSON.stringify(r.header_sent) === '[{"type":"automation.resume","command_id":true}]', r.header_sent);
  const done = page.locator('.auto_detail header [data-fact="notice_done"]');
  await done.waitFor({ timeout: 5000 });
  r.done = (await done.innerText()).trim();
  check(vp.name, "restart (header): 'Back on. Next run: …' where the notice was", r.done.startsWith("Back on. Next run: ") && !r.done.includes("none") && (await notice.count()) === 0, r.done);
  r.header_after = await backOn();
  check(vp.name, "restart (header): active, out of the Failed group, a next run", r.header_after.failed_group === 0 && r.header_after.active === "true" && r.header_after.next.startsWith("next: ") && !r.header_after.next.includes("none"), r.header_after);
  await shot(page, vp, "r-header-restarted");
  // The list row's Restart (in place of the dimmed Run now).
  await stopped();
  const rowBtn = row(page, FAILED_ID).locator('[data-action="restart"]');
  r.row = { restart: await rowBtn.count(), run_now: await row(page, FAILED_ID).locator('[data-action="run_now"]').count(), text: (await rowBtn.innerText()).trim() };
  check(vp.name, "restart: the row shows Restart in place of Run now", r.row.restart === 1 && r.row.run_now === 0 && r.row.text === "Restart" && (await rowBtn.isEnabled()), r.row);
  await row(page, FAILED_ID).scrollIntoViewIfNeeded();
  await shot(page, vp, "r-row-stopped");
  n = commands().length;
  await rowBtn.click();
  r.row_sent = await sent(n);
  check(vp.name, "restart (row): automation.resume", r.row_sent.length === 1 && r.row_sent[0].type === "automation.resume", r.row_sent);
  r.row_after = await backOn();
  check(vp.name, "restart (row): active, out of the Failed group, a next run, no Restart left", r.row_after.failed_group === 0 && r.row_after.active === "true" && r.row_after.next.startsWith("next: ") && (await rowBtn.count()) === 0, r.row_after);
  // Details: the raw error under Technical details.
  await stopped();
  await row(page, FAILED_ID).locator(".auto_row_main").click();
  await openHeader(page);
  await page.locator('.auto_detail header [data-action="details"]').click();
  const tech = page.locator('[data-fact="failed_detail"]');
  await tech.waitFor({ timeout: 5000 });
  r.technical = await tech.innerText();
  check(vp.name, "restart: Details shows the raw error under Technical details", r.technical.includes("Technical details") && r.technical.includes(FAILED_DETAIL), r.technical);
  await closeDialogs(page);
}

/** Every text on the page that is a 32-hex storage id (an artifact id must never be shown). */
async function rawIds(page) {
  return page.evaluate(() => {
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (!el || !el.getClientRects().length) continue;
      const m = /\b[0-9a-f]{32}\b/i.exec(n.textContent || "");
      if (m) out.push(`${el.tagName.toLowerCase()}.${String(el.className)}: ${m[0]}`);
    }
    return out;
  });
}

/** The v4 addendum (spec F/G/H): one message, one header. */
async function xWalk(page, vp, stub) {
  const r = (report.viewports[vp.name].x = {});
  const run7 = stubRunId(CONTEXT_ID, CONTEXT_RUNS);
  await row(page, CONTEXT_ID).locator(".auto_row_main").click();
  await occ(page, run7).waitFor({ timeout: 10000 });
  await openHeader(page);
  const head = page.locator(".auto_detail header.af-auto__head");
  await head.waitFor({ timeout: 10000 });
  await viewChecks(page, vp, "x context automation");
  // 1. One header card: row 1 title + state, row 2 the buttons, row 3 the parameters as chips.
  r.header = await page.evaluate(() => {
    const d = document.querySelector(".auto_detail");
    const card = d.querySelector(".af-auto-headcard");
    const h = card.querySelector("header.af-auto__head");
    const rows = [...h.children].map((c) => c.className);
    const bar = [...h.querySelectorAll(".af-auto__controls [data-action]")].map((b) => b.getAttribute("data-action"));
    const chips = [...h.querySelectorAll(".af-auto__chip")].map((c) => ({ fact: c.getAttribute("data-fact"), text: c.innerText.trim(), button: Boolean(c.querySelector("button")), action: c.querySelector("button")?.getAttribute("data-action") ?? null, title: (c.querySelector("[title]")?.getAttribute("title") || "").split("\n")[0], icon: Boolean(c.querySelector("svg")), height: Math.round(c.firstElementChild.getBoundingClientRect().height) }));
    const cs = getComputedStyle(card);
    return {
      headers: d.querySelectorAll("header.af-auto__head").length,
      details_in_header: h.querySelectorAll("details").length,
      rows,
      card_edge: cs.borderTopStyle !== "none" && parseFloat(cs.borderTopWidth) > 0,
      card_gap: parseFloat(cs.marginBottom),
      bar,
      chips,
      task_line: h.querySelectorAll(".af-auto__task").length,
      run_now_bg: getComputedStyle(h.querySelector('[data-action="run_now"]')).backgroundColor,
      edit_bg: getComputedStyle(h.querySelector('[data-action="edit"]')).backgroundColor,
    };
  });
  const H = r.header;
  check(vp.name, "x header: ONE header card (its own edge, a gap below), no <details> in it", H.headers === 1 && H.details_in_header === 0 && H.card_edge && H.card_gap >= 8, H);
  check(vp.name, "x header: row 1 title + state, row 2 the buttons, row 3 the chips", /af-auto__titlebar/.test(H.rows[0] || "") && /af-auto__actionrow/.test(H.rows[1] || "") && /af-auto__chips/.test(H.rows[2] || ""), H.rows);
  check(vp.name, "x header: Active · Run now · Edit · Details · Archive (no ⋯ menu)", JSON.stringify(H.bar) === JSON.stringify(["active", "run_now", "edit", "details", "archive"]), H.bar);
  check(vp.name, "x header: Run now is the most visible button (filled, not like Edit)", H.run_now_bg !== H.edit_bg, { run_now: H.run_now_bg, edit: H.edit_bg });
  const facts = H.chips.map((c) => c.fact);
  check(vp.name, "x header: the parameters (task, schedule, next, memory, model, tools, results, Workspaces), each with an icon and its whole fact as tooltip; no runs count, no attention", ["task", "trigger", "next", "context", "model", "tools", "results", "workspaces"].every((f) => facts.includes(f)) && !facts.includes("count") && !facts.includes("attention") && H.chips.every((c) => c.icon && c.title), H.chips);
  const editable = Object.fromEntries(H.chips.map((c) => [c.fact, c.action]));
  check(vp.name, "x header: each editable chip opens the Edit form at its section; Next run is plain", editable.task === "edit-what" && editable.trigger === "edit-schedule" && editable.context === "edit-memory" && editable.model === "edit-model" && editable.tools === "edit-tools" && editable.results === "edit-results" && editable.next === null, editable);
  check(vp.name, "x header: the chips share one height", new Set(H.chips.map((c) => c.height)).size === 1, H.chips.map((c) => c.height));
  check(vp.name, "x header: no task paragraph (the task is its chip)", H.task_line === 0, H.task_line);
  if (vp.name === "400") {
    const one = await page.evaluate(() => {
      const ul = document.querySelector(".auto_detail .af-auto-headcard .af-auto__chips");
      const tops = new Set([...ul.children].map((li) => Math.round(li.getBoundingClientRect().top)));
      return { rows: tops.size, scrolls: ul.scrollWidth > ul.clientWidth, overflow: getComputedStyle(ul).overflowX };
    });
    check(vp.name, "x header: at 400 px the chips are ONE row that scrolls sideways", one.rows === 1 && one.scrolls && one.overflow === "auto", one);
  }
  await page.locator(".auto_detail .af-auto").evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(300);
  await shot(page, vp, "x-header");
  // A chip opens the Edit dialog at its section (Memory), whose head shows under the dialog's top.
  await head.locator('[data-action="edit-memory"]').click();
  await dialog(page).waitFor({ timeout: 10000 });
  await page.waitForTimeout(600);
  r.chip_edit = await page.evaluate(() => {
    const top = document.querySelector(".af-edit-dialog .af-modal__header").getBoundingClientRect().bottom;
    const sec = document.querySelector('.af-edit-dialog [data-section="memory"]');
    // What scrolls the form: the dialog's body (a desktop), the whole sheet (a phone).
    const box = [document.querySelector(".af-edit-dialog .af-modal__body"), document.querySelector(".af-modal.af-edit-dialog")].find((el) => el && el.scrollHeight > el.clientHeight + 1);
    return { open: document.querySelector(".af-edit-dialog form")?.getAttribute("data-open-section"), offset: Math.round(sec.getBoundingClientRect().top - top), end: box ? box.scrollTop >= box.scrollHeight - box.clientHeight - 2 : true, focus: document.activeElement?.closest("[data-section]")?.getAttribute("data-section") ?? null };
  });
  check(vp.name, "x chip: the Edit dialog opens at Memory (at its top, or the form at its end with it in view), its first field focused", r.chip_edit.open === "memory" && r.chip_edit.offset >= -4 && (r.chip_edit.offset < 48 || r.chip_edit.end) && r.chip_edit.focus === "memory", r.chip_edit);
  await shot(page, vp, "x-chip-edit");
  await closeEdit(page);
  // Details: the kit's modal with the inspection facts.
  await openHeader(page);
  await head.locator('[data-action="details"]').click();
  const det = page.locator(".af-modal.af-auto__details-dialog");
  await det.waitFor({ timeout: 5000 });
  r.details = await det.evaluate((d) => [...d.querySelectorAll("dt")].map((x) => x.innerText));
  check(vp.name, "x details: a dialog with the flow, the exact trigger, tools, results, retries, revision", ["Flow", "Exact configuration", "Tools", "Notify", "Retries", "Revision"].every((k) => r.details.includes(k)), r.details);
  await shot(page, vp, "x-details");
  await page.keyboard.press("Escape");
  await det.waitFor({ state: "detached", timeout: 5000 });
  // Workspaces: the chip opens the chooser in the kit's modal.
  await head.locator('[data-action="open-workspaces"]').click();
  const wsd = page.locator(".af-modal.auto_workspaces_dialog");
  await wsd.waitFor({ timeout: 5000 });
  await page.waitForTimeout(500);
  r.workspaces = (await wsd.innerText()).slice(0, 200);
  check(vp.name, "x workspaces: the chip opens the chooser in the kit's modal", (await wsd.locator(".af-ws, [class*='workspace']").count()) > 0, r.workspaces);
  await shot(page, vp, "x-workspaces");
  await page.keyboard.press("Escape");
  await wsd.waitFor({ state: "detached", timeout: 5000 });

  // 2. A completed run: its task and its answer ARE the chat's messages.
  const r7 = occ(page, run7);
  await r7.scrollIntoViewIfNeeded();
  await answerOf(page, run7).locator(".pc-chat-attachment-chip", { hasText: FILE_PDF.name }).waitFor({ timeout: 10000 });
  await page.waitForTimeout(800);
  r.done = await page.evaluate((sel) => {
    const trig = document.querySelector(sel);
    const ans = trig?.nextElementSibling;
    const chips = (el) => [...(el?.querySelectorAll(".pc-chat-attachment-chip") || [])].map((c) => ({ text: c.innerText.trim(), icon: Boolean(c.querySelector("svg")) }));
    return {
      trig_role: trig?.querySelector(".pc-chat-role")?.innerText ?? null,
      ans_role: ans?.querySelector(".pc-chat-role")?.innerText ?? null,
      trig_stamp: trig?.querySelector(".pc-chat-header time.pc-chat-time")?.innerText ?? null,
      ans_stamp: ans?.querySelector(".pc-chat-header time.pc-chat-time")?.innerText ?? null,
      speaker: Boolean(ans?.querySelector(".pc-chat-header [data-speak-state]")),
      trig_speaker: Boolean(trig?.querySelector("[data-speak-state]")),
      copy: [trig, ans].filter((el) => el?.querySelector('.pc-chat-header [aria-label="Copy message"]')).length,
      ans_chips: chips(ans),
      trig_chips: chips(trig),
      runline: trig?.querySelector('.pc-chat-footer [data-foot="task"]')?.innerText ?? null,
      body: trig?.querySelector(".pc-chat-body")?.innerText ?? "",
    };
  }, TASK_SEL(run7));
  const D = r.done;
  check(vp.name, "x run: a user message (Task) then an assistant message, each the shared card", D.trig_role === "Task" && D.ans_role === "Assistant", D);
  check(vp.name, "x run: the stamp is INSIDE both cards (the card's own)", Boolean(D.trig_stamp) && Boolean(D.ans_stamp), D);
  check(vp.name, "x run: a speaker on the answer (the host's voice), none on the task", D.speaker && !D.trig_speaker, D);
  check(vp.name, "x run: copy on both cards", D.copy === 2, D.copy);
  check(vp.name, "x run: the PDF is the answer's chip, named, with its icon; the attachment is the task's", D.ans_chips.length === 1 && D.ans_chips[0].text === FILE_PDF.name && D.ans_chips[0].icon && D.trig_chips.length === 1 && D.trig_chips[0].text === FILE_ATTACHMENT.name, D);
  check(vp.name, "x run: the task's footer is the run line and Context, no time in it; the task is the run's task, no frame line", /^Run #7 · on schedule/.test(D.runline || "") && /Context/.test(D.runline || "") && !/\d\d:\d\d/.test(D.runline || "") && !D.body.startsWith("[Trigger"), D);
  r.raw_ids = await rawIds(page);
  check(vp.name, "x run: no element on the page shows a 32-hex artifact id", r.raw_ids.length === 0, r.raw_ids);
  check(vp.name, "x run: the offloads are not shown as files", FILE_OFFLOADS.every((o) => !D.ans_chips.some((c) => c.text.includes(o.artifact_id))), D.ans_chips);
  await r7.scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  await shot(page, vp, "x-run-done");

  // 3. A run in progress: the card's working state, the live line in its footer; ONE Stop.
  await row(page, RUNNING_ID).locator(".auto_row_main").click();
  await occ(page, NEWEST_RUN_ID).waitFor({ timeout: 10000 });
  await page.waitForTimeout(1200);
  r.live = await answerOf(page, NEWEST_RUN_ID).evaluate((ans) => ({
    live_card: ans.classList.contains("pc-chat-item--live"),
    dots: Boolean(ans.querySelector(".pc-working-dots")),
    in_footer: Boolean(ans.querySelector(".pc-chat-footer .af-auto-live")),
    lines: document.querySelectorAll(".auto_detail .af-auto-live").length,
  }));
  await openHeader(page);
  r.live_bar = await page.locator(".auto_detail header.af-auto__head .af-auto__controls [data-action]").evaluateAll((els) => els.map((e) => e.getAttribute("data-action")));
  check(vp.name, "x live: the card's working state, the live line in its footer, once", r.live.live_card && r.live.dots && r.live.in_footer && r.live.lines === 1, r.live);
  check(vp.name, "x live: ONE Stop button in the header (no Run now)", r.live_bar.filter((a) => a === "stop_current").length === 1 && !r.live_bar.includes("run_now"), r.live_bar);
  await page.locator(".auto_detail_chat").evaluate((el) => el.scrollIntoView({ block: "start" }));
  await answerOf(page, NEWEST_RUN_ID).scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  await shot(page, vp, "x-run-live");
  await page.locator(".auto_detail .af-auto").evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(200);
  await shot(page, vp, "x-header-live");

  // 4. The failed and the paused automation: the reason once.
  await openFold(page, "failed");
  await row(page, FAILED_ID).locator(".auto_row_main").click();
  await page.locator(".auto_detail header .af-auto__failed").waitFor({ timeout: 10000 });
  await page.waitForTimeout(400);
  r.failed = await page.evaluate(() => ({ notes: document.querySelectorAll(".auto_detail .af-auto__failed, .auto_detail .af-auto__note").length, reasons_visible: [...document.querySelectorAll(".auto_detail .af-auto__reasons")].filter((x) => !x.classList.contains("af-auto__sr-only")).length, nothing: document.querySelector(".auto_detail").innerText.includes("Nothing is running") }));
  check(vp.name, "x failed: the reason once, no other 'why' line", r.failed.notes === 1 && r.failed.reasons_visible === 0 && !r.failed.nothing, r.failed);
  await page.locator(".auto_detail .af-auto").evaluate((el) => el.scrollIntoView({ block: "start" }));
  await shot(page, vp, "x-failed");
  await openFold(page, "paused");
  await row(page, FLOW_MISSING_ID).locator(".auto_row_main").click();
  await page.locator('.auto_detail header [data-fact="paused_reason"]').waitFor({ timeout: 10000 });
  await page.waitForTimeout(400);
  r.paused = await page.evaluate(() => ({ notes: document.querySelectorAll(".auto_detail .af-auto__failed, .auto_detail .af-auto__note").length, text: document.querySelector('.auto_detail [data-fact="paused_reason"]').innerText }));
  check(vp.name, "x paused: the reason once", r.paused.notes === 1, r.paused);
  await page.locator(".auto_detail .af-auto").evaluate((el) => el.scrollIntoView({ block: "start" }));
  await shot(page, vp, "x-paused");

  // 5. The Context view (panel-chat's): earlier runs as chat cards, labelled by their run.
  await row(page, CONTEXT_ID).locator(".auto_row_main").click();
  await occ(page, run7).waitFor({ timeout: 10000 });
  await occ(page, run7).scrollIntoViewIfNeeded();
  await occ(page, run7).locator('[data-action="open-context"]').click();
  const ctxd = page.locator(".af-modal.pc-run-ctx__dialog");
  await ctxd.locator('[data-fact="summary"]').waitFor({ timeout: 10000 });
  await page.waitForTimeout(400);
  r.context = await ctxd.evaluate((d) => ({ cards: d.querySelectorAll(".pc-run-ctx__messages > li .pc-chat-item").length, labels: [...d.querySelectorAll(".pc-run-ctx__messages .pc-chat-role")].slice(0, 2).map((x) => x.innerText) }));
  check(vp.name, "x context: the 12 earlier messages are chat cards, labelled by their run", r.context.cards === 12 && r.context.labels[0] === "The task · Run #1" && r.context.labels[1] === "The answer · Run #1", r.context);
  await shot(page, vp, "x-context");
  await ctxd.locator('[data-part="raw"] > summary').scrollIntoViewIfNeeded();
  await ctxd.locator('[data-part="raw"] > summary').click();
  await page.waitForTimeout(300);
  check(vp.name, "x context: the raw inputs are the chat's JsonViewer", (await ctxd.locator('[data-part="raw"] .pc-json, [data-part="raw"] [class*="json"]').count()) > 0);
  await shot(page, vp, "x-context-raw");
  await page.keyboard.press("Escape");
  await ctxd.waitFor({ state: "detached", timeout: 5000 });
}

/** The Context of a run (kit `onOpenContext` + Observer's dialog) and a run said once (notify). */
async function contextWalk(page, vp, stub) {
  const r = (report.viewports[vp.name].context = {});
  const run7 = stubRunId(CONTEXT_ID, CONTEXT_RUNS);
  const run6 = stubRunId(CONTEXT_ID, CONTEXT_RUNS - 1);
  await row(page, CONTEXT_ID).locator(".auto_row_main").click();
  await occ(page, run7).waitFor({ timeout: 10000 });
  await page.waitForTimeout(800);
  const r7 = occ(page, run7);
  r.run7 = await page.evaluate((sel) => {
    const task = document.querySelector(sel);
    const ans = task?.nextElementSibling;
    const btn = task?.querySelector('[data-action="open-context"]');
    return {
      text: `${task?.innerText ?? ""}\n${ans?.innerText ?? ""}`,
      buttons: document.querySelectorAll(`${sel} [data-action="open-context"]`).length,
      in_task_footer: Boolean(btn?.closest('.pc-chat-footer [data-foot="task"]')),
      notify: ans?.querySelectorAll('[data-notify="true"]').length ?? -1,
    };
  }, TASK_SEL(run7));
  r.received = await page.locator(".auto_detail .af-auto-received").count();
  check(vp.name, "context: one Context action on the run, in its task's footer", r.run7.buttons === 1 && r.run7.in_task_footer, r.run7);
  check(vp.name, "context: no 'What the agent received' anywhere on the pane", r.received === 0, r.received);
  const said = (r.run7.text.match(/Run 7: three stories/g) || []).length;
  check(vp.name, "notify = answer: the answer once, no 'message that was sent'", said === 1 && r.run7.notify === 0, { said, ...r.run7, text: undefined });
  await occ(page, run6).scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  r.run6 = await answerOf(page, run6).evaluate((ans) => {
    const n = ans.querySelector('.pc-chat-footer [data-notify="true"]');
    const a = ans.querySelector(".pc-chat-body");
    return { notify: n ? n.textContent : null, after: Boolean(n && a && n.getBoundingClientRect().top >= a.getBoundingClientRect().bottom - 1) };
  });
  check(vp.name, "notify differs: the message that was sent, in the answer's footer after its words, labelled", r.run6.after && r.run6.notify && r.run6.notify.includes("The message that was sent") && r.run6.notify.includes(CONTEXT_NOTIFY_OTHER.body), r.run6);
  await shot(page, vp, "w-context-notify");
  await r7.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await shot(page, vp, "w-context-run");
  // The dialog: read off the render path from the occurrence's own run.
  const reads = () => stub.requests.filter((q) => q.method === "GET" && (q.path === `/api/gateway/runs/${run7}/input_data` || q.path === `/api/gateway/runs/${run7}`)).map((q) => q.path);
  await r7.locator('[data-action="open-context"]').click();
  const dlg = page.locator(".af-modal.pc-run-ctx__dialog");
  await dlg.locator('[data-fact="summary"]').waitFor({ timeout: 10000 });
  await page.waitForTimeout(400);
  r.reads = reads();
  check(vp.name, "context: the dialog read the run's inputs and its record (the occurrence's own run id)", r.reads.includes(`/api/gateway/runs/${run7}/input_data`) && r.reads.includes(`/api/gateway/runs/${run7}`), r.reads);
  r.title = await dlg.locator(".af-modal__title").innerText();
  r.summary = await dlg.locator('[data-fact="summary"]').innerText();
  const want = `Builds on earlier runs: ${CONTEXT_RECEIPT.replayed_messages} earlier messages carried in, ${CONTEXT_RECEIPT.replayed_tokens.toLocaleString("en-US")} of ${CONTEXT_RECEIPT.max_tokens.toLocaleString("en-US")} tokens.`;
  check(vp.name, "context: the summary line reads the receipt", r.summary === want && r.title === `What run #${CONTEXT_RUNS} was given`, { summary: r.summary, want, title: r.title });
  r.parts = await dlg.evaluate((d) => ({
    order: [...d.querySelectorAll("[data-part]")].map((e) => e.getAttribute("data-part")),
    earlier: d.querySelectorAll(".pc-run-ctx__messages > li").length,
    first: d.querySelector(".pc-run-ctx__messages > li .pc-chat-item")?.innerText ?? null,
    open: [...d.querySelectorAll("details.pc-run-ctx__fold")].filter((x) => x.open).length,
    raw_json_visible: [...d.querySelectorAll("pre")].some((p) => p.checkVisibility()),
    width: d.getBoundingClientRect().width,
    vw: document.documentElement.clientWidth,
  }));
  check(vp.name, "context: instructions, the 12 earlier messages (chat cards), the trigger, details, raw — in that order, the folds closed", JSON.stringify(r.parts.order) === JSON.stringify(["instructions", "earlier", "trigger", "details", "raw"]) && r.parts.earlier === 12 && r.parts.open === 0 && !r.parts.raw_json_visible, r.parts);
  check(vp.name, "context: the oldest first, who said it and its run, then its words", /^The task · Run #1\b[\s\S]*\[Trigger schedule@1 · occurrence 1 /.test(r.parts.first || ""), r.parts.first);
  if (vp.touch) check(vp.name, "context: a phone gets the full-screen sheet", Math.abs(r.parts.width - r.parts.vw) <= 1, r.parts);
  await shot(page, vp, "w-context-open");
  const second = dlg.locator(".pc-run-ctx__messages > li").nth(1);
  await second.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  r.unfolded = await second.locator(".pc-chat-body").innerText();
  check(vp.name, "context: an earlier answer is whole, through the chat's markdown", r.unfolded.includes("Run 1: three stories") && (await second.locator(".pc-chat-body h1, .pc-chat-body h2, .pc-chat-body h3").count()) > 0, r.unfolded);
  await shot(page, vp, "w-context-earlier");
  await page.keyboard.press("Escape");
  await dlg.waitFor({ state: "detached", timeout: 5000 });
  // A run that starts fresh.
  const fresh = stubRunId(RUNNING_ID, RUNNING_PAST_RUNS);
  await row(page, RUNNING_ID).locator(".auto_row_main").click();
  await occ(page, fresh).waitFor({ timeout: 10000 });
  await occ(page, fresh).scrollIntoViewIfNeeded();
  await occ(page, fresh).locator('[data-action="open-context"]').click();
  await dlg.locator('[data-fact="summary"]').waitFor({ timeout: 10000 });
  await page.waitForTimeout(300);
  r.fresh = { summary: await dlg.locator('[data-fact="summary"]').innerText(), earlier: await dlg.locator('[data-part="earlier"]').count() };
  check(vp.name, "context: a run that starts fresh says so, no earlier runs", r.fresh.summary === "This run starts fresh: no earlier runs were carried in." && r.fresh.earlier === 0, r.fresh);
  await shot(page, vp, "w-context-fresh");
  await page.keyboard.press("Escape");
  await dlg.waitFor({ state: "detached", timeout: 5000 });
}

const browser = await pw.chromium.launch({ headless: true });
let failed = false;
try {
  // Warm-up: the dev server discovers and pre-bundles dependencies on first use and then RELOADS
  // open pages; one throwaway pass over the same screens settles that before anything is measured.
  {
    const stub = await startAutomationsStub({ port: 0, modelPins: true, failedLive: true });
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await routeAll(ctx, stub);
    const page = await ctx.newPage();
    try {
      await page.goto(ORIGIN, { waitUntil: "domcontentloaded" });
      await page.waitForSelector(".app-shell", { timeout: 30000 });
      await closeDialogs(page);
      await nav(page, "Automations");
      await row(page, RUNNING_ID).locator(".auto_row_main").click();
      await occ(page, NEWEST_RUN_ID).waitFor({ timeout: 20000 });
      await openEdit(page, INTERVAL_ID, { scrollToModel: false });
      await page.waitForTimeout(3000);
    } catch (e) {
      process.stdout.write(`warm-up: ${String(e?.message || e).split("\n")[0]}\n`);
    }
    await ctx.close();
    await stub.close();
  }
  for (const vp of VIEWPORTS) {
    report.viewports[vp.name] = {};
    const stub = await startAutomationsStub({ port: 0, modelPins: true, failedLive: true });
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, hasTouch: vp.touch, isMobile: vp.touch, reducedMotion: "reduce" });
    await routeAll(ctx, stub);
    const page = await ctx.newPage();
    page.on("pageerror", (e) => report.errors.push(`${vp.name} pageerror: ${e.message}`));
    // A page reload in the middle of the walk (the dev server's dependency reload) voids what follows.
    let loads = 0;
    page.on("load", () => {
      loads += 1;
    });
    page.on("response", (r) => {
      if (r.status() === 404) report.not_found.push({ viewport: vp.name, method: r.request().method(), url: r.url(), allowed: allowed404(r.url())?.why ?? null });
    });
    page.on("console", (m) => {
      if (m.type() === "error") report.errors.push(`${vp.name} console: ${m.text()}`);
    });
    try {
      await page.goto(ORIGIN, { waitUntil: "domcontentloaded" });
      await page.waitForSelector(".app-shell", { timeout: 20000 });
      await closeDialogs(page);
      await nav(page, "Automations");
      await row(page, MODEL_PINNED_ID).waitFor({ timeout: 10000 });
      if (ONLY === "restart") {
        await restartWalk(page, vp, stub);
      } else if (ONLY === "x") {
        await openFold(page, "failed");
        await xWalk(page, vp, stub);
      } else {
      await waveWalk(page, vp, stub);
      await restartWalk(page, vp, stub);
      await contextWalk(page, vp, stub);
      await xWalk(page, vp, stub);
      // One load for the start and one for the walk's own reload; any other is the dev server's.
      check(vp.name, "no unexpected page reload during the walk", loads === 2, { loads });

      // (a) pinned to a model the provider no longer lists.
      await openEdit(page, MODEL_PINNED_ID);
      const a_text = await modelField(page).innerText();
      const a_warning = modelField(page).locator("[data-saved-unavailable]");
      report.viewports[vp.name].a_model_text = a_text;
      report.viewports[vp.name].a_warning = (await a_warning.count()) ? await a_warning.first().innerText() : null;
      check(vp.name, "a: the Model section names the saved model", a_text.includes(MISSING_MODEL.model), a_text);
      check(vp.name, "a: the warning is shown", (await a_warning.count()) === 1 && (await a_warning.first().isVisible()), report.viewports[vp.name].a_warning);
      check(vp.name, "a: the saved model reads \"(not listed)\"", a_text.includes(`${MISSING_MODEL.model} (not listed)`), a_text);
      // Styled as a warning, not as a hint: its colour, against the plain hint text of the page.
      const colours = await a_warning.first().evaluate((el) => {
        const hint = document.querySelector(".af-pmp__hint:not([data-saved-unavailable])") || document.querySelector(".help_text.muted");
        return { warn_class: Boolean(el.closest(".af-auto__warn") || el.querySelector(".af-auto__warn") || el.classList.contains("af-auto__warn")), colour: getComputedStyle(el).color, hint: hint ? getComputedStyle(hint).color : null };
      });
      report.viewports[vp.name].a_warning_colour = colours;
      check(vp.name, "a: the warning is styled as a warning (af-auto__warn, not the hint colour)", colours.warn_class && colours.colour !== colours.hint, colours);
      await shot(page, vp, "a-edit-model");

      await modelField(page).locator('[aria-haspopup="listbox"][aria-label="Model"]').click();
      const list = page.locator('[role=listbox][aria-label="Model"]');
      await list.waitFor({ timeout: 5000 });
      // The kit places the popover in an effect after it first paints at 0,0: let it settle.
      await page.waitForTimeout(500);
      const options = await list.locator("[role=option]").allInnerTexts();
      report.viewports[vp.name].model_options = options;
      check(vp.name, "a: the list offers the provider's models", STUB_MODELS[MISSING_MODEL.provider].every((m) => options.some((o) => o.includes(m))), options);
      // The open list must be on screen and on top (not under the panel, not below the window).
      const seen = await list.evaluate((el) => {
        const pop = el.closest(".af-select-popover") || el;
        const r = pop.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + Math.min(r.height / 2, 20);
        const top = document.elementFromPoint(x, y);
        const cs = getComputedStyle(pop);
        const trigger = document.querySelector('.af-auto__revise [data-field="model"] [aria-haspopup="listbox"][aria-label="Model"]');
        const tr = trigger ? trigger.getBoundingClientRect() : null;
        return { popovers: document.querySelectorAll(".af-select-popover").length, style: pop.getAttribute("style"), parent: pop.parentElement ? pop.parentElement.tagName : null, trigger: tr ? { top: tr.top, left: tr.left, width: tr.width, expanded: trigger.getAttribute("aria-expanded") } : null, rect: { left: r.left, top: r.top, width: r.width, height: r.height }, innerHeight: window.innerHeight, on_top: Boolean(top && pop.contains(top)), top_element: top ? `${top.tagName.toLowerCase()}.${String(top.className)}` : null, z: cs.zIndex, opacity: cs.opacity, visibility: cs.visibility };
      });
      report.viewports[vp.name].model_list_box = seen;
      check(vp.name, "a: the open list is inside the window, beside its field and on top", seen.rect.width >= 200 && seen.rect.top >= 0 && seen.rect.top + seen.rect.height <= seen.innerHeight + 0.5 && seen.on_top, seen);
      await shot(page, vp, "a-model-list");

      // The model that advertises reasoning levels: "Reasoning effort" under "Reasoning & speed".
      await chooseModel(page, REASONING_MODEL);
      const opts = modelField(page).locator("details.af-pmp__options");
      await opts.waitFor({ timeout: 5000 });
      if (!(await opts.evaluate((d) => d.open))) await opts.locator(":scope > summary").click();
      const effort = modelField(page).locator('[aria-haspopup="listbox"][aria-label="Reasoning effort"]');
      await effort.waitFor({ timeout: 5000 });
      await effort.click();
      const levels = await page.locator('[role=listbox][aria-label="Reasoning effort"] [role=option]').allInnerTexts();
      report.viewports[vp.name].reasoning_options = levels;
      check(vp.name, "a: the reasoning levels the model advertises are offered", REASONING_LEVELS.every((l) => levels.some((o) => o.trim() === l)), levels);
      check(vp.name, "a: no warning once another model is chosen", (await a_warning.count()) === 0);
      await shot(page, vp, "a-reasoning");
      await page.keyboard.press("Escape");
      await closeEdit(page);

      // (b) nothing pinned.
      await openEdit(page, MODEL_UNPINNED_ID);
      const b_text = await modelField(page).innerText();
      report.viewports[vp.name].b_model_text = b_text;
      check(vp.name, "b: no warning", (await modelField(page).locator("[data-saved-unavailable]").count()) === 0, b_text);
      check(vp.name, "b: says the default is used", b_text.includes("Workflow / Gateway default"), b_text);
      await shot(page, vp, "b-edit-model");
      await closeEdit(page);

      // (c) pinned to a provider that answers an empty model list (no error): no warning.
      await openEdit(page, MODEL_EMPTY_LIST_ID);
      const c_text = await modelField(page).innerText();
      report.viewports[vp.name].c_model_text = c_text;
      check(vp.name, "c: no warning when the provider lists no models", (await modelField(page).locator("[data-saved-unavailable]").count()) === 0, c_text);
      check(vp.name, "c: the saved model reads \"(saved)\"", c_text.includes(`${EMPTY_LIST_MODEL.model} (saved)`), c_text);
      await shot(page, vp, "c-edit-empty");
      await closeEdit(page);

      // (a) Details, Model row (read-only; the Edit form closed).
      await row(page, MODEL_PINNED_ID).locator(".auto_row_main").click();
      await openHeader(page);
      await page.locator('.auto_detail [data-action="details"]').first().click();
      await page.locator(".af-modal.af-auto__details-dialog").waitFor({ timeout: 10000 });
      const dd = page.locator('.af-auto__details-dialog dd[data-def="model"]').first();
      await dd.scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      const dd_text = await dd.innerText();
      report.viewports[vp.name].a_details_model = dd_text;
      check(vp.name, "a: Details names the model", dd_text.includes(MISSING_MODEL.model), dd_text);
      await shot(page, vp, "a-details");
      await page.keyboard.press("Escape");
      await page.locator(".af-modal.af-auto__details-dialog").waitFor({ state: "detached", timeout: 5000 });

      // Saves on (a): what the stub received.
      const saves = {};
      // 0. "Reasoning & speed" opened, nothing chosen, the title changed: no target.
      await openEdit(page, MODEL_PINNED_ID);
      const look = modelField(page).locator("details.af-pmp__options");
      await look.locator(":scope > summary").click();
      await page.waitForTimeout(300);
      check(vp.name, "look: \"Reasoning & speed\" opened", await look.evaluate((d) => d.open));
      await page.locator('.af-auto__revise [name="title"]').fill("Daily research digest, looked");
      let changes = await save(page, stub, "look");
      saves.look = changes;
      check(vp.name, "save after looking: the title is sent", changes?.title === "Daily research digest, looked", changes);
      check(vp.name, "save after looking: no target is sent", changes && !("target" in changes), changes && Object.keys(changes));

      // 1. Title only: no target.
      let before = await targetOf(stub);
      await openEdit(page, MODEL_PINNED_ID);
      await page.locator('.af-auto__revise [name="title"]').fill("Daily research digest, renamed");
      changes = await save(page, stub, "title");
      saves.title = changes;
      check(vp.name, "save title only: the title is sent", changes?.title === "Daily research digest, renamed", changes);
      check(vp.name, "save title only: only the title is sent", changes && JSON.stringify(Object.keys(changes)) === '["title"]', changes && Object.keys(changes));

      // 2. Another model: the new pair at both levels, nothing else.
      before = await targetOf(stub);
      await openEdit(page, MODEL_PINNED_ID);
      await chooseModel(page, NEW_MODEL.model);
      changes = await save(page, stub, "model");
      saves.model = changes;
      let expected = { ...before.input_data, ...NEW_MODEL, _runtime: { ...before.input_data._runtime, ...NEW_MODEL } };
      check(vp.name, "save model: changes carry only the target", changes && JSON.stringify(Object.keys(changes)) === '["target"]', changes && Object.keys(changes));
      check(vp.name, "save model: same flow", changes?.target?.bundle_ref === before.bundle_ref && changes?.target?.flow_id === before.flow_id, changes?.target);
      check(vp.name, "save model: the new provider/model at both levels, nothing else changed", isDeepStrictEqual(changes?.target?.input_data, expected), { sent: changes?.target?.input_data, expected });

      // 3. The default: provider/model removed at both levels, nothing else.
      before = await targetOf(stub);
      await openEdit(page, MODEL_PINNED_ID);
      await modelField(page).locator('[aria-label="Clear selection"]').first().click();
      await page.waitForTimeout(300);
      const cleared_text = await modelField(page).innerText();
      report.viewports[vp.name].default_model_text = cleared_text;
      changes = await save(page, stub, "default");
      saves.default = changes;
      expected = { ...before.input_data, _runtime: { ...before.input_data._runtime } };
      for (const o of [expected, expected._runtime]) {
        delete o.provider;
        delete o.model;
      }
      const sent = changes?.target?.input_data;
      check(vp.name, "save default: changes carry only the target", changes && JSON.stringify(Object.keys(changes)) === '["target"]', changes && Object.keys(changes));
      check(vp.name, "save default: provider/model removed at both levels, nothing else changed", isDeepStrictEqual(withoutEmptyRuntime(sent), withoutEmptyRuntime(expected)), { sent, expected });
      report.viewports[vp.name].saves = saves;
      await waveSaves(page, vp, stub);
      }
    } catch (e) {
      check(vp.name, "walk", false, String(e?.message || e).split("\n")[0]);
      await page.screenshot({ path: path.join(OUT, `error.${vp.name}.png`) }).catch(() => {});
    }
    await ctx.close();
    await stub.close();
  }
} finally {
  await browser.close();
  await vite.close();
  report.guard_requests = guard.requests.length;
  await guard.close();
  report.checks = checks;
  // A request to another local port (a live gateway or app) is a failure; others are listed only.
  const local = report.blocked.filter((r) => /\/\/(127\.0\.0\.1|localhost|\[::1\])[:/]/.test(r));
  const unexpected404 = report.not_found.filter((n) => !n.allowed);
  failed = checks.some((c) => !c.ok) || local.length > 0 || report.guard_requests > 0 || unexpected404.length > 0;
  for (const n of unexpected404) process.stdout.write(`FAIL 404 not on the allow-list: ${n.viewport} ${n.method} ${n.url}\n`);
  process.stdout.write(`404s: ${report.not_found.length} (${report.not_found.length - unexpected404.length} allowed)\n`);
  if (local.length) process.stdout.write(`FAIL requests to other local ports were made (aborted): ${local.join(", ")}\n`);
  if (report.blocked.length > local.length) process.stdout.write(`note: ${report.blocked.length - local.length} request(s) to other hosts aborted (report.json "blocked")\n`);
  if (report.guard_requests) process.stdout.write(`FAIL ${report.guard_requests} request(s) reached the dev server's gateway proxy\n`);
  fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2));
  process.stdout.write(`report: ${path.relative(ROOT, path.join(OUT, "report.json"))}\n`);
}
process.exit(failed ? 1 : 0);
