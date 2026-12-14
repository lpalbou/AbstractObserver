# AbstractObserver

Gateway-only observability UI (Web/PWA) for AbstractFramework runs.

What it does (implemented in `src/ui/app.tsx` + `src/lib/gateway_client.ts`):
- **Discover** workflows/bundles exposed by an AbstractGateway
- **Launch** runs, or create **automations** that the gateway runs on a schedule, when something arrives (mail, a feed item, a webhook call) or by hand (durable)
- **Observe** runs and subruns by replaying + streaming the durable **ledger** (replay-first + SSE)
- **Inspect runtime state** across active runs, generated artifacts, provider calls, and gateway audit logs
- **Control** runs via durable commands (`pause`, `resume`, `cancel`)
- (Optional) **Voice**: Read aloud (streamed sentence by sentence) and dictation in Ask, run outcomes and Automations → Discuss; Settings → Voice is the kit's shared section showing the gateway's default routes (`src/ui/observer_voice.tsx`)

## What's new

0.15.1 keeps a **Not sent** message with its chat when you open another page and come back, and on a
short window an automation's message box is one row so its runs keep more of the height.

0.15.0 makes every chat behave the same as in AbstractCode and AbstractAssistant: earlier failed
runs and errors are hidden behind one line with **Show**, two round buttons appear while you scroll
(beginning, latest), and a question that could not be sent stays in the chat as **Not sent** with
**Retry**. An automation's runs keep most of the page; on a short window its header is one row with
**Controls**.

0.14.1 keeps the Automations page live when the gateway is slow to answer: a capability read that
times out is retried, so the page never stays frozen on an earlier state, and "Sign in to a gateway
to use automations." appears only when you are signed out.

0.14.0 brings automations you can read and edit: an automation reads like a chat (its trigger is the message,
its result the answer, with a Context view of what each run was given), one header carries its parameters and
controls, and the shared edit form changes its task, schedule (including a given time of day), model and tools.
An automation that hit a problem says what happened and can be restarted; AbstractGateway 0.25.0 brings such an
automation back by itself.

