// Every chat surface of the Observer at 1440 / 1000 / 700 / 390 px, dark and light, hermetic: the
// Observer's dev server in-process, /api answered by the automations stub
// (scripts/automations_stub_server.mjs) plus a few routes of this script (one run for "Ask about this
// run", its chat answer, a refusal on demand); every request to another origin is aborted.
// panel-chat 0.9.17's three chat behaviours, per surface:
//   auto-hidden / auto-shown     an automation's runs ("Inbox triage": run #5 failed, not the newest):
//                                the "1 failed run hidden" line, then Show; each scrolled to the top
//                                (the jump buttons); the choice survives a reload (1440, dark)
//   auto-send-failed             "AI news monitor"'s composer ("Talk about its latest run") refused:
//                                "Not sent", then Retry opens the discussion
//   discussion                   the discussion Retry opened, its pane bounded to the screen
//   discussion-send-failed       a draft discussion's first message (the fork) refused: "Not sent"
//   ask-scrolled                 "Ask about this run" with 4 answers, scrolled to the top (jump buttons)
//   ask-send-failed              a question the gateway refused: "Not sent", Retry refused again (still
//                                one bubble), no "(error: …)" message, no banner
//   docs                         the Docs drawer
// Each surface also records which element scrolls: the thread must be the scroll surface (the page or
// a wrapper scrolling instead means no jump buttons).
//
//   node scripts/chat_surfaces.shots.mjs [--out untracked/chat-surfaces] [--port 18978] [--viewports 1440,390] [--schemes dark]
//        [--chrome "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]
//
// Output: <out>/<surface>.<width>.<scheme>.png and <out>/report.json. Exit code 1 when a check fails.
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

import { startAutomationsStub } from "./automations_stub_server.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1]]] : acc), []));
const OUT = path.resolve(ROOT, args.out || "untracked/chat-surfaces");
const PORT = Number(args.port || 18978);
const CHROME = args.chrome || process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
fs.mkdirSync(OUT, { recursive: true });

const VIEWPORTS = [
  { name: "1440", width: 1440, height: 900, touch: false },
  { name: "1000", width: 1000, height: 700, touch: true },
  { name: "700", width: 700, height: 900, touch: true },
  { name: "390", width: 390, height: 844, touch: true },
  // Short screens (a laptop, a phone on its side): the thread must keep most of the height.
  { name: "1366x650", width: 1366, height: 650, touch: false },
  { name: "844x390", width: 844, height: 390, touch: true },
];
// `--viewports 1440,390` and `--schemes dark` narrow a run (a slow machine runs the grid in parts).
const ONLY_VP = args.viewports ? new Set(String(args.viewports).split(",")) : null;
const SCHEMES = args.schemes ? String(args.schemes).split(",") : ["dark", "light"];
const RUN_ID = "a5c00000-0000-5000-8000-0000000000a1";
const RUN = { run_id: RUN_ID, status: "completed", workflow_id: "demo@1.0.0:main", created_at: "2026-12-13T08:00:00Z", updated_at: "2026-12-13T08:05:00Z" };
// A second run, to leave run A while its question is being answered.
const RUN_B_ID = "a5c00000-0000-5000-8000-0000000000b2";
const RUN_B = { ...RUN, run_id: RUN_B_ID, workflow_id: "demo@1.0.0:other" };
const ANSWER = (n) => `Answer ${n}. ` + "The run read two files, called the search tool three times and wrote its summary. ".repeat(6);

await new Promise((ok, fail) => {
  const s = net.createServer();
  s.once("error", () => fail(new Error(`port ${PORT} is in use: pick another with --port`)));
  s.listen(PORT, "127.0.0.1", () => s.close(ok));
});
const guard = await startAutomationsStub({ port: 0 });
process.env.ABSTRACTOBSERVER_GATEWAY_URL = guard.url;
const { createServer } = await import("vite");
const vite = await createServer({ configFile: path.join(ROOT, "vite.config.ts"), root: ROOT, server: { port: PORT, host: "127.0.0.1", strictPort: true }, optimizeDeps: { force: true }, logLevel: "error" });
await vite.listen();
const ORIGIN = `http://127.0.0.1:${PORT}`;

