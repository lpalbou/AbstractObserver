# Getting started

AbstractObserver is a **gateway-only** observability UI (Web/PWA) for AbstractFramework runs.
It serves a static single-page app (`dist/`) via a small Node.js CLI (`bin/cli.js`) and talks to an AbstractGateway HTTP API from the browser (`src/lib/gateway_client.ts`).

## Prerequisites
- Node.js `>=18`
- A running **AbstractGateway** (base URL, e.g. `http://127.0.0.1:8080`); voice and the Board's archived runs need AbstractGateway 0.13.0 or later; the Board's millisecond listings and its last-known-board paint on reload need AbstractGateway 0.15.0 over AbstractRuntime 0.10.1; the active-first Automations list and its "Paused · N" section need AbstractGateway 0.20.0
- In hosted user-auth mode, a Gateway user id and that user's token

## Run AbstractObserver
The npm package is `@abstractframework/observer` and the installed CLI binary is `abstractobserver`.

Run the packaged UI server (no build step):
```bash
npx --yes --package @abstractframework/observer -- abstractobserver
```

By default the server listens on `127.0.0.1:3001` and talks to the gateway
installed on this computer. Choose another port or gateway with flags:
```bash
npx --yes --package @abstractframework/observer -- abstractobserver --port 3002 --gateway-url http://127.0.0.1:8080
```
On a remote server, open the Observer through the gateway instead:
`<gateway>/apps/observer/` (see `configuration.md`).

Open `http://localhost:3001`.

## Connect to a gateway
Sign-in uses the shared AbstractFramework connection dialog. It opens
automatically when this browser has no Gateway session, and is always one
click away on the header connection badge (**Settings → Manage connection…**
opens it too):
- **Gateway URL**: pre-filled from the server's `--gateway-url` (default: the gateway installed on this computer, else `http://127.0.0.1:8080`).
  - Leave it **blank** only if you deploy the UI and gateway **same-origin** (a reverse proxy routes `/api` to the gateway), or when using `npm run dev` (Vite dev proxy; see `vite.config.ts`).
- **Gateway user** and **Gateway token**: use the user id and token assigned by
  the Gateway admin. The token is exchanged for an app-scoped browser session
  and is not persisted in browser settings.

Click **Connect** (or keep **Auto-connect** enabled).
Direct bearer-token mode remains available for local development when no
Gateway user is set.

