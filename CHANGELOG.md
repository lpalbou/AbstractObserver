# Changelog

## [Unreleased]

## [0.15.1] - 2026-12-14

Built on `@abstractframework/panel-chat` 0.9.19 and `@abstractframework/ui-kit` 0.9.34.

- **A message that could not be sent stays with its chat when you leave it.** In an automation's chat
  and in a discussion, a "Not sent" message is still there, with Retry, when you come back from a
  discussion, another page or another automation, until you sign out or another account signs in.
  Each discussion keeps its own (two drafts of the same run never share). Leaving a discussion where
  nothing was sent, or a message refused only after you left, is shown by the Automations page once,
  with your words, **Open it** and **Dismiss**.
- **Retry on "Talk about its latest run" lets go once the message is gone**: after you delete it, put
  it back in the box or it goes, the same words later are a new request at the latest run.
- **On a short pane the message box is one row**, the send button beside the text, so an automation's
  runs keep more of the height (a phone on its side).
- The earlier-errors choice and the Retry request ids use the kit's shared helpers
  (`useStoredShowErrors`, under the same storage key, so your choice carries over; `ChatSendAttempts`).

## [0.15.0] - 2026-12-14

Built on `@abstractframework/panel-chat` 0.9.18 and `@abstractframework/ui-kit` 0.9.33.

- **Earlier failed runs and errors are hidden, with one line to show them** (operator 2026-12-13:
  "by default, we should hide the errors with a toggle to show/hide them"). In an automation's chat
  and in a discussion, a failed run that is not the newest is folded with its task into one line at
  the top, "28 failed runs hidden, 12 new · Show"; Show brings them back, Hide folds them again. The
  choice is one for the Observer, remembered per account (gateway and signed-in user) in this
  browser, hidden until you choose. Hidden runs you had not seen count as seen once that line has
  been on screen.