const report = { origin: ORIGIN, shots: {}, blocked: [], errors: [], checks: [] };
const check = (tag, name, ok, detail) => {
  report.checks.push({ tag, name, ok: Boolean(ok), ...(detail !== undefined ? { detail } : {}) });
  process.stdout.write(`${ok ? "ok  " : "FAIL"} ${tag} ${name}${ok || detail === undefined ? "" : `: ${JSON.stringify(detail)}`}\n`);
};
const json = (route, body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

async function routeAll(ctx, stub, st) {
  await ctx.route("**/*", async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    if (u.protocol === "data:" || u.protocol === "blob:") return route.continue();
    if (u.origin !== ORIGIN) {
      report.blocked.push(`${req.method()} ${u.href}`);
      return route.abort();
    }
    const p = u.pathname;
    if (p === "/api/connection/gateway") return json(route, { ok: true, gateway_url: stub.url, has_session: true, gateway: { ok: true, principal: { user_id: "stub-user" } } });
    if (p === "/api/gateway/runs" && req.method() === "GET") return json(route, { items: [RUN, RUN_B] });
    if (p === `/api/gateway/runs/${RUN_ID}`) return json(route, RUN);
    if (p === `/api/gateway/runs/${RUN_B_ID}`) return json(route, RUN_B);
    if (p === `/api/gateway/runs/${RUN_ID}/ledger` || p === `/api/gateway/runs/${RUN_B_ID}/ledger`) return json(route, { items: [], next_after: 0 });
    if (p.endsWith("/stream")) return route.fulfill({ status: 200, contentType: "text/event-stream", body: ": heartbeat\n\n" });
    if (p === `/api/gateway/runs/${RUN_ID}/chat` && req.method() === "POST") {
      st.asks += 1;
      if (st.delayMs) await new Promise((ok) => setTimeout(ok, st.delayMs));
      if (st.askFail) return json(route, { detail: "The gateway is busy (test refusal)." }, 503);
      return json(route, { ok: true, run_id: RUN_ID, provider: "stub", model: "stub", generated_at: new Date().toISOString(), answer: ANSWER(st.asks) });
    }
    if (/^\/api\/gateway\/automations\/[^/]+\/discuss$/.test(p) && st.discussFail && st.delayMs) await new Promise((ok) => setTimeout(ok, st.delayMs));
    if (/^\/api\/gateway\/automations\/[^/]+\/discuss$/.test(p) && st.discussFail) return json(route, { detail: { reason_code: "unavailable", message: "The gateway could not start the discussion (test refusal)." } }, 503);
    if (p.startsWith("/api/gateway/")) return route.fulfill({ response: await route.fetch({ url: `${stub.url}${p}${u.search}` }) });
    if (p.startsWith("/api/")) return json(route, { detail: `Not served in this harness: ${p}` }, 404);
    return route.continue();
  });
}

/** Which element scrolls around the thread `sel`, and the jump buttons' state. */
async function scrollState(page, sel) {
  return page.evaluate((s) => {
    const t = document.querySelector(s);
    if (!t) return null;
    const outer = [];
    for (let p = t.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      const cs = getComputedStyle(p);
      // The page's own scroll is the design below 1024 px and at 500 px high (one page scroll, the
      // chat one screen tall in it); any other scroller around the thread is a second one.
      if (/(auto|scroll)/.test(cs.overflowY) && p.scrollHeight > p.clientHeight + 1 && !p.classList.contains("page")) outer.push(String(p.className || p.tagName).slice(0, 60));
    }
    const se = document.scrollingElement;
    const jump = t.querySelector(".pc-chat-jump") || t.parentElement?.querySelector(".pc-chat-jump");
    const r = t.getBoundingClientRect();
    const bar = Math.max(0, document.querySelector(".shell_header")?.getBoundingClientRect().bottom ?? 0);
    const visible = Math.max(0, Math.min(r.bottom, window.innerHeight) - Math.max(r.top, bar));
    return { thread_scrolls: t.scrollHeight > t.clientHeight + 1, outer, page_scrolls: se.scrollHeight > se.clientHeight + 1, jump: jump?.getAttribute("data-visible") ?? null, top: Math.round(r.top), bottom: Math.round(r.bottom), vh: window.innerHeight, share: Math.round((visible / window.innerHeight) * 100) / 100, share_below_bar: Math.round((visible / (window.innerHeight - bar)) * 100) / 100 };
  }, sel);
}