## The Board (landing page)
You land on **Board** — Mission Control: one card per **task** (a run you started, or an
automation's turn) in the lane of whatever blocks it — **Needs you / Working / Waiting on… /
Scheduled / Done** — plus an Entities strip. Cards move themselves by state. The lanes share the
page width (they stack on a phone); an empty lane is its header alone, a narrow rail (a one-line
chip on a phone). A card is short: its whole title (two lines, with "…" to read the rest), a
status pill only when it says more than the lane, one why-now block, then a foot with its facts
(what ran, age, tokens, tool calls, artifacts, when) and ONE primary action: **Approve / Reject**,
**Review & answer →**, **Resume**, **Cancel task**, **Run now** or **Resume schedule**. Every other
move is in the card's ⋯ menu: **Open the run**, **Open in Code**, **Pause…** (it asks first, with an
optional reason), **Cancel…**, **Stop subrun <name>…** for that subrun alone, **Copy run id** and
**About** (the full task, or an automation's parameters).

A straight chain of subruns reads as one line ("basic-agent › node-2") and its ask is said once; a
branching one shows one row per run with its own words — "waits at build ↓", "running · llm_call
open 38s", "stuck: subrun builder was cancelled 3h ago, this run was not resumed". Tool calls
waiting for approval read in words ("needs your approval for a web search and an email", "Fetch the
page example.org/news"); **Read the whole request** shows each call's arguments as recorded. A stuck
task says which run is stuck since when, in one sentence built from the facts, with **Cancel task**
as its action. In **Done**, runs alike in a row are one row ×N with the group's own facts that opens
them, twenty at a time, and a failure says why, whole. A cancel reaches the task's parents and
subruns, never an automation's schedule, and every lane head has a cancel-all for the lane's tasks
with a two-step confirm. Scheduled cards show an automation's next run, last run, turns and cadence.

A **Compact** chip at the end of the filters row tightens the cards. The Entities strip is one row of
compact entity cards, one height each (an entity's trouble is a small warning mark on its "now"
line); hover or focus a card for the full card beside it, **Show all** wraps the row, and **Hide**
folds the strip to its head. Compact and the fold are remembered per browser. On reload the board
paints the last rows it knew at once ("board as of hh:mm:ss — refreshing…") and replaces them with
the first poll. A connection problem shows as one line above the lanes, with "…" to read it whole.
Clicking a card opens **Observe → Agent**: what the agent can do, its
inputs and outputs as pins with their values, its context window, the run tree, spend, and
**Ask**.

The Board and the Observe list show **every session** the gateway has, Docs assistant chats and
AbstractNote's own sessions included. When the gateway supports it, a **Sessions** row above the
lanes (and in the Observe list) chooses which: **All**, **Conversations**, **Automations**, **Notes**,
and any other kind the gateway has reported. Each choice asks the gateway for those sessions (the
newest 200 of them), so busy background work never crowds out the conversations. The chips show no
counts: the gateway gives no total per kind. An older gateway shows every run, with no chips.

## Observe a run
Go to **Observe** (or click a Board card):
- pick a run from **Runs**
- inspect:
  - **Ledger** (the run view, opened by default; replay-first + streaming)
  - **Flow** (flow visualization from bundle/workflow flow data)
  - **Ask** (ask about this run; optional voice: dictation and a speaker on each reply, configured in **Settings → Voice**; see `faq.md` → "Does it support voice")
  - the run's outcome paragraph has **Read aloud** (the gateway's voice, sentence by sentence; **Stop** ends it)

### The run view

The **Ledger** tab opens with a short summary of the run: its status, duration, LLM calls, tokens and tool
calls (with how many failed), then the outcome in one paragraph (the error, or the final answer; **More** shows
the rest of a long answer), and **Artifacts** (this run's artifacts in System), **Folder** (the run's workspace)
and **Answer** (when the run waits for you).

Below it, the run's steps, grouped by **agent cycle**: one LLM call and the tool calls that follow it. Each step
is one row, collapsed: its kind (LLM call, Tools, Subflow, Event, Question, Answer…), node, status, duration (and
the model of an LLM call) and one line of substance (an LLM call: tokens in · out; tools: the tool and its arguments; an event: its
name; a subflow: the workflow and the child run id). Click a row to expand it:

- an **LLM call** shows **System**, **Messages** (the turns as sent to the provider), **Tools offered**,
  **Response** (text and the tool calls it asked for), **Reasoning** and **Raw JSON**, each folded (▸, ▾ when
  open) with its own **Copy**;
- **Tools** shows the **Calls** (arguments) and the **Results** (output, or the error of a failed call); a
  command call (`execute_command`, `shell_exec`, `local_helper_start`, `execute_python`) also shows, under its
  name, the sandbox it ran under, from the ledger: `Sandbox: macOS sandbox-exec · 3 workspaces enforced` with
  the enforced workspaces and their mode, or `Sandbox: none — refused` when the host had no sandbox and the
  command did not run;
- other steps show their payload, their result and the raw record.

The ledger stores a long prompt once: the record written when a step finishes points at the step's start record
(`$slim`). The Observer rebuilds the body from that start record and checks its checksum, so you always read the
real prompt. When the start record is not in the loaded ledger, the step says so once ("Prompt body not kept:
<reason>"); when the checksum differs, it says the rebuilt prompt may differ from what was sent.

Controls (one row under the step count; it wraps on a phone):

- **Cycles / Steps**: grouped by cycle, or one chronological list.
- **All / LLM calls / Tools / Failed**: show only that kind of step. A tool step is failed when one of its tool
  results failed.
- **All steps** (off by default): also list the housekeeping steps: status and progress events, waits,
  subworkflow resumes, memory bookkeeping, model loads and steps with no effect. A failed step is always shown.
  The table lives in `src/ui/run_step_kinds.ts`.
- **Search steps**: keeps the steps whose card text or expanded content (prompts, answers, tool arguments and
  results) contains the text, ignoring case.
- With subruns, a run picker chooses whose steps are listed (by default the one with the most LLM calls).
- **Copy JSONL** (top right) copies the raw ledger.

The layout, the filter, **All steps** and the search are kept in the address (`#run/<run_id>?only=llm&q=…`), so a
link or a reload shows the same view.

### Link to one run

The address `#run/<run_id>` opens that run in Observe, in a new tab or while
the Observer is already open: `http://localhost:3001/#run/<run_id>` when the
Observer runs on its own, `/apps/observer/#run/<run_id>` when the gateway
serves it (the gateway console's account **Logs** link "Run started" events
this way). Run ids that are not uuids work too. If the gateway does not know
the run, or your account cannot see it (another user's run), Observe says so
in place of "No run selected": "Run <run_id> cannot be opened: it does not
exist on this gateway, or your account cannot see it." On a phone the link
lands on the run view.

Architecture and data flow: `architecture.md`.

## Ask about a run, or ask the Assistant
Two chats, for two different questions:

- **Ask** (a run's tab) answers questions about **that run**, grounded in its
  ledger (subruns included). The model is the one in **Settings → Assistant**
  (blank = the gateway's default). Every message of the conversation is sent,
  whole; the gateway replays the newest whole messages up to 50,000 tokens.
  When it had to leave older messages out, a **History** note under the
  answer says so: "Earlier messages not replayed: 49 (~61,234 tokens). The
  model read the newest 12 messages (history window: the most recent 50,000
  tokens of whole messages)." When a request fails, your question stays in the
  chat marked **Not sent** with the gateway's reason: **Retry** asks it once
  more, **Edit** puts it back in the box, **Delete** removes it. A question
  that was not sent is never sent to the model as history.
- **Assistant** (the top bar) answers questions about **the Observer
  itself**, from its documentation index. Each conversation is one gateway
  session: only your question is sent, and the gateway replays the earlier
  turns of that conversation (newest whole turns up to 50,000 tokens); the
  same **History** note shows when some were left out. **New conversation**
  starts a new session and clears the thread, so nothing earlier is replayed.
  The Assistant runs with **no tools**: it cannot read or write files or run
  commands, whatever the gateway's default agent may do.

## Launch a run or create an automation
Go to **Launch** (a modal: the header's Launch button, or **+ New automation** on the Automations page):
- **Run once**: select a workflow (discovered from gateway bundles, or the
  gateway's default agent), fill its inputs, click **Launch now**
  (`POST /api/gateway/runs/start`);
- **Automate**: the same workflow and prompt, plus **When** (the flow's own
  trigger when it has one; when something arrives: mail, a feed item, a webhook
  call; by hand; every N minutes/hours/days in UTC; daily, weekly or monthly at
  a time of day in your account's time zone; or once at a time), **Context** (independent
  or growing) and **Tools** (run without asking, which creating the
  automation approves, or ask each time); **Create automation** sends
  `POST /api/gateway/automations` and opens it on the **Automations** page.

On the **Automations** page you pause, resume, run now, edit or archive an
automation, read its runs as a conversation (what arrived, the answer and
**After the run**), answer runs that wait for you,
browse its files, and discuss a result in a chat with a fork of
the automation, on the same page. Automations need a gateway that
advertises the Automations API; otherwise the page says so.

Details: `automations.md`; endpoints: `api.md`.

## Responsive layout
AbstractObserver works on phones, tablets and desktop windows of any size:

- **Below 1024 px wide** (tablets, narrow windows) the sidebar becomes a drawer: open it with the menu
  button at the left of the header; it closes when you pick a page, press Escape, tap outside it or use its
  close button. Pages that show several panes stack them and scroll.
- **Below 768 px wide, or in landscape under 500 px tall** (phones), pages scroll as a whole and Observe shows
  the run list above the selected run; picking a run scrolls to it. Dialogs open as bottom sheets with their
  buttons always visible, above the on-screen keyboard.
- **Lists use the full width on phones.** Automations, Observe, the Board and System show their lists and details
  as flat sections with thin separators; only the page scrolls. Every list (Automations, Observe's runs, System's
  Queues and Runs, each Board column) has a header button with a chevron that hides it and gives the detail the
  whole screen; lists are open by default and your choice is remembered in this browser.
- **On touch screens** buttons, tabs, rows and fields are at least 44 px tall, text fields use 16 px text (iOS
  Safari does not zoom when you focus them), and reading text (ledger payloads, step cards, dialog text)
  is 14 px.
- **On wide windows** (1800 px and more) Settings uses two columns and the Observe run list is wider.

You can still pinch to zoom on phones. The text size and theme follow the **Appearance** settings (the
half-filled circle in the top bar) on every screen size.

## Switches
Every setting that is either on or off is a switch named after what it controls: an automation's **Active**,
**Archived (N)** on the Automations page, **Apply immediately** in Edit schedule, **Auto-connect on load** and one
switch per assistant skill in Settings, **Live** in System → Memory map, and **Email result** in
Launch → Automate. A switch that is on is highlighted; one that cannot change right now is unavailable and says why
(next to it on touch screens, in its tooltip with a mouse). One-shot actions, such as pausing a running run, stay
buttons. See `automations.md` for the Active switch.

## Open the Observer from another computer over http
You can open the Observer from another computer at the gateway's plain http address, for example
`http://<host>:8080/apps/observer/` on your LAN or over Tailscale. Runs, automations and the ledger work there;
**Copy** uses the browser's copy command when the clipboard API is withheld and says "Copied to clipboard" or
"Copy failed — select and copy". Browsers offer the microphone and camera only on https or on the computer itself,
so over plain http the voice control in Ask stays off and says: "This page is loaded over http, so voice and camera
is unavailable — open it over https (for example through tailscale serve; the gateway console's Network page
explains how) or on the gateway's own computer." To use voice from another computer, open the Observer through an
https address such as `tailscale serve` or your own HTTPS reverse proxy (`configuration.md`).

## Next
- Docs index: `README.md`
- FAQ: `faq.md`
- Configuration & deployment: `configuration.md`
- Gateway endpoints used by the UI: `api.md`
- Security & trust boundaries: `security.md`
- Development (from source): `development.md`
- Troubleshooting: `troubleshooting.md`