- **A question that could not be sent stays in the chat, with Retry.** In "Ask about this run", a
  question the gateway refused stays your message, "Not sent" with the gateway's reason; **Retry**
  asks it once more (it moves to the end, its answer after it), **Edit** puts it back in the box,
  **Delete** removes it. The red "(error: …)" message and the error banner above the chat are gone;
  a refused question is never sent back to the model as history, nor saved or exported with the
  discussion; **Edit** adds its words after what you typed. A discussion and an automation's chat do
  the same (panel-chat's `WorkflowChat`) while you stay on them: switching automations keeps it,
  opening a discussion or another page does not.
- **Jump to the beginning or the end of every chat** (an automation's runs, a discussion, "Ask about
  this run", the Docs drawer): two round buttons at the bottom right while you scroll. Below
  1024 px a discussion keeps a screen's height like an automation's chat, and below 768 px the
  Ask tab does too, so the thread (not the page) scrolls and the buttons show at every width.
- **An automation's runs keep most of the height.** Its page is panel-chat's `AutomationView`: the
  header card above, the runs below keeping at least 55% of the pane; when the full card would leave
  them less (a laptop at 650 px, a phone on its side) the header is one row with **Controls**, which
  opens the card over the runs, and on a short pane the settings are one row you swipe and the message
  box starts at one line. The automation pane and a discussion's pane never grow taller than the
  screen; on a phone on its side they take the whole screen under the app bar. The Ask tab never scrolls around its thread at 650 px (its message box starts at two lines);
  on a phone on its side its header scrolls away with the page and the chat fills the screen.
- **Retry sends the same request.** Retry on "Talk about its latest run", and on a discussion's first
  message, asks the run the words were written for with the first attempt's request id (an attempt
  that reached the gateway is not forked twice). A successful send empties the message box only if it
  still holds those words.
- **Leaving a run keeps its questions.** In "Ask about this run", questions not sent, and a reply or
  refusal that arrives while you look at another run, come back when you open that run again (until
  another account signs in). On the Automations page, a message refused after you closed its
  discussion or left the page is shown there, once per message, with your words, **Open it** (the
  discussion reopens with them in the box) and **Dismiss**; it goes once the same words are sent. A
  message refused while you were still on its discussion or automation is not kept after you leave.
- **Each discussion forks the run it says.** The same words at another run fork that run, and a fork
  that answers after you closed its discussion never attaches to another one.
- **A folder opens in a dialog** ("Automation files", a run's files), so the automation's header
  keeps its size; a message not sent and a failed speaker show under the thread, in view even when
  the header is one row.

## [0.14.1] - 2026-12-09

- **The Automations page keeps up when the gateway is slow to answer.** When the gateway's
  capability read times out, the list and an open automation keep refreshing, so an open
  automation shows its run's real state instead of the state from the last read (such as
  "Run #N starting" long after the run moved on). The read is retried (after 5, 15, 30 and then
  every 60 seconds) and the page says "Could not read the gateway capabilities: … Trying again in
  N s."; **New automation** turns on once it answers. Only a gateway that reports the Automations
  API off stops the refresh.
- **"Sign in to a gateway to use automations." only when you are signed out.** Signed in, while
  the capability is being read, the page says "Checking whether this gateway offers automations…".
  The capability no longer waits for the runs listing, which can be slow on a large gateway.

## [0.14.0] - 2026-11-29

- **A stopped automation has a Restart button** (operator 2026-11-28: "a user MUST have a way to
  reactivate it"). In its header the notice says, on two lines, "This automation hit a problem and
  has not restarted by itself. You can restart it now." and the gateway's sentence about what happened
  ("It stopped on 7 Nov while starting run #38."), and carries a filled **Restart** (sends `automation.resume`; busy while sent; "Back on. Next run: …" once it is back; the
  gateway's own sentence if it refuses). Its card in the list shows **Restart** in place of the dimmed
  Run now, so it can be restarted without opening it. A paused automation with a reason shows **Edit**
  (at the Flow section when its flow is missing) or **Turn back on**; an archived one **Unarchive**.
  The raw error is under Details, "Technical details". The Active switch still works. The automations
  stub serves `failed_detail`, a fact-only `failed_reason` like the gateway's, and `stopAgain(id)`; the hermetic shots script walks both Restart paths
  and Details (`--only restart`).
- **An automation reads as a chat.** Its pane is two things: the kit's header card
  (`AutomationHeaderCard`: the title and its state, then the buttons on their own row, then the
  automation's settings as chips — Task, Flow, Schedule, Next run, Memory, Model, Tools, Results,
  Workspaces, Files; clicking one opens the Edit dialog at that section; on a phone the chips are one
  row you swipe) and panel-chat's `AutomationChat` under it: each run is a message with its task
  (stamped when it fired; never the "[Trigger …]" line) and the answer (stamped when it finished, with
  the speaker, copy and files of any chat). The thread opens at the first unseen answer ("New" in its
  footer), else at the newest run. A run in progress is the card's working state with its live line; a
  failed run the card's error level; a question or approval the chat's own panel. Under a task: "Run
  #33 · on schedule" and Context; under an answer: where it was sent (one line, from
  `GET /runs/{id}/after`) and the message that was sent when it differs from the answer. Earlier runs
  load from the thread's "Earlier runs (N more)" or by scrolling to the top. "Talk about its latest
  run" at the bottom opens a discussion of it. No longer drawn: the per-run frame (run line, status
  badge, Run details with the ledger buttons, "Discuss this run"), the unseen block above the runs,
  the "After the run" section, and the "what arrived" card above a feed or mail run's task (its words
  are in the run's Context). On a phone the automation pane keeps a screen's height so its header stays
  on top while the thread scrolls (the one inner scroll of the page). The stub serves each run's
  `task`; `scripts/automation_model_edit.shots.mjs` checks the pane (header card first, thread second,
  no run's words outside a message, no "[Trigger", no storage id, the title on one line, the chips one
  row on a phone, a chip opening its section). Every chat (discussions too) gets the shared thread's
  jump buttons ("Go to the beginning" / "Go to the latest") while you scroll. A run whose "where it
  was sent" cannot be read (a run the gateway no longer has) shows nothing there, never the raw error.
  Needs the UNPUBLISHED ui-kit 0.9.31 / panel-chat 0.9.16 packs of 2026-11-28.
- **One message, one header (automations v4).** The Automations page mounts panel-chat's
  `AutomationPanelWithMarkdown` instead of wiring the kit panel by hand: each run's trigger and answer
  ARE the shared chat card — the time inside the card (your zone), a speaker on the answer when the
  gateway has a voice output (the same voice props as a discussion's chat), copy, and the run's files
  as the card's chips (the PDF the run made, the file its trigger carried; never a storage id). A run
  in progress is the card's working state with its live line. "After the run" sits under each answer;
  the run line reads "Run #21 · run by hand" with the Context button on it. The header is the kit's
  one header: the buttons (Active · Run now or Stop · Edit · Details · Archive), the task, and a row of
  chips; the **Workspaces** fold above the title is gone — the Workspaces chip (the gateway's one-line
  summary) opens the chooser in the kit's modal, and **Details** is a button opening the inspection
  facts. The Context view is panel-chat's (`run_context.tsx` re-exports it under the old names). The
  list's disclosure header is the kit's fold header (`AfFoldToggle`). Needs the UNPUBLISHED ui-kit
  0.9.31 / panel-chat 0.9.16 packs of 2026-11-27 late. The stub serves a run's files (a named PDF, the
  trigger's attachment, three storage offloads), every occurrence's inputs, and the workspaces dry
  run; `scripts/automation_model_edit.shots.mjs` adds the `x-*` shots and checks (`--only x` for the
  v4 walk alone).

- **An automation's model can be changed in its Edit form.** An automation keeps the provider and model
  it was made with; when that model was later removed (operator 2026-11-27: `mlx /
  Jundot/Qwen3.8-27B-oQ4e-mtp`, deleted from disk), every run failed and the Edit form had no way to
  pick another one. The Edit form now has a **Model** section after Task (the kit's, ui-kit 0.9.31
  `modelPickerOptions`): the gateway's providers and models, and a warning when the gateway does not
  list the saved model. Only a real choice there is saved: the new provider and model go to the
  automation's target, at both places the run reads them, and nothing else changes; other edits
  leave the model alone. The read-only Details list the model too. One model
  transport per gateway connection (`automation_model_picker`), so the form does not re-read the
  gateway default on every render. The automations stub (`scripts/automations_stub_server.mjs`)
  answers the model discovery routes and, with `--model-pins`, lists one automation pinned to a model
  its provider no longer has, one with nothing pinned and one on a provider that lists no models; `scripts/automation_model_edit.shots.mjs`
  takes the screenshots against it (1440 px and 400 px) and checks the saved change.
- **Automations wave: failed automations, the live line, the shared Edit dialog.** Needs the
  UNPUBLISHED ui-kit 0.9.31 and panel-chat 0.9.16 (installed from local packs) and an AbstractGateway
  with the failed-automation change (`section: "failed"`, `failed_automations_count`, `failed_reason`,
  `flow_missing`, `current_occurrence.live`, `automation.resume` on a failed automation).
  - The list uses the kit's groups (`automationGroups`, `AutomationGroupFold`) instead of its own:
    the main list, then **Failed · N** (open until folded: folding it hides the failed automations),
    then **Paused · N** (folded until opened). Both folds are remembered across reloads through the
    kit's storage helper (app key `observer`). The status filter, the Archived switch and the
    "Automations N" disclosure are unchanged; a status filter draws its rows as one list.
  - A failed automation enables exactly what its `capabilities` list (Edit, Archive, Discuss, and the
    Active switch, off and enabled, which sends `automation.resume`); its panel says why it stopped
    (the kit's failed note).
  - The Edit form opens in the kit's dialog and offers **Choose per tool**: the page passes the
    gateway's tool catalog (`GET discovery/tools` through `normalizeToolCatalog`, read at sign-in;
    an unreadable catalog is logged and the two plain choices remain). The form no longer gets
    `availableTools`.
  - ONE refresh timer (`poll_automations`): the open automation is re-read every 3 s while it has a
    run in progress and the page is visible (`automationRefreshMs`), else the 30 s list poll; a read
    in flight is never doubled, and opening a running automation cuts a pending 30 s wait. The open
    automation's summary is now the detail route's (it alone carries the live line).
  - The automations stub gains `--failed-live` (a failed, a flow-missing, a running automation with
    60 past runs and a live line, an every-24-hours one; sections and counts; the tool catalog, the
    flow list and "After the run"); the screenshot script (`scripts/automation_model_edit.shots.mjs`,
    now into `untracked/automations-wave/shots`) walks the folds, the opening on the newest run, the
    refresh, "Load earlier runs", the Edit dialog and the saves.
  - **A run reads as its trigger, then its response, once** (operator 2026-11-27: "you seem to repeat the
    output"). A run that notified with its whole answer no longer shows the answer twice (the kit's
    `notifyShown`); a run that sent a different message shows it after its answer, as "The message that
    was sent". A run in progress is said once, in the panel (the live line, no "Running…" under it) and in
    its list row ("Run #61 running", no "#61 running" beside it).
  - **Context of a run.** Each run has one **Context** button (the kit's `onOpenContext`; it replaces "What
    the agent received"). It opens what the run was given, in the kit's dialog (a full-screen sheet on a
    phone), read from the occurrence's own run when it opens: `GET runs/{id}/input_data` (the earlier runs
    carried in: `context.messages` stamped `session_turn`; instructions: `system`, `context.task`; the
    model and tools) and `GET runs/{id}` (the window's receipt, `session_history`). Top to bottom: one line
    — "Builds on earlier runs: 72 earlier messages carried in, 90,992 of 100,000 tokens." (the receipt's
    numbers, never counted here) or "This run starts fresh: no earlier runs were carried in."; the
    instructions beyond the task, folded; the earlier runs, oldest first, each folded to who said it and its
    first line; this run's message as the agent received it; folded Details (model, tools) and Raw inputs.
    `run_context.tsx` (`run_context_view` is pure). The stub serves `runs/{id}/input_data` and `runs/{id}`
    for a run that builds on 12 earlier messages (a new "Evolution of AI" automation, `CONTEXT_ID`) and for
    one that starts fresh; the screenshot script adds `w-context-*`.

## [0.13.1] - 2026-11-14

- Shared chat replies show confirmed question-resolution badges, keep private titles hidden and
  show working dots while waiting for the first words. Uses panel-chat 0.9.14.

## [0.13.0] - 2026-11-10

### Changed (relock)

- Relocked on the published kit: `@abstractframework/ui-kit` ^0.9.28 and `@abstractframework/panel-chat` ^0.9.12 from npm.

On AbstractUIC 0.10.19 (`@abstractframework/ui-kit` ^0.9.27, floor raised from ^0.9.18, and
`@abstractframework/panel-chat` ^0.9.11, from ^0.8.2). Works with the same gateways as 0.12.4; the Entities strip's
one small read per entity still needs AbstractGateway 0.21.0.

### Changed

- **The Board, redesigned** (operator 2026-11-07: "a lot of empty space and then very narrow cards and very tall at
  the same time: unreadable, uninformative, unactionable"). Lanes fill the width (flex columns that share the row;
  five fit from 1440 px, they stack on a phone); an empty lane is its header alone (a narrow rail, a one-line chip
  on a phone). Cards are short: the whole title (two lines, one in Compact) with an explicit "…" only beyond, a
  status pill only when it says more than the lane, one why-now block, and one foot row with the facts (what ran,
  age, tokens, tool calls, artifacts, when) and ONE primary action — Approve / Reject, Review & answer, Resume,
  Cancel task, Run now or Resume schedule. Every other move (Open the run, Open in Code, Pause…, Cancel, Stop one
  subrun, Copy run id, About) is behind one ⋯ menu. A straight task chain reads as one line ("basic-agent ›
  node-2") and its ask is said once. In Done, runs alike in a row are one row "×N" with the group's own facts
  (how many, which numbers, latest and first) that opens them, twenty at a time — judged only on facts present
  from the first paint (an automation's title, the row's status and error), never on a title read later, so the
  lane never regroups as you scroll; a failure says why, whole, from the run record when the listing has no
  reason, and failures with different reasons never share a row; "completed in 3s" no longer repeats the pill.
  "Read the whole answer / request" shows the whole text (no 4,000-character cap) and each tool call's arguments
  as recorded. Entities are one row of the kit's compact entity cards at their own height (no stretching);
  hovering or focusing one opens the full card beside it; "Show all" wraps the row. Needs you and Working take
  twice the spare width when they hold cards. A **Compact** chip next to the Sessions filter tightens the cards and is remembered per
  browser. Durations on cards are in words.
- **Entity cards in the strip keep one height.** An entity's one trouble ("Its own time stopped after repeated
  failures") is a small warning mark on its "now" line, with the sentence in the mark's tooltip; the full card that
  opens beside it shows the sentence whole.
- **The Entities strip folds to its head**: **Hide** / **Show** next to "Open the entity app", open by default and
  remembered per browser.
- **A long automation fact stays inside its card**: the foot's facts wrap within the card at any lane width.
- **A failed request is named whole.** A listing the gateway refuses reads, for example, "list_runs failed: GET
  /api/gateway/runs?limit=200&session_kind=automation,occurrence → HTTP 400: …": the whole request with its query
  decoded, the HTTP status and the gateway's answer as sent; a request that times out names it whole too. The
  Board's connection notice keeps the message whole, folded to one line with "…" to read the rest.
- **From the shared kit** (panel-chat 0.9): messages use the framework's shared compact look. In Automations →
  Discuss, the tool permission card offers **Deny** and **Allow**, and Allow answers the request shown ("Allow covers
  this request only."); a reply that kept something (a diary entry, a lesson, an interest) shows it as a badge under
  its words when the runtime serves those notices.

### Added

- **Pause…** a running run from its card's ⋯ menu: it asks first, with an optional reason, and sends the same run
  control as the run page's Pause dialog.

## [0.12.4] - 2026-11-07

On AbstractUIC 0.10.5 (`@abstractframework/ui-kit` ^0.9.18, floor raised from ^0.9.17). The Sessions row appears
when the gateway offers the session `kind` filter; a gateway that does not shows every run, as before, with no chips.

### Added

- **Every session the gateway has, with a Sessions filter** (operator 2026-11-07: "Observer is for technical users, so
  we absolutely need to show anything running on the gateway. However be smart, we should have simple filters").
  When the gateway advertises the `kind` filter, a **Sessions** row (kit filter chips: All, Conversations,
  Automations, Notes and any other kind the gateway reports) asks the gateway for each choice's own sessions
  (`kind=all`, `kind=<kind>`, with its `session_kind` filter for Conversations and Automations), so Docs assistant
  chats and AbstractNote's sessions are listed and a busy background automation never crowds the conversations out
  of the newest 200. No counts (the gateway returns no per-kind total). A gateway without kinds is asked nothing new
  and shows no chips.

- **A chip that is no longer offered falls back to All everywhere**: after switching to a gateway without that kind
  (or without its filter), the sweep asks for every session again, matching the row that shows All.

### Changed

- **A calmer, more readable Board** (operator 2026-11-07: "the overall design is fairly ugly"). Lane names in
  sentence case; quiet lanes with the depth on the cards; a card title gets the whole card width (the status pill
  sits under it, never cutting a word in two; "scheduled" is not repeated in the Scheduled lane); an untitled card is named by its workflow's own name ("AbstractAssistant
  Orchestrator", never its id); metrics in words ("took 24 minutes · 99,921 tokens · 11 tool calls · 6 minutes ago", no "tk", zero
  counts left to the (i)); automation facts in words ("next in 1 hour 12 minutes"); "Starts fresh each run" instead
  of "independent context"; a finished card no longer repeats its pill ("failed") as its sentence, and shows the
  error instead when there is one; the entities head reads "Entities 12 of 17" with one link.
- **Entity cards read as a person's card** (from the kit's `EntityCard` in ui-kit 0.9.18): the normal reading font
  instead of code-style text, the portrait, name and now line on a faint wash of the entity's colour, separated from
  the rest by a thin line. Same information, same words. The Entities strip keeps one height while the cards load
  and after they arrive (its reserved height follows the new card: 227 px instead of 214 px).

## [0.12.3] - 2026-11-07

On AbstractUIC 0.10.4 (`@abstractframework/ui-kit` ^0.9.17, floor raised from ^0.9.15, for its shared entity card).
Best with AbstractGateway 0.21.0, which serves the small per-entity read the card is made from; older gateways still
work (see below).

### Changed

- **The Board's Entities strip uses the shared entity card**, the same card the entity app shows. Each entity has
  one card: its look and name, what it is doing now and for how long ("Resting · for 48 minutes", "In a visit · busy
  now · for 12 minutes", "Stopped · for 4 days"), a warning when its own time stopped after repeated failures, what
  it is into lately, and its last moment ("A visit ended · 1 hour ago"). The card's head opens the entity in the
  entity app, in a new tab.
- **Gone from the strip:** the token count ("4.2M tk"), the coloured phase chip, the "idle · 2.3d ago" line, and the
  "78 questions · 29 problems · 33 lessons · night: 48 signals" pill under each tile with the list it opened
  (including opening diary entries from it), and the hover panel on the look (design, colour, voice). On gateways
  before 0.21.0 the card cannot say for how long an entity has been in its state.
- **One small read per entity.** With AbstractGateway 0.21.0 each card is filled by one read of about 2 KB every 30
  seconds, at most three at a time, instead of a busy-or-idle read plus a much larger details read. The look comes
  with it: no separate read of each entity's identity any more.
- **Nothing goes blank when a read fails.** A card whose newer details cannot be read keeps the older ones and says
  "Details from 12 minutes ago; newer ones could not be read"; a card that was never read says "Details unavailable
  right now" (the reason shows on hover). If the list of entities cannot be read again, the cards stay and a short
  line says when they were read.

### Kept

- With a gateway older than 0.21.0, the strip reads what it read in 0.12.2 (busy or idle every 30 seconds, the
  larger details every 5 minutes or when the entity changes state) and shows it in the same card.
- What the strip remembers still belongs to the gateway and account you are signed in with, and the strip still
  pauses while the gateway asks Observer to slow down, then resumes on its own.

## [0.12.2] - 2026-11-07

Works with the same gateways as 0.12.1; no gateway change needed.

### Fixed

- **The Board's Entities strip shows up at once.** It used to show grey placeholders until every entity's details
  had arrived, which took several seconds when one entity has a long history. Now each tile appears as soon as the
  list of entities arrives (its name, look and state), and fills in on its own when its details arrive; a tile still
  waiting keeps its place, so nothing on the page moves.
- **Less downloading every 30 seconds.** The strip still checks every 30 seconds whether each entity is busy or idle,
  but the larger details (age, last moment, open questions and problems, lessons, night signals) are kept and read
  again only every 5 minutes, or at the next check (within 30 seconds) when the entity changes state. At most three
  are read at a time, so the rest of the Board is never kept waiting. With a gateway that cannot say whether an
  entity is busy, the details are still read every 30 seconds, since busy or idle is then worked out from them.
- **Nothing goes blank when a read fails.** If the list of entities cannot be read again, the tiles stay and a short
  line says when they were last read. If "busy or idle" cannot be read, the tile keeps the last answer. If an
  entity's details cannot be read again, the tile keeps them and says how old they are ("as of 12m ago"); if they
  were never read, it says "details unavailable right now" (the reason shows on hover). Each is tried again 30
  seconds later.
- What the strip remembers belongs to the gateway and account you are signed in with: signing in as someone else
  starts the strip afresh.
- When the gateway asks Observer to slow down (too many requests), the Entities strip pauses as before and now
  resumes on its own afterwards; it used to stay frozen until you reconnected.

## [0.12.1] - 2026-11-07

On AbstractUIC 0.10.2 (`@abstractframework/ui-kit` ^0.9.15, `@abstractframework/panel-chat` ^0.8.2; floors raised
from ui-kit ^0.9.14 / panel-chat ^0.7.0). No change of its own beyond the kit's voice fix; works with the same
gateways as 0.12.0.

### Fixed

- **When the browser keeps the page's sound paused** (for example in a tab you have not clicked yet), the Read aloud
  and Speak buttons offer Play instead of claiming the reply is playing in silence, and Observer says "Audio playback
  is paused by the browser. Press Play to try again." Play then resumes the same audio instead of preparing the reply
  again.

### Changed

- Read aloud decides which replies to speak with the shared rule from `@abstractframework/panel-chat` (only replies
  produced while the conversation is open), instead of a copy of it kept in this app. Behaviour is unchanged.

## [0.12.0] - 2026-11-04

On `@abstractframework/ui-kit` ^0.9.14 (was ^0.9.12): provider names shown as text badges until each owner approves its logo,
and avatars that look at you with their eyes only. `@abstractframework/panel-chat` stays ^0.7.0.
Needs AbstractGateway 0.20.0 for the digital identity routes, the active-first order and the Paused section; with an
older gateway the tiles and the list are drawn as before and the agent page's track-record line shows the gateway's refusal.

### Added

- **Entities on the Board wear their look** (framework ADR 0052): each entity tile draws the design and colour its
  identity names, from the gateway's record at that revision; hovering it names the design, the colour and the voice.
  Each identity is read once while the page is open. When the look cannot be read, the tile shows the gateway's
  sentence in full under the name and draws nothing in its place; an entity without an identity keeps its tile as before.
- **The agent page says how the conversation has gone**, under the state: "2 runs · 2 succeeded · 0 failed · trust 0.67
  over 2 outcomes (2 of 2 finished; trust starts in the middle and moves with each outcome)", then "A success here only
  means the task finished: nobody has judged the quality of the work yet." (the Entity app's words), or "No experience
  yet". Read when the page opens, never on its poll.

### Changed

- **Automations open on the active ones; the paused ones fold under "Paused".** The list draws the
  gateway's order (active ones first, most recent activity first) and keeps the paused ones in a
  "Paused · N" section that opens on a click (framework ADR 0048). With a status filter, or with a
  gateway that does not serve sections (0.19.0 and earlier), the list is drawn as before.

## [0.11.0] - 2026-11-02

On AbstractUIC 0.9.0 (`@abstractframework/ui-kit` ^0.9.12, `@abstractframework/panel-chat` ^0.7.0,
`@abstractframework/app-server` ^0.1.13; floors raised from ui-kit ^0.9.5 / panel-chat ^0.6.4).

### Changed

- **The run chat and the automation discussion use the shared rounded multiline composer** from
  `@abstractframework/panel-chat` 0.7.0. The dictation microphone and the Stop-spoken-reply button sit on the right,
  beside Send, as 44 px round icon buttons; in the discussion the run's Stop follows them. Keyboard rules are
  unchanged.
- **One account widget in the top bar** (ui-kit 0.9.6): your identity menu and the gateway connection status are one
  control, the same in every AbstractFramework app, next to the kit's Docs assistant, Appearance and About.
- **The Docs assistant drawer opens under the top bar** on its own (the kit measures the bar's height), so the bar
  stays reachable while it is open. Its footer reads "Powered by AbstractObserver’s documentation."

### Fixed

- **The waiting card reads as words** (ADR 0043, backlog 0006). It said "waiting · user · wait_key:
  tool_approval:dac02daa-…", the reason code and the raw key. It now says "Waiting for your approval of 4 tools since
  7h 22m", "Waiting for your answer", "Waiting for a child run to finish", and so on. An automation's tool wait adds:
  "This automation asks before these tools. To let it run unattended, set them to Auto in the automation's Tools."
  Runs that already wait are told where that is decided; nothing approves them for you.
- **Approval calls read in words** (backlog 0007). The run page's approval panel, the System page's waiting run and
  Mission Control's request glimpse listed each call as its tool name with its JSON (`fetch_url { "url": … }`). They
  now read "Fetch the page example.org/news", "Search the web for AI news", one line per call; the exact arguments
  stay behind **Exact arguments**.
- **The state lines name the tools in words** (backlog 0008). A run waiting on an approval said "needs your approval:
  web_search, send_email". It now says "needs your approval for a web search and an email" in the run lists, and
  "needs approval for 2 web searches and a page fetch" on Mission Control's cards.
- **Tool results in "Recent session turns" read in words** (backlog 0009). The approval dialog printed earlier tool
  results as raw JSON. A tool turn now reads "Tool result: Web search returned 10 results", followed by the first
  titles, with the payload behind **Exact result**.
- **Read aloud no longer speaks existing messages** when you open a run chat or an automation discussion: a reply is
  spoken by itself only when it was produced while the conversation is open.
- **A voice change never resumes a paused reply in the old voice**: after you pick another voice, the paused reply
  is spoken again with the new one.

## [0.10.3] - 2026-10-28

On AbstractUIC 0.8.4 (`@abstractframework/ui-kit` ^0.9.5, `@abstractframework/panel-chat` ^0.6.4, `@abstractframework/app-server` ^0.1.13).

### Fixed

- From the kit (AbstractUIC backlog 0064, the message footer spec): in the run chat (`ChatThread`) and an automation's discussion (`WorkflowChat`), a message's stamp carries the date when it is not from today ("Yesterday · 10:52 PM", "Oct 21 · 10:52 PM"; the full date on hover), and a reply with no text keeps its speaker, disabled with the reason. In the discussion, a reply still being written keeps its speaker (disabled until it is finished) and the "files changed" chip opens the same structured detail as the tokens, tools and time chips.

## [0.10.2] - 2026-10-28

On AbstractUIC 0.8.3 (`@abstractframework/ui-kit` ^0.9.5, `@abstractframework/panel-chat` ^0.6.3, `@abstractframework/app-server` ^0.1.13).

### Fixed

- After the run: "Nothing to notify: the run did not reach a Notify me step." (was "this flow has no Notify me step"): AbstractGateway 0.17.1 answers `quiet_reason: "no notify"` both when the flow has no Notify me step and when the run did not reach it (AbstractGateway backlog 0956).
- From the kit: a reply's speaker and copy buttons are always visible (they appeared only on hover); the speaker shows a spinner only while the first audio is generated, then Pause, and Play when paused; Settings → Voice → Engines names the chosen voice instead of its id (a cloned voice read "… · 250b665e…"); the speech model list shows each model once; under a cloned voice, a line names the model it is always spoken with.

## [0.10.1] - 2026-10-28

On AbstractUIC 0.8.2 (`@abstractframework/ui-kit` ^0.9.4, `@abstractframework/panel-chat` ^0.6.2, `@abstractframework/app-server` ^0.1.13).

### Fixed

- A discussion reopened from the replay view shows every turn again (0.10.0 showed only the last one): panel-chat 0.6.2 reads the earlier turns' views (AbstractUIC backlog 0058).
- From the kit: the tool approval card makes "Allow once" its primary and keeps one visible scope line (the full sentences behind "What the broader choices allow"); a gateway that does not answer reads "Gateway … did not answer" instead of "Session rejected — sign in again"; "Create a voice" and "Manage voices" are styled; the voice picker lists each Qwen3-TTS voice once; one duration format in the chat, and a tool time that includes an approval wait says so; tool-row badges and the model picker's "Custom" are no longer cut.
- README: the pinned-version example names the current release (it still said 0.5.0).

## [0.10.0] - 2026-10-28

Built on `@abstractframework/panel-chat` ^0.6.0 (AbstractUIC 0.8.0; floor raised from ^0.5.0).

### Changed

- **The automation discussion renders the gateway's replay view.** Discuss's chat now reads the conversation from
  AbstractGateway's replay view (`GET /api/gateway/runs/{id}/view` and `/view/stream`, gateway 0.17.0): one read and one
  stream instead of the history bundle, every run's ledger pages and streams, and a `GET /runs/{id}` every 2 s. The
  question or approval shown is the run tree's (a sub-agent's included), answered with the view's own resume command.
  Live reply text still streams from the ledger. A line under the chat says where the conversation comes from
  ("Live view from the gateway (replay view)"); against a gateway older than 0.17.0 the chat keeps rebuilding the run
  in the browser and says so ("Rebuilt in this client from the run ledger: …"). `observer_workflow_transport` adds
  `replayView` over the connection's `fetch_gateway` (same base URL and credentials).

## [0.9.0] - 2026-10-28

Built on `@abstractframework/ui-kit` ^0.9.2 and `@abstractframework/panel-chat` ^0.5.0 (AbstractUIC 0.7.2; this release raises the floors from ui-kit ^0.8.9 / panel-chat ^0.4.1). The features below need ui-kit 0.8.8 or later (`triggerWords`, the connections and mailboxes client calls, the panel's `occurrenceEvents` / `workflowName` / `triggerConnections` / `mailboxes`).

### Changed

- **After the run, under each run's answer** (framework ADR-0041 "No hidden effects after a flow"; AbstractGateway `GET /api/gateway/runs/{run_id}/after`). Each finished run of an automation shows what arrived ("4 new emails: “O” from … and 3 more"), the note its On Flow End recorded, the alert it raised and where it came from (Notify me, an older flow's notify, a failure, an approval waiting for you on one of its steps) and each delivery: channel, route (push notification, shown by the app, email, listed in the console), device and time, or why it was not delivered; when nothing rang, why ("Nothing to notify: the title was empty."). A spinner until the gateway answered, the reason and Retry only after 3 tries failed (ADR-0039); read again for a few seconds while deliveries are recorded. The page renders the kit's `AutomationPanel` with panel-chat's renderers and adds the section after the answer turn (`ObserverAutomationPanel`): no ui-kit change. Requires an AbstractGateway with the route; against an older one the section says it could not read it, with Retry. Docs: `docs/automations.md` → "After the run".
- **New automation uses the flow's own settings**. When the chosen flow publishes automation defaults (`/bundles/{id}` → `automation_defaults`), Automate preselects **Use the flow's trigger: When Release notes has a new item** (the connection's name, the mailbox's address, or the schedule's sentence from the gateway's preview in the account's zone), takes Context and its budget, the title and the inputs from the defaults (what was already typed is kept), and creates with that trigger. **Other trigger…** keeps the schedule kinds and adds **When something arrives** — your mailboxes by address and your feeds and webhooks by name (`GET /triggers/connections`, `GET /me/email/accounts`), never an id — and **By hand**. The raw **Event object {…}** input is no longer shown or sent in Automate mode: the trigger fills `event`.
- **Triggers in words everywhere**. The Automations list, the automation's panel, the Board's automation cards and (i), the state line and the agent page read a trigger as a person set it up: the schedule's sentence, **By hand**, **When mail arrives in me@example.org**, **When Release notes has a new item**, **When CI hook is called** — never `feed.item@1` (the kit's `triggerWords` with your feeds, webhooks and mailboxes, read once signed in). An automation fed by what arrives is no longer "SCHEDULED · no next run": its card reads **listening · last: today 15:13** with a **listening** pill, its list row **runs when something new arrives · last: today 15:13**, its next run **when something new arrives**. The mail trigger is recognised by its id (`email.received`), and the gateway's served `schedule_rule_text` is used for schedules only (it serves the source id for the others).
- **What arrived, above each run's task**. For an automation fed by mail, a feed or a webhook, the Automations page reads each run's `input_data.event` once (`GET /runs/{id}/input_data`) and the run shows a card **Release notes · 1 new item: “Release 0.13” · 15:13** above its task; the run's meta line reads **Run #1 · something arrived · today 15:13**; when the run's text is the runtime's framing of the task, the turn shows the task alone and the raw text — the `[Trigger …]` header, the framed events, their JSON — sits behind **What the agent received**. Schedules and by-hand runs are never read.
- **No jargon in the person's view**. The empty list says **No automations yet. Make one in Flow, or press New automation.**; the empty detail **Select an automation to read its runs, change it, or talk about a result.** The automation's header names the flow (**Flow: Release digest**, from the gateway's list) instead of `Release-digest@0.0.0:4dee0431`, offers **Browse its files** instead of the folder path, and drops the revision; all three are under **Details**. The cards no longer print the workspace policy; the open automation folds it under **Workspaces**. **run #1** replaces "occurrence #1" (Board, agent page, run chips, "next run at"); **conversation** replaces "session" (Context help, the discussion's intro and notice — which no longer prints paths); **flow** replaces "workflow" in Launch (**Choose a flow**, **Choose a flow above to set its inputs.**, the mode help).
- **New automation lists flows that run by themselves**. A flow made in AbstractFlow with its own trigger declares no interface; the picker now lists it from its automation settings on `/bundles` as **Python digest · When Python news has a new item**, and picking it preselects **Use the flow's trigger**. The Edit form's picker names flows the same way.
- **Edit and Board without ids**: the Edit form's **Flow** shows the flow's name, the workspace chooser is folded under **Workspaces** while editing too, a run of a titled automation reads **run #1** on the Board (no `Python-digest 0.0.0`), **Details** carries no revision on its title, and the Edit hint no longer says "never fires past ticks".
- **Run card**: no empty Trigger bubble, the answer's time reads like the run's ("today 17:29"), a console test reads **Test event** (ui-kit 0.8.8); the list's title **Automations** is never cut (the status filter gives way).
- **New automation form in plain words**: no "Incomplete email trigger." before anything is typed (the gateway's sentence shows once there is one); no "fetch_url, browser_probe", "(UTC; empty = now)", "Stop at (UTC)", "Use Context input" or "Workflow bundles" — **First run** / **Stop on** are typed in the browser's clock (stored as UTC, as before), the mail hint says "Tools that open links always ask for your approval first", and the .flow upload/reload stays in Run once (**Flow files**); a feed or webhook whose last read failed is flagged "— not working" and, once chosen, says why (as AbstractFlow does).
- **The gateway's words first**: the list, the panel, the Board and the agent page read the summary's served `trigger_text` when the gateway sends it (our own words are the fallback); the picker also lists entrypoints the gateway marks `triggerable` ("Runs by itself" when the row carries no trigger).

## [0.8.0] - 2026-10-16

Requires AbstractGateway 0.15.0 (`GET /runs` coalesced per plane + query; `/host/runs` titles and waits) over AbstractRuntime 0.10.1 (the active-run index), and `@abstractframework/ui-kit` 0.8.7.

### Added

- **Board redesigned around the blocker, not the status word** (backlog 0003 "observe agents, not cards", wave 1). Five lanes: **Needs you** (inline Approve/Reject/Answer, and **Resume** for a paused run), **Working**, **Waiting on…**, **Scheduled**, **Done**. Every card reads title first (the automation's title, else the run's task excerpt from `GET /runs/{id}/input_data`, else the workflow id marked *untitled*), then the subject line (automation · occurrence #n · workflow, or session · workflow), then a **state sentence with its object and actor**: "needs your approval: send_email · 23m · you", "running subrun react loop · llm_call open 38m", "waiting for subrun X: asks a question", "sleeps until 02:00 UTC (in 1h 12m) · clock", "waiting for event inbox.message · external", "waiting, reason unknown (key) · inspect". A parent parked on its own running child reads **running** — the gateway's own reading of an occurrence — and inherits the child's open step and staleness; a running run always shows its last ledger touch and gets a **no progress** mark past the threshold you pick in the board header (5m / 15m / 1h, remembered per viewer). Automation controllers are the automation's own **Scheduled** card: next run, last run, number of turns, cadence and context mode. The **(i)** popover carries the full task, workflow, cadence, context mode, tools, model/provider, iterations, tool-approval policy, notify channels and workspace, **Name it** (an inline rename through `PATCH /automations/{id}` with the revision the board read) and **Open automation**. Run ids never print; ⧉ copies them.
- **Observe → Agent**, the view a board card opens on: the header (title, subject, state sentence, the one action it calls for, copy id), **Can do** (model/provider, tools, tool policy, workspace access — the automation's policy tagged as such), **Inputs → Outputs** as AbstractFlow's pins with their live values (start pins from the flow with `input_data`, end pins with the run's `output`; "not provided" and flow defaults said; a pin-less end node renders as one untyped output), **Context** (the history window replayed vs dropped, the token gauge against the run's limit, flow warnings), **Run tree** (controller → occurrence → children, each with its own sentence), **Spend** (tree-inclusive, labelled so) and **Ask**. The flow comes from `GET /bundles/{b@v}/flows/{f}`; the session's rows are re-listed when the subject moves and once a minute.
- **Agent profile** (Observe → Agent, operator 2026-10-14 11:13): "Can do" became a profile in five groups — **Who** (workflow, subject, role, model · provider, system prompt, the task), **Access** (tools it may call vs tools it did call, with counts and "called outside the declared list"; tool approval; untrusted-input tools; email recipients; workspace mode, root, allowed and ignored paths), **Does** (the state sentence, LLM/tool/subrun counts, delegated subruns, the outcome), **How long** (started, finished, duration, iterations used of max, token limit, cadence · next run · count, retry policy) and **After** (notify channels, context mode and growth, next occurrence or why none). Every row names its source — **used** (the ledger), **run** (the inputs), **flow default**, **automation** — and absent facts say why ("not on this wire", "not provided, no default").
- **No "…" anywhere on the Agent view** (operator 2026-10-14 11:11): every value — provided, flow default, output, "also sent" — renders through one value component: short scalars inline, long strings collapsed by size with **show all (N chars)** / **show less**, arrays and objects as a complete key/item list with the full JSON behind a disclosure. Every field has a **copy** button on hover or focus (the full raw value; JSON pretty-printed), as cards and messages do.
- **Flow tab** (operator 2026-10-14 11:15): a run-state banner (**ongoing** with the state sentence and "at <node>", or **finished** with the sentence and "N nodes visited in D"), AbstractFlow's run-status vocabulary on every node (running ring and pulse, waiting dashed ring, failed ring, done check; one **here** chip on the current node), a facts panel on hover or keyboard focus (visits, first/last, time in steps, the LLM line, the tools table, waits, subruns, the last result and error) with **Copy facts (JSON)**, **Copy records (JSONL)** and **Copy context** (the exact messages of the last LLM call), and a toolbar **Copy run state** that hands an AI one JSON document: where the run is and why.
- **No duplicate blockers** (operator 2026-10-15): a parent run that waits on a subrun which itself needs you is blocked by nothing else, so it no longer gets its own card in Waiting on…; the Needs-you card says **blocks <parent>** (a link) and, when the child's own name is a generated id, takes the nearest titled ancestor's title with "subrun · <workflow>" as its secondary line. Waiting on… now holds only runs blocked by something other than you.
- **Cancel all in a lane** (operator 2026-10-16): the heads of **Needs you**, **Working** and **Waiting on…** carry a cancel icon right after the title when the lane has cards and the host wired cancel; it asks in a band under the lane head (**Cancel all 53 runs in Needs you and the 36 tasks they belong to? Everything working under those tasks stops too; automation schedules are not touched. Cancel all / Keep**, never squeezed into the head's row), then cancels through the host's batch handler with a live count (**cancelling 3 / 36 · 1 refused**) and a receipt (**cancel asked for 35 tasks · 1 refused**). Scheduled (pause is its verb) and Done have none.
- **Task cards** (operator 2026-10-16 01:31: "we should be handling sessions (runs)… see their subsessions… see the parent… be able to cancel either"; design adversary GO, `untracked/redesign/TREE-CARD-adversary.md`). A board card is now one TASK — a parent-less run, an automation occurrence, or a child whose parent the listing lacks — in the lane of its deepest live blocker (an asking or stuck subrun → Needs you, a working subrun → Working, else the root's own wait). Inside: the task text as title, then the CHAIN root → leaf, one row per live run with its own words (**waits for ↓** above a live child, else its state sentence), a name that opens that run and, on every subrun row, a ✕ that stops that subrun only and says what follows (**Stop this subrun only: its parent continues and may delegate again**); then one ask block per asking subrun (**builder asks since …**, the request, Approve / Reject / Review & answer), or, when a row is stuck, the attention block: the stuck run's name (it opens that run), **stuck since <when> (<age>)**, the situation in a sentence built from the facts (**Its subrun builder was cancelled 1h 43m ago and this run was not resumed.**), then **Cancel task** and **Open the run →**; the card's status word says **stuck**. The footer's ✕ cancels the task. Children never get a card of their own, so "blocks <parent>" is gone; the Needs-you count counts tasks and its tooltip says **N tasks · M asks**; cancel-all counts tasks. Scheduled and Done cards are unchanged.
- **Readable names on the task card** (operator 2026-10-16 02:36: "multiagent-coding 0.0.13 waits for ↓ └ multiagent-coding 0.0.13 … absolutely not readable; at least use the label of the step"). A run now reads by its FLOW ("multiagent-coder", "multiagent-coding"), a generated subworkflow by the NODE it was spawned from ("builder", "scout_code"), the whole id on hover; a parked parent says which step waits (**waits at build ↓**), and a stuck run names its subrun by that step (**stuck: subrun builder was cancelled 1h 43m ago, this run was not resumed**); a lone stuck run (no chain) gets the same attention block in place of the ask actions. Hovering a card's title opens the task's full text in the elevated panel (the shared markdown renderer), never a native tooltip.
- **A Cancel cancels the task, not one run** (operator 2026-10-16 01:04, "there are still 10 items?"): the gateway runner cascades a cancel DOWN (root + every descendant at apply time) but nothing cascades UP — a child cancelled on its own hands its parent `{success: false, cancelled: true}` and the parent proceeds; a multi-agent parent delegates again and asks again (5 of the 10 cards that came back were children born within minutes of the wave, the other 5 were folded parents that resumed and asked again). Every Cancel on the board (a card's ✕, the (i) panel's, a lane's cancel-all) now sends ONE cancel per task root — the topmost parent below an automation controller — and lets the runner take the subtree down; the confirm says so: **Cancel this task? Its parents and everything working under them stop too**.
- **Board actions on one line** (operator 2026-10-15): Open in Code and Cancel are kit icon buttons on the footer row of EVERY ongoing card (Needs you, Working, Waiting on…), next to copy and (i); a Needs-you card's act zone keeps its one primary move.
- **Board polish** (operator 2026-10-14 11:33–11:41): lanes are always open (the fold chevron is gone) and their counts are readable pills; copy affordances appear only on hover or focus and are legible when they do; a Needs-you card reads **asks since Mar 29, 19:47 (198d 17h)** (or **needs approval for web_search since …**, **paused since …**) with the request quoted under it, names the person when the wire names one and nobody otherwise, and offers **Review & answer**, **Open in Code** (deep link `#session=…&run=…` into the AbstractCode web app when the gateway's app registry says it is installed and running; greyed out with an install hint otherwise) and **Cancel** with an inline two-step confirm; plain-run cards no longer print "session"; automation cards carry a trigger chip (**every 24h** / **on email** / **manual**) instead of "clock"; the (i) panel is a sectioned grid (Run · Spend · Where, or Automation · Schedule · Policy · After · Where) with ids in monospace, sources as tags, long text collapsed by size, copy on every row and the actions at the bottom; Done cards show the outcome glimpse and **24m · 99,921 tk · 11 tools · 3 artifacts** (answer and artifact count fetched once per terminal run).
- **Titles come back**: the cached brief of a run (its title and excerpt) is keyed anew, so a title that was once cached empty is fetched again instead of reading **untitled** for good.
- `src/ui/state_line.ts`: one vocabulary for what a run is doing (sentence, lane, subject, title order, pill word, automation brief and pulse folds), shared by the board and the Agent view and tested per wait kind × lane.

### Changed

- Board: hovering (or clicking) a card's answer or request glimpse opens the FULL text beside the card in an elevated panel — a header (Answer / Request, whose card, words · chars, copy, close), a reading-measure body rendered with the shared markdown renderer (panel-chat `Markdown`: headings, lists, quotes, code, tables at the board's type scale), and an "Open the run" footer — never a native tooltip of raw markdown (operator 2026-10-15 21:44, 23:54). The glimpse itself is unchanged: three clamped lines. The (i) brief shares the same elevated shell (depth, hairline highlight, backdrop blur, a 140 ms entrance that respects reduced motion). The "data Ns old · Refresh" line is gone (21:48); the board polls by itself, and only a one-sentence notice shows when the gateway is unreachable or before the first poll.
- **Board layout rework** (operator 2026-10-15 20:41): the stats strip is gone (its counts live on the lanes); data age and Refresh sit on one slim line above the lanes and the "no progress after" select in the Working lane's head; every card is one vertical flow whose footer — the always-visible kit icon buttons (automation: open · run now · pause/resume · info; run: open in Code · cancel · info) — is the last child inside the card, so the (i) can no longer fall outside it; only the copy icon appears on hover; a Scheduled card's lines wrap instead of clipping; Done cards carry the outcome glimpse with their metrics on the footer. Cards are memoized: an unchanged poll re-renders 0 cards (was 114 for 57 cards), commit time ~2 ms (was ~8.5 ms).
- **Loading feedback everywhere** (operator 2026-10-15): one `LoadingState` (spinner + "Loading <what>…", `role=status`, still under reduced motion) shows wherever a page has asked the gateway and has nothing yet — the Automations list and detail, the Observe run navigator, the System Artifacts, Logs and Activity panes — instead of an empty list, a "0" or a "nothing here" that is not yet true.
- Automations page: a card's controls (Active, Run now, Edit, Discuss, Archive) sit on ONE line; the page frame's dark margins shrink (10 × 12 px instead of 16 × 18 twice) to give the panels the space back.

- **Launch is a modal, not a page** (operator 2026-10-14): **+ New automation** on the Automations page opens it in Automate mode, the header's **Launch** button in Run once mode, and `#launch` / `#launch/automate` deep links open it over whatever page is showing. The Launch entry leaves the sidebar; the form, its modes and its fields are unchanged and scroll inside the modal. Creating an automation closes the modal on the Automations page; starting a run lands on the run.
- The board's poll carries no metrics and no ledger folds: `status=running` + `status=waiting` every 5 s; terminal rows (with metrics) come from a 60 s **background** sweep that never delays the tick. Automation records, task excerpts, last-record pulses (only for runs older than a minute) and wait details are fetched lazily through one pool (3 in flight) and cached for the session across page switches. The Done lane says "loading…" until the first sweep lands.
- The wait modal no longer covers the Agent view when a waiting run opens from the board; the header's **Answer** leads to the Ledger view's controls.
- Listing rows keep `is_draft` and `pause_reason`.

### Fixed

- **"Fetch is aborted" banners inside a run** (operator 2026-10-16 01:59: "apparently there are some errors and I have no easy way to check it"; adversary `untracked/redesign/ABORT-AND-SPEED-adversary.md`). Those three banners were the app's own 30 s listing deadlines, worded by WebKit exactly like our own aborts and rendered among the run's steps. Every gateway request now goes through one helper that tells the two apart: a deadline is a **GatewayTimeout** ("GET /api/gateway/runs?status=running: no answer within 30 s — the gateway is busy"), our own abort (a newer request replaced this one, the view went away) is **Superseded** and is never reported. Real failures are coalesced into ONE connection notice ("Refresh runs failed: … · 02:01 ×2") beside the connection label and on the board's status line, cleared by the next success; the run's Ledger shows the run's steps only.
- **Run header counts failed steps** of every kind ("6 LLM calls · 199,088 tokens · 19 tool calls · 2 failed steps"); before, only tool failures were summed, so a failed LLM or subworkflow step was invisible there.
- **The board paints the last known rows at once** (operator 2026-10-16 02:01: "the observer is extremely slow to load"; measured: the two active listings cost 4–5 s with one run and an idle GPU, minutes under load, and a reload started from nothing). The runs poll keeps a persisted snapshot per gateway and account; a reload paints it immediately as **board as of 02:00:41 — refreshing…** and the first real poll replaces it. One listing that lands is applied even when the other fails (a notice, not a blank board), and the archived-roots scan is skipped when the gateway says there are no archived conversations.
- Board: a parent parked on a subrun that the listing no longer has read **waiting for a subrun to finish** and nothing more (operator 2026-10-16 01:31: "waiting on what? from what?"). The board now reads the wait detail of every such parent (it names the subrun) and looks the subrun up once: **waiting for subrun coding-agent 0.2.4 to finish** while it lives beyond the listing's cap, **subrun coding-agent 0.2.4 completed 12s ago · resuming** (Working) within the minute the runner's repair pass gets, and **stuck: subrun coding-agent 0.2.4 ended cancelled 3h ago and the gateway could not resume this run · 77d 17h** past it (or **stuck: subrun 028f89e5 no longer exists…** when the gateway answers 404) — a stuck run is a **Needs you** card with a **stuck** pill, sorted after today's asks, its parents folded in as "blocks", and Cancel task as its one move. The ✕ on every card now says what it reaches: **Cancel this task: this run, its parents below the automation, and everything working under them**.
- Board: a run whose flow the gateway can no longer name (`pin_ids: []`, the bundle version is gone) showed **untitled** with its prompt sitting in the response; the prompt titles the card again.
- Board: cancelling many runs was extremely slow (operator 2026-10-16 01:04: 53 cancels took 6 minutes while the gateway accepted each command in 41 ms) — every cancel fired three forced listing refreshes (each listing stats ~10,000 run files in the runner's own process), the commands queued behind ~160 listings, and the runner's apply latency rose from 0.03 s to 10 s. A batch cancel path (`on_cancel_runs`) now sends one command per task root, four at a time, with ONE refresh for the batch and one more 2.4 s later.
- Run view: an LLM call made on the runtime's defaults showed no provider or model on its card — they are named only in the request as sent (`result.metadata._provider_request`); `llm_detail` now reads them there.
- Run view: a long outcome expanded with **More** grew past the viewport with no way to scroll back to **Less** — the run panel clips and its Ledger page was not a scrolling child. The Ledger page (and the new Agent view) now scroll inside the run panel; the toolbar and tabs stay put.
- Board: the **Entities** strip landed after the lanes had painted and pushed them down (operator 2026-10-15). It is now in the page at first paint, one reserved height in every state (`.mc_entities_reserved`, `flex: none` so the column flex never squeezes it): shimmering tile placeholders under its head until the roster and cards land (as many as the roster says, once known), the tiles after, and a one-line **Entities — no entities** head when the gateway has none. Measured in Chromium: the strip's height and the lanes' top are the same before and after the data.
- Run view: a tool call that needed approval showed as **waiting**, forever, beside a second, completed copy of the same call. The runtime records an approved call's execution under a new step with the same idempotency key; the steps are now merged, so each call is one step with its real status (root backlog 1016 tracks reading step state from the runtime instead).

## [0.7.1] - 2026-10-15

Requires AbstractGateway with `schedule@2`, the served schedule fields and `POST /api/gateway/automations/schedule-preview` (round 16) and `@abstractframework/ui-kit` 0.8.7.

### Added

- Launch → Automate: calendar schedules. **When** offers **Repeat** (fixed UTC interval, as before), **Daily**, **Weekly** (day chips that show their state), **Monthly** (day 1–31 or the last day) at a time of day, and **Once at**; every schedule is written as `schedule@2`. For every schedule (Repeat with its bounds too) the line under **When** is the gateway's own sentence; for Daily, Weekly, Monthly and Once the time zone reads "in Europe/Paris (your account's time zone)" with **Change in preferences** (the console's Accounts). Switching kinds keeps the picked days. The Edit form edits a calendar rule, keeping its time zone and limits.

### Changed

- The Automations page shows the gateway's served next run (`next_run_local`, cut to "2026-10-09 08:00 Europe/Paris", plus the relative time to `next_run_at`) and every schedule's `schedule_rule_text`; the Observer no longer reads `next_fire_at` or computes a next run. The stub gateway (`scripts/automations_stub_server.mjs`) accepts `schedule@2`, serves the schedule fields and `schedule-preview`.

- CI: `npm run check:lock` (also a CI step, before `npm ci`) fails when `package-lock.json` lags `package.json` or resolves an `@abstractframework/*` dependency below its floor, in another major.minor or from a local tarball; `--latest` also catches a published patch the lock has not taken. The lock now resolves `@abstractframework/app-server` 0.1.12 (floor `^0.1.12`). See [CONTRIBUTING](CONTRIBUTING.md#lockfile-check).

### Fixed

- The Automations page works with a gateway that does not serve the round-16 schedule fields (AbstractGateway 0.13.x serves only `next_fire_at`): `next_run_at`, `next_run_local`, `time_zone`, `schedule_text` and `schedule_rule_text` are optional on read (`src/ui/served_summary.ts`, applied to every summary the controller reads) — the schedule reads "—" and the next run is the gateway's `next_fire_at`, shown in UTC. A served value is always shown as served.

## [0.7.0] - 2026-10-05

### Added

- Run view: each command call's result shows the sandbox it ran under, from the ledger's `output.sandbox` (AbstractGateway round 12): one line `Sandbox: macOS sandbox-exec · 4 workspaces enforced` (the recorded label and the number of workspaces enforced) with the enforced paths and their mode, or `Sandbox: none — refused`. Uses panel-chat 0.4.1's `ToolSandboxLine` (the same line as AbstractCode); needs `@abstractframework/panel-chat` 0.4.1 and ui-kit 0.8.5.
- **Voice through the gateway's voice routes**, with the kit's shared voice stack:
  - **Read aloud**: a run's outcome has **Read aloud** / **Stop**; every reply in Observe → Ask and in Automations → Discuss has a speaker. Speech streams sentence by sentence from `POST /runs/{id}/voice/tts/stream` (the kit's `useGatewayVoice` + `streamTtsJsonl`), so a long answer starts speaking on its first sentence. Requests ride the session's media run, never the run being watched.
  - **Dictation** in Ask and in **Discuss** (also before the discussion's first message): hold the microphone, or tap to start and tap again to stop; the status line reads `Recording… 3 s`, then `Transcribing… 4 s · faster-whisper / large-v3` (your override, else the gateway default `input.voice` route). A transcription that has not answered after 180 s fails as a sentence.
  - **Settings → Voice** is the kit's `AfVoiceSection`: "Gateway default · supertonic / supertonic-3" from `GET /voice/defaults`, output device + Test + reply volume, microphone + level meter + Test + input level, spoken language, and **Read aloud** (speak each new reply). Preferences stay in this browser.
- **Archived conversations stay on the Board.** A conversation archived in AbstractCode leaves the gateway's `root_only` runs listing; Observer also asks for `archived_only=true` and appends those runs, each tagged **Archived**. Observer lists runs, not sessions, so it has no Archive button.

### Changed

- Launch → **Automate**: **Workspaces** is a visible section after Tools (no disclosure). It holds the run-level `WorkspaceChooser` (ui-kit 0.8.5), and its value is stored on the definition as `target.input_data.workspace`. The **Advanced** disclosure is gone: **Title and limits** (title, first run, stop after N runs, stop at) is a visible section with the kit dialog's words, and the skills picker and bundle tools follow as in Run once. **Run workspace** is a Run once field and never rides an automation (an automation always works in its own private workspace). In Run once mode, Workspaces is a visible section too.
- Automations page: each row shows **Workspaces: <summary>**, the gateway's dry-run summary for the stored choice (or for your default). While an automation's Edit form is open, its **Workspaces** chooser shows above the panel. Each change is checked by the gateway, then saved as one revision (`PATCH` with `expected_revision`), and **Use my default** removes the stored choice. The kit Edit form still saves after it: it moves past this page's own revisions, never past another client's. With the form closed, the detail shows the one line.
- Launch → **Workspace** is the kit `WorkspaceChooser` (ui-kit 0.8.3) at the run level: "Gateway: <the admin's eligible workspaces>" on top, **Use my default** (on by default), the posture, each workspace with Read-only / Read & write / Refused (a mode above the gateway's cap disabled), **Add a workspace path** and the effective line — the same words as the gateway console, AbstractCode, Flow and the AbstractAssistant. Each change is checked by the gateway (`POST /api/gateway/workspace/effective/me`, nothing stored); a refusal shows its sentence with "Not saved.". The choice is kept as `input_data.workspace` in the form: **Run once** sends it as the run-start body's `workspace`, **Create automation** stores it in the definition (`target.input_data.workspace`). Requires the AbstractGateway round-11 workspace model.
- A refused run start shows the gateway's sentence verbatim (was "start_run failed: 400").
- **About is the shared compact card** (ui-kit `AfAboutDialog`): the app name and version, the AbstractFramework and AbstractGateway versions, links to the website, source, docs, issues, feedback and contact, and one author/licence line. The gateway's package list is no longer shown.
- **Audio artifacts play in the kit's waveform player** (`AfAudioPlayer`) in the Artifact Explorer inline preview and the preview dialog.
- **Docs assistant is the kit's shared `DocsAssistantDrawer`** (panel-chat 0.4.0; the book icon in the top bar, the same drawer as the console and the other apps): your question on the right, the answer on the left with markdown, code, JSON and links rendered, streaming, copy, attachments, an icon-only New conversation and a one-line grounding footer. It answers from this app's `llms.txt` through the gateway's docs-qa workflow (`GET /docs/corpus?app=observer`), one gateway session per conversation. The build ships `llms.txt` in `dist/` and the app server serves it as `text/plain`. The basic-agent transport and its inlined docs index are gone.
- Dependencies: `@abstractframework/ui-kit` ^0.8.0 and `@abstractframework/panel-chat` ^0.4.0. Voice and archived runs need AbstractGateway 0.13.0 or later; with an older gateway the Board shows only active runs.

### Removed

- The launch form's **Access Mode**, **Allowed Paths** and **Ignored Paths** fields (the gateway no longer has access modes; refused workspaces are set by the gateway).

## [0.6.2] - 2026-10-03

- Change the workflow of an existing automation in Edit, alongside its tool selection and result-email recipients. Automation headers identify the selected workflow.

- Select automation tools at creation and editing with the shared searchable dropdown, including All/Clear controls and workflow defaults. Saved tool restrictions remain respected.

## [0.6.1] - 2026-10-02

- Configure the growing-context token budget at automation creation and editing (default 50,000); the field is shown only for Growing context.
- Email result delivers every completed result to the selected Recipients without changing email-tool permissions.

## [0.6.0] - 2026-10-01


### Changed

- **Launch / Automate: the workflow picker lists only what you can run.** It is the kit's `WorkflowPicker`
  (ui-kit, unreleased) in its any-interface mode over `GET /api/gateway/bundles`: "Gateway default" (the coding
  agent's), then **Shared** (made available by your admin) and **Mine** (your own), each with its interface and
  version. Bundles your admin made unavailable are no longer offered; runs of them still show by name.
- **Release:** a `v*` tag now also gets a GitHub release page carrying its CHANGELOG section (job
  `github-release`), like the framework's other packages. The page for `v0.5.0` was created by hand.
- **Observe: the run opens on the run view** (the Ledger tab), grouped by agent cycle. The **Story** tab is
  removed; what only it showed stays above the steps as one summary: status, duration, LLM calls, tokens, tool
  calls (and how many failed), the outcome in one paragraph (the error, or the final answer, or the saved
  summary), and **Artifacts**, **Folder** and **Answer** (when the run waits for you). Session files, the metric
  tiles, the chronology and the Summarize button are gone (artifacts stay reachable from System).
- **Steps are collapsed cards**: kind, node, status, duration, the model of an LLM call, and one line (tokens
  in · out, the tool and its arguments, the event name, the child run). Expanded, an LLM call shows System, Messages (as sent),
  Tools offered, Response, Reasoning and Raw JSON, each foldable (▸/▾) with Copy; a tool step shows its calls and
  results. Replaces the old ledger cards and the cycles panel.
- **Prompts stored once are shown in full**: a `$slim` placeholder in a finished step is rebuilt from the step's
  start record in the same ledger and checked against its sha256. When the start record is not loaded the step
  says "Prompt body not kept: <reason>"; when the checksum differs it says so.
- **Housekeeping hidden by default**: status/progress events, waits, subworkflow resumes, memory bookkeeping,
  model loads and effect-less steps appear only with the **All steps** switch (one table,
  `src/ui/run_step_kinds.ts`). A failed step is always shown; a tool step with a failed result counts as failed.
- **Filters and search**, in one toolbar row under the step count (wraps on phones): Cycles / Steps,
  All / LLM calls / Tools / Failed, a search over card text and expanded content
  (plain text, any case). The view, filter, All steps and search are kept in the address
  (`#run/<run_id>?only=llm&all=1&q=…`); `#run/<run_id>` links keep working.
- The run picker counts one LLM call per call (its start and end records were counted twice).

## [0.5.0] - 2026-10-01

On/off settings are switches. Every setting that is either on or off shows as one switch labelled by the
feature, highlighted when on, in place of a Pause/Resume button pair, an On/Off select or a checkbox. Requires
AbstractUIC ui-kit 0.4.0 (`AfSwitch`, `randomId()`, `insecureContextReason()`).

Screens that show a list next to a detail use the space they have on phones and tablets. Everyone who opens
Automations, Observe, the Board or System on a phone or a tablet is affected; desktop windows keep their layout,
except that each list can be collapsed and the Automations detail reads at 14 px.

### Added
- **Run deep link `#run/<run_id>`**: opens that run in Observe, in a new tab or while the Observer is open
  (hashchange), wherever it is mounted; under the gateway the address is `/apps/observer/#run/<run_id>` (the gateway
  console's account Logs links "Run started" events there). Run ids that are not uuids work. When the gateway answers
  404 or 403 (no such run, or another user's run) Observe says "Run <run_id> cannot be opened: it does not exist on
  this gateway, or your account cannot see it." in place of "No run selected", instead of an empty run view. On
  phones the link lands on the run view.

### Changed
- **Automations: an "Active" switch** on every automation row replaces the Pause / Resume buttons (on = runs on its
  schedule, off = paused; it sends `automation.pause` / `automation.resume`). Legacy scheduled runs get the same
  switch instead of Suspend / Resume. An automation that has ended, is archived or does not allow the change shows
  the switch unavailable, with the reason on hover and for screen readers; while a command is in flight the switch is
  busy. The feedback line states the new state ("“News” is paused: scheduled runs are skipped.").
- **Automations list:** "Show archived (n)" is an "Archived (n)" switch.
- **Observe toolbar, legacy scheduled run:** the schedule's "Active" switch replaces the "Suspend schedule" /
  "Resume schedule" button; switching it off still asks for a reason first. Pausing a running run stays a button
  (a one-shot action).
- **Edit schedule dialog:** "Apply immediately" is a switch; the dialog's single primary action saves it with the
  interval.
- **Settings:** "Auto-connect on load" is a switch (was an On/Off select); each assistant skill is a switch named by
  the skill (was a checkbox).
- **System → Memory map:** "Live" is a switch.
- **Launch → Automate, Email:** "Email me the result" is a switch (from the kit); while email is not set up it is
  unavailable, with the reason.
- The ledger's view toggle is always labelled "Condensed" (highlighted when on) instead of swapping to "All"; it and
  the Flow graph's Subflows / Path toggles announce their state (`aria-pressed`); artifact type filter chips name the filter rather than an Add / Remove verb.
- **Type scale:** settings row titles and skill names are no heavier than weight 600; a skill name is regular when its
  switch is off and bold when on.
- For contributors: `src/ui/state_toggles.test.tsx` runs the kit's `findVerbToggleLabels` over `src/`, checks every
  switch in both states and caps the settings label weights; `scripts/state_toggles.shots.mjs` captures the switch
  surfaces at 1440 / 834 / 390 px in light and dark and measures every label's size and weight.
- **Collapsible lists.** The Automations list, Observe's run list, System → Activity's Queues and Runs, and each
  Board column have a header button with a chevron that hides or shows the list. Lists are open by default, and the
  Observer remembers your choice in this browser. A hidden list leaves its header in place and gives the detail the
  whole width (on a phone, the whole screen).
- **Full width on phones and single-column tablets.** Below 1024 px (Automations, System) and below 768 px (Observe,
  Board), panes and list items are flat sections separated by thin lines instead of cards inside cards, and the page
  is the only thing that scrolls (lists, the automation detail, the Observe run list and ledger, and the Board columns
  do not scroll inside it). Text starts 12-16 px from the screen edge, and the automation transcript uses the full
  width.
- **Observe on phones** shows the run list above the selected run instead of one or the other; picking a run scrolls
  to it. The **Runs** back button is gone: collapse the list to read the run alone.
- **Automation details:** labels and values share a line ("When  every 24 hours (UTC)"); the workspace path, the
  trigger and the task take the full width; paths and JSON are plain monospace text without a box on phones; the
  control buttons fill the row.
- **Text size:** the automation panel and its transcripts use 14 px at every width. On phones and touch tablets, list
  titles, queue names, hints, ledger buttons and the wait details also use 14 px (chips, ids and times stay smaller).
- **Tablets:** Observe keeps the run list beside the run only when both get about 360 px or more.
- **Launch (Run once and Automate) on phones:** the form card and the "When" sections are flat, labels, help and
  skill descriptions are 14 px, and the page scrolls once (the document never scrolls under it). Help text is at least 13 px on desktops.
- **Desktop text floor:** dense text (run meta, ledger chips, board cards, System rows) is 12 px instead of 11 px, and
  secondary text 13 px instead of 12 px. On touch tablets the System → Memory explorer's help text is 14 px.
- For contributors: `src/ui/space.css` (loaded after `responsive.css`) and `src/ui/list_disclosure.tsx`, guarded by
  `src/ui/list_disclosure.test.tsx`; `scripts/space.screens.mjs` drives the list + detail screens through the shared
  capture harness (space metrics: text column, scroll containers, padding stack).
- For contributors: `src/ui/space_dom.test.tsx` lays Automations, Observe, System → Activity, the Board and a
  Launch-shaped form out in Chromium at 390 px with the CSS a fresh build ships, and fails on any element that scrolls
  inside the page or a document that scrolls under it; CI and the release workflow install the Playwright Chromium
  before the tests.
- An unavailable switch always says why: the automation row's and the Observe toolbar's "Active" switches show
  their reason ("The automation has ended.", "Archived: history is kept, nothing runs.") as text next to the
  switch on touch screens; with a mouse it is the tooltip. docs/automations.md describes the Active switch.
- Launch → Automate and the Edit form say "Connect a mailbox first — open My email" when no mailbox is usable,
  and the email section is titled "Mailbox" (ui-kit 0.4.0 wording).

### Fixed
- **Plain http from another machine** (LAN, Tailscale). Browsers withhold
  `crypto.randomUUID`, `crypto.subtle`, the clipboard API and the microphone
  outside https and localhost. Ids come from the kit's `randomId()`, the
  session memory run id falls back to a plain SHA-256 (same id), **Copy**
  says "Copied to clipboard" only when the copy worked (else "Copy failed —
  select and copy"), and over plain http the chat's voice control says "This
  page is loaded over http, so voice and camera is unavailable — open it over
  https (for example through tailscale serve; the gateway console's Network
  page explains how) or on the gateway's own computer." On https or
  localhost in a browser without the microphone API it says "Voice and camera
  are not supported in this browser (getUserMedia unavailable)." The manifest link
  sends the app's session cookie (`crossorigin="use-credentials"`), so the
  gateway answers it instead of returning 401.

## [0.4.0] - 2026-09-30

Responsive layout: AbstractObserver adapts to phones, tablets and resized desktop windows. Everyone who opens the
Observer on a phone, a tablet or a window narrower than a laptop screen is affected; on a desktop window at least
1440 px wide the layout and look stay as they were. Built with AbstractUIC ui-kit 0.3.2, panel-chat 0.2.1 and
monitor-active-memory 0.2.1.

### Changed
- **Navigation drawer below 1024 px.** The sidebar opens from the menu button at the left of the header and closes
  with Escape, a tap outside it, its close button, or when you pick a page; while it is open, keyboard focus stays
  inside it and returns to the menu button when it closes.
- **One pane at a time on phones** (below 768 px wide, or in landscape under 500 px tall): pages scroll as a whole;
  Observe shows the run list, or the selected run with a **Runs** button to go back; the run's Story / Ledger /
  Flow / Ask panel fills the screen, and **Open ledger** and the tabs bring it into view. Tablets and narrow windows
  keep the run list next to the run.
- **Dialogs as bottom sheets on phones**, with their action buttons always visible (wrapping on narrow screens, one row
  in landscape) and kept above the on-screen keyboard. App dialogs are announced as dialogs to assistive technology.
- **Touch sizes:** on touch screens, buttons, tabs, list rows, checkbox rows and form fields are at least 44 px tall;
  text fields and selects use 16 px text (no zoom on focus in iOS Safari); secondary text is one step larger; the
  ledger payloads, Story entries and dialog text use 14 px.
- **System page:** its panes stack and scroll below 1024 px; the Memory explorer becomes a full-screen panel with the
  graph on top; the three Activity panes share the width on 1024-1439 px windows; the section tabs keep their height.
- **Launch / Automate:** fields take the full width on phones.
- **Wide windows** (1800 px and more): Settings shows two columns and the Observe run list is wider.
- The app follows the visible viewport height on mobile browsers (address bar, on-screen keyboard) and pads for the
  notch and the home indicator.
- For contributors: breakpoints are 480 / 768 / 1024 / 1440 px plus a 500 px height query (`src/ui/responsive.css`,
  guarded by `src/ui/styles.test.ts` and `src/ui/responsive_layer.test.tsx`); `@abstractframework/ui-kit` and
  `@abstractframework/panel-chat` are npm dependencies; `scripts/responsive.screens.mjs` lists the screens used for
  layout checks at each screen size.

## [0.3.0] - 2026-09-30

Built with AbstractUIC ui-kit 0.2.0 (CI and release check out AbstractUIC v0.2.0). The email options need
AbstractGateway 0.8.0 or later (per-user email: `/api/gateway/me/email`, the `email.received@1` trigger).

### Added
- **Email automations in Launch → Automate.** **When an email arrives** (a When choice: from these
  addresses / domains, sent to these addresses, subject contains, attachments; **Check for new mail every**,
  1 hour by default for a model and never under 60 s, with the rule shown; **At most this many emails per
  run**), **Email me the result** (`notify.channels: ["console", "email"]`) and **May send email without
  asking to: Only me / Me and these addresses** (`policy.email_allowed_recipients`) — the kit's
  `AfEmailTriggerFields` / `AfEmailOptionsFields`. The Observer reads `GET /api/gateway/me/email` with every
  Automations refresh and when Launch → Automate opens; without a usable account the options are off, the
  form says "Email isn't set up — open My email" (opens `<gateway>/console#users` in a new tab) and nothing
  email-shaped is sent (an email trigger is refused with that sentence).
- The automation panel's Edit form and Definition card get the email status (the kit's email fields there).
- Tests: `src/ui/automations_email.test.tsx` (red before).

## [0.2.1] - 2026-09-28

Built with AbstractUIC ui-kit 0.1.16.

### Added
- Every automation row control has a tooltip and `aria-description` saying
  what it does: the shared AbstractUIC hint (`controlHint`, ui-kit 0.1.16),
  the same text as the panel and the other clients. **Run now**'s says it runs
  once now instead of waiting, that the next scheduled run keeps its time (or
  starts right after this run if its time comes first), that it does not
  count toward a run limit and works while paused, with the next scheduled
  time. A disabled control's tooltip first says why. Legacy rows use the
  kit's icons.

## [0.2.0] - 2026-09-28

Items marked (gateway) need AbstractGateway 0.7.0 or later (endpoint-profile
Ask, server-owned `use_context`, `input_data` without gateway-made folders).

### Added
- The folder button next to an automation's **Workspace** (and **Workspace**
  in a run's details) browses that folder on the gateway host and opens or
  downloads each file in the browser, through the gateway's workspace routes;
  a discussion's chat has **Its files** and **Automation files**. HTML, SVG and
  other text files open as plain text.
- **Discuss** opens a chat with a fork of the automation on the Automations
  page (row: latest finished run; panel: the chosen occurrence). Follow-ups
  are later turns of the same discussion session, with the same model. The
  chat is the shared AbstractUIC chat: live replies, tool approvals and
  questions answered in place, Stop.
- Automation states read as a word then its icon ("Active ▶", "Paused ⏸"),
  row actions and facts carry icons, and runs read as chat cards (shared
  AbstractUIC components).
- **Edit** opens the Edit form: a row's Edit selects the automation and opens its Edit form at
  once, prefilled and focused; the panel's Revise control is now **Edit** too.
  The form changes the title, the **task**, the interval, the context and the
  **tools** (ask / run without asking); Save sends one `PATCH` with
  `expected_revision` and closes the form, Cancel or Escape closes it
  (AbstractUIC ui-kit 0.1.15).

- The gateway can serve the Observer through itself at `/apps/observer/`
  (one port and one address for the console, the API and the apps): the
  server announces `X-AbstractFramework-App: observer; mount=1`, puts
  `<base href>` in the page, sets its session cookies at the mount's path and
  decides "browser on this machine" from the address the gateway forwards.
  The same build keeps working at `/`.
- Launch flags: `--gateway-url` (aliases `--gateway`, `--url`), `--port`,
  `--host`, `--monitor-gpu`, `--entity-app-url`, `--gateway-dir`, `--help`.
  Without `--gateway-url` the server talks to the gateway installed on this
  computer (`~/.abstractframework/gateway.json`) and follows it when it moves
  port.

### Changed
- Automations page, calmer and consistent: every action button is an icon
  then its name, in the rows and the panel (the kit's names and icons);
  **New automation** and **Refresh** are compact header buttons (was a
  full-width bar); Archive is the icon at the end of a row; the result of an
  action shows for a few seconds with a dismiss button instead of staying
  under the buttons; a disabled control's reason is its tooltip (was a line
  under the panel's buttons); the workspace is one control, folder icon and
  the whole path wrapping at its separators; the Definition is a card right
  under the panel's controls.
- The server binds `127.0.0.1` by default (was `0.0.0.0`); pass
  `--host 0.0.0.0` to reach it directly from other machines, or open it
  through the gateway at `/apps/observer/`. `PORT`, `HOST` and the
  `ABSTRACTOBSERVER_*` variables are legacy aliases below the flags.
- Every URL the app uses is relative to the page's base (assets, the gateway
  API, the session endpoint, the service worker and its scope, the manifest).
- The automation's **Context** choice is the one history control: Automate
  mode neither shows nor sends the workflow's **Use Context** input
  (gateway).
- Growing context copy: the most recent 50,000 tokens of whole turns are
  replayed.
- A run's **Ask** chat sends the whole conversation (it sent only the last
  20 messages). The gateway replays the newest whole messages up to 50,000
  tokens; when it drops older ones, the chat says so under the answer
  ("Earlier messages not replayed: N", with the token count) (gateway).
- The top-bar **Assistant** sends only the question (the documentation index
  is its system prompt). Earlier turns are replayed by the gateway from the
  conversation's own session (newest whole turns up to 50,000 tokens), not
  copied into the prompt as the last 6 turns cut to 1,200 characters each.
  **New conversation** in the drawer starts a fresh session; the drawer shows
  when earlier messages were not replayed (gateway).
- The top-bar **Assistant** runs with no tools (an explicit empty list), so a
  docs question can never write files or run commands; it ran with the basic
  agent's defaults, which include both.

### Security
- Requires `@abstractframework/app-server` 0.1.11 or later: a browser counts
  as on this machine only when its address is loopback and the page's host
  names loopback, so a DNS-rebinding page can neither reveal a folder nor
  change the Gateway URL.
- The folder reveal (`POST api/local/reveal`) follows the rule of every
  mutating route of the app's origin: it needs this browser session's CSRF
  token in `X-AbstractObserver-CSRF` (or `X-Abstract-CSRF`), and a request
  that names another site's `Origin` is refused. A cross-site POST could open
  a file-manager window on any folder that exists on the machine.

### Fixed
- A run's ledger and artifacts in the automation panel open through the
  Observer's own credentials (session or bearer; mounted or direct), never
  as raw gateway links; HTML and SVG open as text.
- An HTML artifact preview shows its source instead of opening it as a page
  in the app's origin.
- Ask and Summary show the gateway's reason when it cannot answer, instead of
  "(error: failed to generate answer)". The Ask chat's own "(error: …)" cards
  are no longer sent back to the model as history with the next question.
- Ask about an automation (or any run) answers on gateways whose default text
  model is an endpoint profile (gateway).
- CI and release build against a pinned AbstractUIC release (`v0.1.15`)
  instead of its default branch; the workflows no longer claim app-server is
  a `file:` link.
- A new automation or launch no longer inherits the workspace folder of a run
  viewed in Observe (gateway), and a reused gateway folder is refused with a
  message that says to leave the field empty.

## [0.1.14] - 2026-09-27

Automations need a gateway that advertises the Automations API
(`capabilities.contracts.common.automations`); on other gateways the Automate
mode and the Automations page explain why they are unavailable.

### Added
- **Launch** says what each mode does in one sentence under the switch
  (**Run once**: one run now; **Automate**: an automation on a schedule or on
  demand, managed on the Automations page).
- **+ New automation** on the Automations page opens Launch in Automate mode;
  `#launch/automate` links there directly.
- Automation rows show the run in progress ("Run #7 running") and the next
  run with its distance ("in 25 min"), each from its own gateway field; Run
  now and Stop current follow the run in progress, never the last run's
  status.
- The Automations page hides archived automations until **Show archived** is
  ticked (or the Archived filter is chosen).
- **Launch → Automate**: create an automation from three fields: **What** (a
  workflow or the gateway's default agent, and the prompt), **When** (every
  N minutes, hours or days in UTC, or once at a time; presets from every
  5 minutes to every 7 days) and **Context** (independent, or growing with a
  bounded history). **Tools** states that tools run without asking because
  creating the automation approves them, and offers **Ask each time**.
  Title, first run, run limit, end time, skills, workspace and bundle
  upload / reload are under **Advanced**. Retrying the same request does not
  create a second automation.
- **Automations** page: every automation of the signed-in user with its
  cadence, next run, state, last result and what needs you, refreshed every
  30 seconds while visible and filterable by status. Controls: pause,
  resume, run now (also while paused; the automation stays paused), stop
  current, revise, archive. Conflicts (`automation_busy`,
  `revision_conflict`, `invalid_state`, `identity_conflict`) are explained
  in one sentence with the gateway's message.
- The automation panel shows the runs as a conversation (what fired, then
  the answer), quiet by default, with notifications, failures (reason and
  attempts) and waits marked, a **Needs attention** list, and **Load earlier
  occurrences**. Run details open the run in Observe or the raw ledger and
  workspace.
- Waiting runs are answered in place by the kind of wait: a question (text
  or a choice), a tool approval (the tool calls with their arguments, then
  Approve / Deny) or an event (a JSON payload). Tool approvals on the Board
  and in the run view list the tool calls too.
- **Discuss — fork at this occurrence (own workspace, automation files
  read-only)**: start a new session that forks the automation at a finished
  occurrence with its full history, and continue in Observe. It works in its
  own writable workspace with the automation's folder mounted read-only; the
  Observer shows both folders when it starts. File tools refuse writes into
  the mounted folder; shell commands are not sandboxed. The automation and
  its next runs are not affected.
- Board, Observe and System tag automation runs from the gateway's
  attribution: occurrence cards carry `occurrence #N` and an **Automation**
  button; the run navigator groups occurrences under their automation and
  tags discussions and legacy schedules; System → Activity lists
  **Scheduled** separately from **Subflows / external events**.
- **Run once** can start the gateway's default agent.
- Legacy schedules appear on the Automations page with their own controls
  (suspend, resume, run now, open run) and **Recreate as automation**, which
  opens Automate prefilled from the schedule and leaves the schedule itself
  unchanged.
- `scripts/automations_stub_server.mjs`: a stub gateway for the Automations
  routes, serving the ui-kit's canonical fixtures, for development and tests.

### Changed
- Launch creates schedules through **Automate**; the previous schedule form
  (start at, repeat modes, weeks and months) is removed. Existing schedules
  keep their suspend / resume / run now / edit controls in the run view.
- Launch has one skills picker (the trust-aware list); a workflow's `skills`
  input does not add a second one.
- A run is treated as scheduled only from the gateway's attribution, not
  from a workflow id starting with `scheduled:`. An automation waiting for
  its next run is shown on the Automations page rather than as a Board card.
- Run listings keep `actor_id`.

## [0.1.13] - 2026-09-26

### Added
- **About dialog**: the info button in the top bar opens the shared
  AbstractFramework About dialog, with the AbstractObserver version, links to
  its website, source, documentation, issue tracker and feedback page, and the
  versions the connected gateway reports (`GET /api/gateway/about`, read each
  time the dialog opens). If the gateway does not answer, the dialog says
  "Gateway: unavailable" with the reason.
- `package.json` now lists the project website as `homepage` and the issue
  tracker as `bugs`.

### Changed
- Requires `@abstractframework/app-server` 0.1.10 or newer (was 0.1.9), so the
  forwarding-header protection below is always present.

### Security
- With `@abstractframework/app-server` 0.1.10 or newer, the sign-in proxy
  sends the browser's connection address as `X-Forwarded-For` (browser-supplied
  forwarding headers are dropped) and the marker
  `X-AbstractFramework-App-Proxy: abstractobserver` on every gateway-bound
  request; a connection whose address is unknown is refused with HTTP 400.

### Documentation
- The FAQ and troubleshooting pages describe the packaged CLI's `/api` session
  proxy and the About dialog.

## [0.1.12] - 2026-09-23

This release consolidates the dated development entries below (2026-07-08 to
2026-07-23) into one published version.

### Added
- **Board (Mission Control) is the landing page**: kanban columns Pending /
  Working / Review / Done across every run. Cards move themselves as run state
  changes; the Review column lets you approve or deny tool requests and answer
  questions inline, including waits held by child runs. Run lists poll live
  (5 s while visible, 30 s when hidden).
- **Entities strip** on the Board: each entity's phase, age, and latest moment,
  with links into the separate entity app,
  [AbstractEntity](https://github.com/lpalbou/AbstractEntity)
  (`npx @abstractframework/entity`, default `http://127.0.0.1:3007`; override
  with `ABSTRACTOBSERVER_ENTITY_APP_URL`).
- **Runtime → Memory**: the knowledge-graph (active memory) explorer now lives
  as a Runtime mode next to Activity, Artifacts, and Logs.
- **Run workspace folder button**: when the observer runs on the same machine as
  the gateway, a run's workspace folder can be opened from the UI
  (`POST /api/local/reveal`, loopback clients only; relative paths resolve
  against `ABSTRACTOBSERVER_GATEWAY_DIR`).
- **Launch capabilities**: skills and MCP pickers and run-level skills
  attachment on the Launch page.
- `ABSTRACTOBSERVER_GATEWAY_URL` (fallback `ABSTRACTGATEWAY_URL`) sets the
  Gateway the server proxies to and pre-fills in the sign-in dialog; the
  default is `http://127.0.0.1:8080`.

### Changed
- **One sign-in dialog**: sign-in uses the shared AbstractFramework connection
  dialog (`@abstractframework/ui-kit`), the same one AbstractFlow and the
  gateway console use. It opens automatically when the browser has no Gateway
  session; Settings shows connection status and a "Manage connection…" button
  instead of raw URL/user/token fields.
- **Shared session proxy**: the CLI and the Vite dev server both mount the
  app-origin Gateway session proxy from the new runtime dependency
  `@abstractframework/app-server`. Cookie names, the CSRF header and the
  `ABSTRACTOBSERVER_*` security switches are unchanged, so existing sessions and
  deployment settings keep working.
- **Redesigned UI**: sidebar shell, a run page reduced to four tabs, one status
  vocabulary and chip style across every surface, and a refreshed visual
  system.
- Tool-approval risk labels are marked as inferred (`~` suffix with an
  explanatory tooltip) because they are derived from tool arguments rather than
  declared tool tiers.
- Steering acknowledgements render as readable text in the run view.
- Background pollers pause while the Gateway reports an authentication lockout
  (HTTP 429) instead of adding to it.

### Removed
- The Backlog, Inbox, and Processes pages moved to AbstractContinuum; the
  observer focuses on observing runs and answering waits.

### Dependencies
- New runtime dependency: `@abstractframework/app-server` (`^0.1.9`).

## Development builds, 2026-06-14 to 2026-07-23 (released in 0.1.12)

These development builds shipped together in 0.1.12; see that entry for the user-visible changes. The detailed
maintainer log of those builds is kept in `docs/reports/2026-07_development-log.md`.

## 0.1.11 (2026-06-14)

- UI: redesign runtime monitoring around explicit overview/timeline/replay/ledger/providers/graph/digest/attachments/chat surfaces, with clearer wait-state rendering and richer runtime metadata display.
- UI: add reusable runtime artifact rendering, activity, and metadata helpers so reports, HTML/Markdown/text payloads, and generated media previews render consistently from Gateway artifact descriptors.
- Gateway client: extend artifact listing/search/download support with pagination, richer filters, stats, and access modes so the observer can inspect larger artifact inventories without lossy client-side assumptions.

## 0.1.10 (2026-05-31)

- Security: hosted mode now follows the Gateway URL/session policy used by Flow so remote browser clients cannot turn the app into a user-directed Gateway proxy.
- Package hygiene: ignore and remove `.DS_Store` files from the published source tree.

## 0.1.9 (2026-05-26)

- UI: add scoped provider/model pin legend entries for text, image, and voice routes.
- UI: treat `provider_text` and `model_text` launch fields like provider/model selectors in the Gateway observer launch form.

- Docs: align npm install/run commands with the scoped package name (`@abstractframework/observer`) and refresh core docs for ecosystem context and voice endpoints.

## 0.1.7
- Package: migrate source imports to the public `@abstractframework/*` UI package names while building against the sibling AbstractUIC source checkout.
- CI/CD: add GitHub Actions CI and npm release workflow with trusted publishing/provenance support.

## 0.1.6 (2026-02-05)
- Package: publish as `@abstractframework/observer` (CLI binary remains `abstractobserver`).
- UI: Mindmap: layout toolbar (algorithm + spread + apply + force simulation play/pause), Search KG panel is inside the canvas, and blank/offscreen views auto-recover.
- UI: Chat: unify chat UX (cards + composer) across Backlog → Advisor and Observe → Chat (shared `@abstractuic/panel-chat` styling).
- UI: Voice: gateway-based TTS + push-to-talk transcription (matches AbstractCode) and available in Observe → Chat and Backlog → Advisor.

## 0.1.4 (2026-02-04)
- Docs: refresh documentation for public release (README, getting started, docs index, API contract, FAQ).
- Docs: add security policy (`SECURITY.md`), contributing guide, and acknowledgments.
- Docs: align `llms.txt` with the `llms.txt` spec and keep `llms-full.txt` in sync.
- UI: align theme with AbstractFlow (tokens, typography, inputs/buttons, scrollbars).
- UI: new header with status pills; run picker and ledger cards use clearer labels + relative time.
- UI: digest and chat timestamps use relative time (falls back to date after 3d).
- Fix: Mindmap UI: resilient render (auto-recovers blank/offscreen view), legend toggle in graph controls, minimap toggle near the preview, and timeline reaches the latest snapshot.
- Tests: `npm test`
- Build: `npm run build`

## 0.1.3 (2026-01-11)
- UI: Digest stays up to date and includes per-subflow stats (polls discovered subrun ledgers).
- UI: Digest adds a ledger-based SUMMARY section with Generate/Regenerate and an “outdated” indicator.

## 0.1.2 (2026-01-11)
- UI: run picker dropdown is wider and viewport-safe (opens up when needed; never clipped).
- UI: “Existing Runs” shows only parent runs (filters out subruns) and uses the improved run picker.

## 0.1.1 (2026-01-11)
- UI: replace bundle-info block with a single **Start Workflow** primary action (modal-based start).
- UI: simplify Run controls (run picker + refresh; pause/resume; cancel).
- UI: upgrade run picker to a badge-based, aligned list (readable + status color coding).
- UI: move Remote Tool Worker (MCP) settings into the Start Workflow modal (advanced).
- Docs: add `abstractobserver/docs/architecture.md` and link it from the framework architecture overview.

## 0.1.0
- Initial release.