/** Brings the chat into view as a person would (its message box at the bottom of the window). */
async function intoView(page, anchor) {
  await page.locator(anchor).first().evaluate((e) => e.scrollIntoView({ block: "end" })).catch(() => undefined);
  await page.waitForTimeout(200);
}

/** Scrolls the thread to its top (the person's scroll), then reads the jump buttons. */
async function scrollTop(page, sel, anchor) {
  if (anchor) await intoView(page, anchor);
  // From the end to the top: a thread already at the top would not move (no scroll at all).
  await page.locator(sel).first().evaluate((e) => { e.scrollTop = e.scrollHeight; e.dispatchEvent(new Event("scroll")); });
  await page.waitForTimeout(120);
  await page.locator(sel).first().evaluate((e) => { e.scrollTop = 0; e.dispatchEvent(new Event("scroll")); });
  await page.waitForTimeout(300);
  return scrollState(page, sel);
}

async function shot(page, tag, name) {
  const file = path.join(OUT, `${name}.${tag}.png`);
  await page.screenshot({ path: file });
  report.shots[`${name}.${tag}`] = path.relative(ROOT, file);
}

/**
 * A surface whose thread scrolls: the thread is the scroll surface and its jump buttons show. On the
 * automation page (panel-chat's AutomationView) the runs keep at least half the height under the app
 * bar (`share`); elsewhere the share is a measurement in the report.
 */