0.13.0 redesigns the Board: lanes share the page width, an empty lane is its header alone, and each card is short,
with its whole title, one why-now block, its facts and one primary action; every other move is in its ⋯ menu. In
Done, runs alike in a row are one row ×N, and a failure says why, whole. A **Compact** chip tightens the cards, the
Entities strip is one row of compact entity cards of one height that folds to its head, and **Pause…** asks first.
A failed request is named whole, with the gateway's answer. Built on ui-kit 0.9.27 and panel-chat 0.9.11. See
[CHANGELOG.md](CHANGELOG.md#0130---2026-11-10).

0.12.4 shows every session the gateway has, Docs assistant chats and AbstractNote's own sessions included, with a
**Sessions** row of simple filters (All, Conversations, Automations, Notes and any other kind the gateway reports),
when the gateway offers that filter. The Board is calmer and easier to read: sentence-case lanes, full-width card titles,
untitled cards named by their workflow, durations and counts in words, and entity cards that read as a person's card
rather than a code panel. See [CHANGELOG.md](CHANGELOG.md#0124---2026-11-07).

0.12.3 replaces the Board's entity tiles with the shared entity card (the kit's `EntityCard`, made to be shared by every app): each
entity shows its look and name, what it is doing now and for how long, a warning when its own time stopped after
failures, what it is into lately and its last moment, in plain words. The token count, the phase chip and the
"78 questions · 29 problems · 33 lessons · night: 48 signals" pill under each tile are gone. With AbstractGateway
0.21.0 each card is one small read every 30 seconds. See [CHANGELOG.md](CHANGELOG.md#0123---2026-11-07).

0.12.2 makes the Board's Entities strip show up at once: the tiles are drawn as soon as the list of entities
arrives, and each tile fills in when its own details arrive, so one entity with a long history no longer keeps the
whole strip blank for seconds. Details that change slowly are kept and read again every 5 minutes or when the entity
changes state, instead of being downloaded again every 30 seconds, and a failed read keeps what was shown (saying how
old it is) instead of blanking it. See [CHANGELOG.md](CHANGELOG.md#0122---2026-11-07).

0.12.1 picks up the shared voice fix: when the browser has paused the page's sound, the Read aloud and Speak buttons
offer Play and say so, and Play resumes the same audio instead of preparing the reply again. See [CHANGELOG.md](CHANGELOG.md#0121---2026-11-07).

0.12.0 draws each entity on the Board in its own design and colour, from its identity (hover a tile for the
design, the colour and the voice), and the agent page says in plain words how the conversation has gone: runs,
successes, failures and a trust that only counts whether tasks finished, or "No experience yet". Automations open on the
active ones, most recent activity first, and fold the paused ones under "Paused · N". All of this needs
AbstractGateway 0.20.0. See [CHANGELOG.md](CHANGELOG.md#0120---2026-11-04).

0.11.0 reads approvals, waits and tool results in words, puts the dictation microphone beside Send in the
shared composer, and uses the kit's one account widget. See [CHANGELOG.md](CHANGELOG.md#0110---2026-11-02).

## Watching entities (the entity app)

The **entity app** (memory graph + visits UI) is its own package,
[AbstractEntity](https://github.com/lpalbou/AbstractEntity)
(`npx @abstractframework/entity`, default port `3007`). The observer still
*watches* entities — the Board's entities strip draws one shared entity card per entity from
`GET /api/gateway/entities` and `/entities/{name}/tile` (on gateways before 0.21.0, from `/entities/{name}/cognition`
and `/entities/{name}/card`) — and its
"Entities ↗" links point at the entity app deployment
(`--entity-app-url`, default `http://127.0.0.1:3007`).

## Where it fits (AbstractFramework ecosystem)
AbstractObserver is one of the browser UIs in the **AbstractFramework** ecosystem:
- AbstractFramework (ecosystem entrypoint): https://github.com/lpalbou/AbstractFramework
- AbstractRuntime (durable runtime + ledger behind the gateway): https://github.com/lpalbou/abstractruntime
- AbstractCore (LLM + tools integration used by runtime/workflows): https://github.com/lpalbou/abstractcore

```mermaid
flowchart LR
  U[User] --> O[AbstractObserver<br/>browser UI]
  O -->|HTTP fetch + SSE| G[AbstractGateway<br/>/api/gateway/*]
  G --> R[AbstractRuntime<br/>durable runs + append-only ledger]
  R --> C["AbstractCore<br/>LLM + tools (optional)"]
```

## Quickstart (npm)
Prereqs:
- Node.js `>=18`
- An AbstractGateway that exposes the endpoints listed in `docs/api.md`

Run the UI server:
```bash
npx --yes --package @abstractframework/observer -- abstractobserver
```

Note: the npm package is `@abstractframework/observer`, and the CLI binary is `abstractobserver`.

Open `http://localhost:3001`. Sign-in is the shared AbstractFramework
connection dialog (the same one AbstractFlow and the gateway console use):
it opens automatically when this browser has no gateway session — enter the
gateway URL (pre-filled from the server), a Gateway user id, and that
user's token. The dialog is always one click away on the header connection
badge.

In hosted mode, Observer exchanges the user token for an app-scoped Gateway
browser session and does not persist the token in browser settings. Direct
bearer-token mode remains available for local development. When Observer is
served from a non-local hostname, the server-configured Gateway URL is
authoritative; browser-supplied Gateway URL changes are rejected unless
`ABSTRACTOBSERVER_ALLOW_REMOTE_BROWSER_GATEWAY_CONFIG=1` is set behind your own
access control. If a reverse proxy rewrites `Host`, set
`ABSTRACTOBSERVER_TRUST_PROXY_HEADERS=1` only when the proxy strips
client-supplied forwarded headers.

## Install options
### Global install
```bash
npm install -g @abstractframework/observer
abstractobserver
```

### Pin a version (recommended for deployments)
```bash
npx --yes --package @abstractframework/observer@0.13.1 -- abstractobserver
```

### CLI configuration
The CLI (`bin/cli.js`) serves the built UI and mounts the app-origin Gateway
session proxy from `@abstractframework/app-server` (a runtime dependency of
this package, installed automatically).
- `--gateway-url <url>` (aliases `--gateway`, `--url`) — the Gateway this server
  signs in to and proxies `/api` to. Default: the gateway installed on this
  computer (`~/.abstractframework/gateway.json`, followed when it moves port),
  else `http://127.0.0.1:8080`.
- `--port <n>` (default `3001`) and `--host <addr>` (default `127.0.0.1`)
- `--monitor-gpu` — the optional GPU widget
- `--entity-app-url <url>` — where the entity app lives (the "Entities ↗" links)
- `--gateway-dir <dir>` — base for relative run workspace paths (local folder reveal)

Environment variables are legacy aliases below the flags: `PORT`, `HOST`,
`ABSTRACTOBSERVER_GATEWAY_URL`, `ABSTRACTGATEWAY_URL`,
`ABSTRACTOBSERVER_MONITOR_GPU`, `ABSTRACTOBSERVER_ENTITY_APP_URL`,
`ABSTRACTOBSERVER_GATEWAY_DIR`.

The gateway can also serve the Observer through itself at `/apps/observer/`
(one port and one address for the console, the API and the apps, e.g. on a
remote server): the gateway starts this server on `127.0.0.1` and relays to
it. `abstractobserver --help` lists the flags.

See `docs/configuration.md` for the full list.

## Features (UI pages)
All pages share the same gateway connection settings.

- **Board** (Mission Control, the landing page): one card per **task** — a run you started, or an automation's turn — in the lane of whatever blocks it: **Needs you** (only you can move these: the asking subrun's request with inline Approve/Reject/Answer/Resume; a run that waits on a subrun that already ended is marked **stuck** and says so), **Working** (an agent is on it: the open step, how long ago it moved, a ⚠ past the no-progress threshold you pick in the lane head), **Waiting on…** (something else must happen first: a subrun, an event, the clock), **Scheduled** (automations: next run, last run, turns, cadence), **Done** (the outcome glimpse, time, tokens, tools, artifacts; runs alike in a row are one row ×N that opens them). Lanes share the page width and an empty lane is its header alone. A card is short: the whole title, one why-now block, the facts and ONE primary action (Approve / Reject, Review & answer, Resume, Cancel task, Run now or Resume schedule); every other move — open the run, Open in Code, Pause…, Cancel…, stop one subrun, copy the run id, About — is in its ⋯ menu. A straight task chain reads as one line ("basic-agent › node-2"), and every lane head has a cancel-all for its tasks (a cancel reaches the task's parents and subruns, never an automation's schedule). A **Compact** chip tightens the cards, and the Entities strip (one compact entity card each) folds with **Hide** / **Show**; both are remembered per browser. The last known board paints at once on reload and refreshes behind it.
- **Observe**: link to one run with `#run/<run_id>` (under the gateway: `/apps/observer/#run/<run_id>`; an unknown run, or one your account cannot see, is said so plainly); workflow/subworkflow navigator, the run view (a one-paragraph summary, then the steps grouped by agent cycle as collapsed cards that expand to the full prompt and answer; LLM calls / Tools / Failed filters, an All steps switch for housekeeping, search), graph, **Ask** about the run (the whole conversation is sent; a note says when the gateway's 50,000-token window left older messages out; optional voice: PTT + TTS) The **Agent** view (where a board card opens) profiles the agent — who it is, what it may use and did use, what it does, for how long, what comes after — every value complete (collapsed by size, never clipped) with copy on hover, its inputs and outputs as AbstractFlow pins with live values, its context window, run tree and spend. The **Flow** view says ongoing or finished, highlights the current node in AbstractFlow's vocabulary, and shows each node's facts on hover with copy (facts, records, the exact LLM context) and a one-click **Copy run state** for AI readers.
- **Assistant** (top bar): questions about the Observer itself, from its docs; one gateway session per conversation (**New conversation** starts fresh), no tools
- **System** (the Runtime view): Activity, Artifacts, Memory, and Logs modes for platform-level monitoring. The Artifact Explorer uses Gateway artifact envelopes and exact stats, separates Voice/Music/Sound/unclassified audio from render kinds such as Markdown/HTML/JSON, previews media inline, and links artifacts back to producing runs, ledgers, and trace/audit actions when metadata is available
- **Launch** (a modal, not a page): **+ New automation** on the Automations page opens it in Automate mode (what, including flows that run by themselves, with their own trigger preselected; when: the flow's trigger, something arriving, by hand, UTC intervals, or daily / weekly / monthly / once on your account's time zone, worded by the gateway; independent or growing context; tool approval); the header's **Launch** button opens it in Run once mode; `#launch` / `#launch/automate` deep links open it over the current page; bundle upload/reload
- **Automations**: every automation of the signed-in user, with pause/resume/run now (also while paused)/stop current/edit (task, interval, context, tools — the row's Edit opens the form at once)/archive, triggers in words ("When mail arrives in …", "When Release notes has a new item"), its runs read as a conversation (what arrived above each run, **After the run** under each answer: the note, the alert or why nothing rang, each delivery), answers to waiting runs by kind (question, tool approval, event), its folder browsable from the browser (open or download through the gateway), and Discuss (a chat, on the same page, with a fork at an occurrence: its full history, its own workspace and the automation's files read-only); legacy schedules keep their controls and can be recreated as automations (`docs/automations.md`)
- **System → Memory**: knowledge-graph (active memory) query UI (requires `POST /api/gateway/kg/query`)
- **Settings**: connection status, theme and display preferences, optional remote tool worker
- **Responsive layout**: phones, tablets and small windows get a navigation drawer, full-width lists and details with collapsible lists, bottom-sheet dialogs and touch-sized controls (`docs/getting-started.md` → "Responsive layout")
- **About** (the info button in the top bar): the shared compact About card with the AbstractObserver version, the AbstractFramework and AbstractGateway versions the connected gateway reports, links (website, source, docs, issues, feedback, contact) and the licence line

## Documentation
- Start here: `docs/getting-started.md`
- Docs index: `docs/README.md`
- FAQ: `docs/faq.md`
- Architecture (with diagrams): `docs/architecture.md`
- Configuration & deployment: `docs/configuration.md`
- API (gateway endpoints used): `docs/api.md`
- Automations (create, manage, answer, discuss): `docs/automations.md`
- Troubleshooting: `docs/troubleshooting.md`
- Development: `docs/development.md`
- Security & trust boundaries: `docs/security.md`

## Project
- Changelog: `CHANGELOG.md`
- Contributing: `CONTRIBUTING.md`
- Security policy (vulnerability reporting): `SECURITY.md`
- Acknowledgments: `ACKNOWLEDGMENTS.md`
- Code of conduct: `CODE_OF_CONDUCT.md`

## Development (from source)
```bash
npm install
npm run dev
```

Important: dev/build expects the sibling “AbstractUIC” checkout for the monitor packages (`@abstractframework/monitor-*`), which `vite.config.ts` aliases to `../abstractuic/*/src`; `@abstractframework/ui-kit` and `@abstractframework/panel-chat` are npm dependencies.
See `docs/development.md` for details.