function scrollChecks(tag, name, s, share = false) {
  check(tag, `${name}: the thread is on screen`, Boolean(s), s);
  if (!s) return;
  if (s.thread_scrolls) {
    check(tag, `${name}: nothing around the thread scrolls`, s.outer.length === 0, s.outer);
    check(tag, `${name}: the jump buttons show after a scroll`, s.jump === "true", s);
  } else check(tag, `${name}: the page does not scroll in place of the thread`, s.outer.length === 0, s);
  const room = { share_window: s.share, share_below_bar: s.share_below_bar, top: s.top, bottom: s.bottom, vh: s.vh };
  report.shares = report.shares || {};
  report.shares[`${name}.${tag}`] = room;
  if (share) check(tag, `${name}: the runs keep at least half the height under the app bar`, s.share_below_bar >= 0.5, room);
  else process.stdout.write(`info ${tag} ${name}: thread ${Math.round(s.share_below_bar * 100)}% of the height under the app bar\n`);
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

async function send(page, scope, text) {
  const box = page.locator(`${scope} textarea`).first();
  await box.fill(text);
  await page.locator(scope).getByRole("button", { name: "Send", exact: true }).first().click();
}

async function surface(tag, name, fn, page) {
  try {
    await fn();
  } catch (e) {
    check(tag, `${name}: walked`, false, String(e?.message || e).split("\n")[0]);
    if (page) await shot(page, tag, `${name}-FAILED`).catch(() => undefined);
  }
}

const AUTO = ".auto_detail_chat";
const AUTO_THREAD = `${AUTO} .pc-chat-thread`;
const DISC = ".auto_discussion";
const ASK = ".ask_tab";
const ASK_THREAD = `${ASK} .pc-chat-thread`;

const browser = await chromium.launch({ headless: true, executablePath: CHROME });
try {
  for (const vp of VIEWPORTS.filter((v) => !ONLY_VP || ONLY_VP.has(v.name))) {
    for (const scheme of SCHEMES) {
      const tag = `${vp.name}.${scheme}`;
      const stub = await startAutomationsStub({ port: 0 });
      const st = { asks: 0, askFail: false, discussFail: false, delayMs: 0 };
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.touch, isMobile: vp.touch, colorScheme: scheme, reducedMotion: "reduce" });
      await ctx.addInitScript((t) => {
        try {
          const key = "af_appearance_abstractobserver_v1";
          localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key) || "{}"), theme: t }));
        } catch {}
      }, scheme === "light" ? "light" : "observer-night");
      await routeAll(ctx, stub, st);
      const page = await ctx.newPage();
      page.on("pageerror", (e) => report.errors.push(`${tag}: ${String(e).split("\n")[0]}`));
      await page.goto(ORIGIN);
      await page.waitForTimeout(800);

      // An automation's runs: the failed run hidden, then shown.
      const openInbox = async () => {
        await nav(page, "Automations");
        // A closing nav drawer can take the first click (narrow screens): click again if nothing opened.
        for (let i = 0; i < 3 && !(await page.locator(AUTO_THREAD).count()); i++) {
          await page.locator(".auto_row", { hasText: "Inbox triage" }).first().locator(".auto_row_main").click();
          await page.locator(AUTO_THREAD).waitFor({ timeout: 4000 }).catch(() => undefined);
        }
        await page.locator(AUTO_THREAD).waitFor({ timeout: 6000 });
        for (let i = 0; i < 6 && (await page.locator(`${AUTO} [data-action="load-earlier"]`).count()); i++) {
          await page.locator(`${AUTO} [data-action="load-earlier"]`).first().click();
          await page.waitForTimeout(500);
        }
        await page.waitForTimeout(400);
      };
      await surface(tag, "auto", async () => {
        await openInbox();
        const line = page.locator(`${AUTO} .pc-chat-errors`);
        check(tag, "auto: the failed run is hidden behind one line", /failed run[s]? hidden/.test((await line.textContent({ timeout: 5000 })) || ""));
        await shot(page, tag, "auto-hidden");
        scrollChecks(tag, "auto-hidden", await scrollTop(page, AUTO_THREAD, `${AUTO} .pc-workflow-chat__composer`), true);
        await shot(page, tag, "auto-hidden-scrolled");
        await line.locator('[data-action="toggle-errors"]').click();
        await page.waitForTimeout(400);
        check(tag, "auto: Show shows it", (await line.getAttribute("data-errors")) === "shown" && (await page.locator(`${AUTO} .pc-chat-item--error`).count()) > 0);
        await shot(page, tag, "auto-shown");
        scrollChecks(tag, "auto-shown", await scrollTop(page, AUTO_THREAD, `${AUTO} .pc-workflow-chat__composer`), true);
        await shot(page, tag, "auto-shown-scrolled");
        if (tag === "1440.dark") {
          await page.reload();
          await page.waitForTimeout(800);
          await openInbox();
          check(tag, "auto: the choice is kept after a reload (per account)", (await page.locator(`${AUTO} .pc-chat-errors`).getAttribute("data-errors")) === "shown");
        }
        await page.locator(`${AUTO} .pc-chat-errors [data-action="toggle-errors"]`).click();
        // panel-chat's AutomationView: a one-row header with Controls when the full card would leave
        // the runs less than most of the height; Controls opens the card over the runs.
        const mode = await page.locator(`${AUTO} .pc-automation-view`).getAttribute("data-header");
        report.header = report.header || {};
        report.header[tag] = mode;
        process.stdout.write(`info ${tag} header: ${mode}\n`);
        if (mode === "compact") {
          await shot(page, tag, "auto-compact-closed");
          const toggle = page.locator(`${AUTO} [data-action="toggle-header"]`);
          await toggle.click();
          await page.locator(`${AUTO} .af-auto-headcard`).waitFor({ timeout: 5000 });
          check(tag, "auto: Controls opens the header card", (await toggle.getAttribute("aria-expanded")) === "true");
          await shot(page, tag, "auto-compact-open");
          await toggle.click();
        }
      }, page);

      // Its composer refused, then Retry opens the discussion.
      await surface(tag, "auto-send-failed", async () => {
        st.discussFail = true;
        // An automation with no run in progress (Inbox triage's composer waits for its running run).
        await page.locator(".auto_row", { hasText: "AI news monitor" }).first().locator(".auto_row_main").click();
        await page.locator(`${AUTO} textarea`).waitFor({ timeout: 10000 });
        await page.waitForTimeout(600);
        await send(page, AUTO, "What changed since yesterday?");
        const unsent = page.locator(`${AUTO} .pc-chat-item--unsent`);
        await unsent.locator(".pc-chat-unsent__reason").waitFor({ timeout: 10000 });
        check(tag, "auto-send-failed: Not sent with the gateway's reason", /could not start the discussion/.test((await unsent.textContent()) || ""));
        await unsent.scrollIntoViewIfNeeded();
        await shot(page, tag, "auto-send-failed");
        st.discussFail = false;
        await unsent.locator('[data-action="retry-send"]').click();
        await page.locator(DISC).waitFor({ timeout: 10000 });
        await page.waitForTimeout(1200);
        const box = await page.locator(DISC).boundingBox();
        check(tag, "discussion: its pane stays within the screen (the thread scrolls, not the page)", Boolean(box && box.height <= vp.height + 1), box);
        await intoView(page, `${DISC} .pc-workflow-chat__composer`);
        scrollChecks(tag, "discussion", await scrollState(page, `${DISC} .pc-chat-thread`));
        report.layout = report.layout || {};
        report.layout[`discussion.${tag}`] = await page.evaluate((sel) => {
          const chat = document.querySelector(`${sel} > .pc-workflow-chat`);
          const pane = document.querySelector(sel);
          const box = (e) => (e ? Math.round(e.getBoundingClientRect().height) : null);
          return { pane: box(pane), chat: box(chat), chat_css_height: chat ? getComputedStyle(chat).height : null, flex: chat ? getComputedStyle(chat).flex : null, parts: chat ? [...chat.children].map((c) => `${String(c.className).split(" ")[0]}:${box(c)}`) : [] };
        }, DISC);
        await shot(page, tag, "discussion");
      }, page);

      // A discussion's first message (the fork) refused: "Not sent" in the draft discussion.
      await surface(tag, "discussion-send-failed", async () => {
        await page.locator(`${DISC} [data-action="discussion-back"]`).click().catch(() => undefined);
        await page.waitForTimeout(400);
        st.discussFail = true;
        const row = page.locator(".auto_row", { hasText: "AI news monitor" }).first();
        if (!(await row.isVisible())) await page.locator(".list_disclosure").first().click().catch(() => undefined);
        await row.getByRole("button", { name: "Discuss" }).click();
        await page.locator(`${DISC} textarea`).waitFor({ timeout: 10000 });
        await send(page, DISC, "And the run before?");
        await page.locator(`${DISC} .pc-chat-item--unsent .pc-chat-unsent__reason`).waitFor({ timeout: 10000 });
        await shot(page, tag, "discussion-send-failed");
        st.discussFail = false;
        await page.locator(`${DISC} [data-action="discussion-back"]`).click().catch(() => undefined);
      }, page);

      // "Ask about this run": four answers, scrolled; then a refusal, and Retry refused again.
      await surface(tag, "ask", async () => {
        await page.goto(`${ORIGIN}/#run/${RUN_ID}`);
        await page.waitForTimeout(1200);
        await page.getByRole("tab", { name: "Ask", exact: true }).click();
        await page.locator(`${ASK} textarea`).waitFor({ timeout: 10000 });
        for (let i = 1; i <= 4; i++) {
          await send(page, ASK, `Question ${i}: what did the run do?`);
          await page.locator(`${ASK} .pc-chat-item--assistant`).nth(i - 1).waitFor({ timeout: 10000 });
        }
        st.askFail = true;
        const before = st.asks;
        await send(page, ASK, "Why did it stop?");
        const unsent = page.locator(`${ASK} .pc-chat-item--unsent`);
        await unsent.locator(".pc-chat-unsent__reason").waitFor({ timeout: 10000 });
        check(tag, "ask: the question is Not sent with the gateway's reason", /busy \(test refusal\)/.test((await unsent.textContent()) || ""));
        check(tag, "ask: no error message and no banner", !(await page.locator(`${ASK} .log_item_danger`).count()) && !/\(error:/.test((await page.locator(ASK_THREAD).textContent()) || ""));
        await shot(page, tag, "ask-send-failed");
        await unsent.locator('[data-action="retry-send"]').click();
        for (let i = 0; i < 50 && st.asks < before + 2; i++) await page.waitForTimeout(100);
        await page.locator(`${ASK} .pc-chat-unsent[data-unsent="failed"]`).waitFor({ timeout: 10000 });
        check(tag, "ask: Retry asked once more, still one bubble", st.asks === before + 2 && (await unsent.count()) === 1, { asks: st.asks - before, bubbles: await unsent.count() });
        scrollChecks(tag, "ask", await scrollTop(page, ASK_THREAD, `${ASK} .chat_composer`));
        await shot(page, tag, "ask-scrolled");
        st.askFail = false;
      }, page);

      // The review's three cases, in a browser: (1) a message lost after leaving its discussion shows
      // under the thread, in view without opening Controls; (2) the folder dialog opens and closes,
      // focus back where it was; (3) ask on run A, look at run B, back to A: the refusal shows
      // "Not sent" with Retry.
      // panel-chat 0.9.19: a talk refused while here is still "Not sent" after a trip to another page.
      await surface(tag, "unsent-survives", async () => {
        await page.goto(ORIGIN);
        await page.waitForTimeout(800);
        await nav(page, "Automations");
        await page.locator(".auto_row", { hasText: "AI news monitor" }).first().locator(".auto_row_main").click();
        await page.locator(`${AUTO} textarea`).waitFor({ timeout: 10000 });
        st.discussFail = true;
        await send(page, AUTO, "Survives a round trip");
        const bubble = () => page.locator(`${AUTO} .pc-chat-item--unsent`).filter({ hasText: "Survives a round trip" });
        await bubble().locator(".pc-chat-unsent__reason").waitFor({ timeout: 10000 });
        await nav(page, "Observe");
        await nav(page, "Automations");
        await page.locator(".auto_row", { hasText: "AI news monitor" }).first().locator(".auto_row_main").click();
        await page.locator(AUTO_THREAD).waitFor({ timeout: 10000 });
        await bubble().locator('[data-action="retry-send"]').waitFor({ timeout: 10000 });
        check(tag, "unsent: a talk not sent is still there after another page, with Retry", (await bubble().count()) === 1);
        await bubble().scrollIntoViewIfNeeded();
        await shot(page, tag, "unsent-survives");
        await bubble().locator('[data-action="discard-unsent"]').click();
        st.discussFail = false;
      }, page);

      await surface(tag, "review-lost-note", async () => {
        await page.goto(ORIGIN);
        await page.waitForTimeout(800);
        await nav(page, "Automations");
        await page.locator(".auto_row", { hasText: "AI news monitor" }).first().locator(".auto_row_main").click();
        await page.locator(AUTO_THREAD).waitFor({ timeout: 10000 });
        st.discussFail = true;
        st.delayMs = 1500;
        await page.locator(".auto_row", { hasText: "AI news monitor" }).first().getByRole("button", { name: "Discuss" }).click();
        await page.locator(`${DISC} textarea`).waitFor({ timeout: 10000 });
        await send(page, DISC, "Lost while I left");
        await page.locator(`${DISC} [data-action="discussion-back"]`).click();
        const note = page.locator(`${AUTO} [data-lost-send="true"]`);
        await note.waitFor({ timeout: 10000 });
        await note.scrollIntoViewIfNeeded();
        const where = await note.evaluate((n) => ({ in_top: Boolean(n.closest(".pc-automation-view__top")), in_footer: Boolean(n.closest(".pc-workflow-chat__footer")), header: n.closest(".pc-automation-view")?.getAttribute("data-header") }));
        check(tag, "review: a lost message shows under the thread, in view without opening Controls", (await note.isVisible()) && !where.in_top && where.in_footer, where);
        await shot(page, tag, "review-lost-note");
        st.discussFail = false;
        st.delayMs = 0;
        await note.locator('[data-action="lost-send-dismiss"]').click();
      }, page);

      await surface(tag, "review-folder-dialog", async () => {
        const toggle = page.locator(`${AUTO} [data-action="toggle-header"]`);
        if ((await toggle.count()) && (await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
        const files = page.locator(`${AUTO} .af-auto-headcard [data-action="open-workspace"]`).first();
        await files.click();
        const dialog = page.locator(".auto_files_dialog");
        await dialog.waitFor({ timeout: 10000 });
        await shot(page, tag, "review-folder-open");
        const header = await page.locator(`${AUTO} .pc-automation-view`).getAttribute("data-header");
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "detached", timeout: 5000 });
        const back = await page.evaluate(() => {
          const a = document.activeElement;
          return a ? `${a.tagName.toLowerCase()}[data-action=${a.getAttribute("data-action")}]` : "none";
        });
        check(tag, "review: the folder dialog opens and closes; focus returns to Files; the header keeps its mode", /data-action=open-workspace/.test(back) && (await page.locator(`${AUTO} .pc-automation-view`).getAttribute("data-header")) === header, { back, header });
        if ((await toggle.count()) && (await toggle.getAttribute("aria-expanded")) === "true") await toggle.click();
      }, page);

      await surface(tag, "review-ask-round-trip", async () => {
        await page.goto(`${ORIGIN}/#run/${RUN_ID}`);
        await page.waitForTimeout(1200);
        await page.getByRole("tab", { name: "Ask", exact: true }).click();
        await page.locator(`${ASK} textarea`).waitFor({ timeout: 10000 });
        st.askFail = true;
        st.delayMs = 2500;
        await send(page, ASK, "Asked on A, then I looked at B");
        await page.goto(`${ORIGIN}/#run/${RUN_B_ID}`);
        await page.waitForTimeout(700);
        await page.goto(`${ORIGIN}/#run/${RUN_ID}`);
        await page.waitForTimeout(500);
        if (!(await page.locator(`${ASK} textarea`).count())) await page.getByRole("tab", { name: "Ask", exact: true }).click();
        const unsent = page.locator(`${ASK} .pc-chat-item--unsent`).filter({ hasText: "Asked on A, then I looked at B" });
        await unsent.locator(".pc-chat-unsent__reason").waitFor({ timeout: 10000 });
        check(tag, "review: ask on A, look at B, back to A: Not sent with Retry", (await unsent.count()) === 1 && (await unsent.locator('[data-action="retry-send"]').count()) === 1);
        await shot(page, tag, "review-ask-round-trip");
        st.askFail = false;
        st.delayMs = 0;
      }, page);

      await surface(tag, "docs", async () => {
        await page.getByRole("button", { name: "Docs assistant" }).first().click();
        await page.waitForTimeout(1000);
        await shot(page, tag, "docs");
      }, page);
      await ctx.close();
      await stub.close();
    }
  }
} finally {
  await browser.close();
  await vite.close();
  await guard.close();
  fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2));
}
const failed = report.checks.filter((c) => !c.ok);
process.stdout.write(`\n${report.checks.length - failed.length}/${report.checks.length} checks passed; ${Object.keys(report.shots).length} shots in ${path.relative(ROOT, OUT)}; ${report.errors.length} page errors; ${report.blocked.length} blocked requests\n`);
process.exit(failed.length ? 1 : 0);
