# Automations

An **automation** runs a workflow for you on a schedule ("search the AI news
every 8 hours", "check the machine every 7 days"), when something arrives
("triage each new mail", "digest each new feed item", "handle each webhook
call"), or only when you press Run now. The gateway runs it and keeps every
run. In the Observer you create
it (**Launch → Automate**), watch and change it (**Automations**), answer the
runs that wait for you, and discuss a result in a separate session. The
Observer executes nothing itself: every action is a gateway request.

This page is the user guide. The endpoints are listed in [api.md](api.md),
the component view is in [architecture.md](architecture.md), and common
problems are in [troubleshooting.md](troubleshooting.md#automations).

## Before you start

Automations need a gateway that advertises the Automations API:
`GET /api/gateway/discovery/capabilities` returns
`capabilities.contracts.common.automations.available: true`. When it does not,
**Launch → Automate** and the **Automations** page show why and stay disabled:

- "This gateway does not advertise the Automations API
  (capabilities.contracts.common.automations). Update AbstractGateway to use
  automations; legacy schedules stay manageable from their run view."
- "This gateway has the Automations API turned off." (the gateway reports
  `available: false`)

While the page reads the capability (right after you sign in or reload), it says
"Checking whether this gateway offers automations…". If the gateway does not
answer in time, it says "Could not read the gateway capabilities: … Trying again
in N s." and tries again after 5, 15, 30 and then every 60 seconds. The list and
an open automation keep refreshing meanwhile; **New automation** and
**Launch → Automate** turn on as soon as the gateway answers.
"Sign in to a gateway to use automations." means you are signed out.

Schedules created with an older gateway keep working either way (see
[Legacy schedules](#legacy-schedules)).

## Create an automation: Launch → Automate

**Launch** has two modes, and the sentence under the switch says which one
is selected:

- **Run once**: start this flow now, a single run you can watch in Observe.
- **Automate**: the flow runs by itself — with its own trigger, on a
  schedule, when something arrives (mail, a feed, a webhook), or by hand;
  manage it on the Automations page.

Switch to **Automate**, or use **+ New automation** on the Automations page,
which opens Launch in Automate mode. The address `#launch/automate` opens it
directly (bookmarkable; `#launch` opens Run once, `#automations` the
Automations page, `#run/<run_id>` one run in Observe).

### What

The workflow and its inputs, usually the prompt. The picker lists every
workflow the gateway lets you run, whatever app it is for
(`GET /api/gateway/bundles`, filtered by the gateway): **Gateway default**
first (the coding agent's default, with the workflow it currently resolves
to), then **Shared** (made available by your admin) and **Mine** (your own),
each with its interface and version in small text. A flow made in
AbstractFlow to run by itself declares no interface; it is listed by its
trigger instead, "Python digest · When Python news has a new item", and an
entrypoint the gateway marks `triggerable` without a trigger reads "Runs by
itself". Picking such a flow preselects its trigger (see [When](#when)). The
Edit form's **Flow** picker names flows the same way. There is no "show all":
ask your admin when a workflow is missing. A default-agent automation is sent as `flow_id: "@default"` plus the
interface; the gateway resolves it when the automation is created.

The prompt becomes the automation's instruction; the other inputs are passed
to every run unchanged. Leading and trailing spaces are trimmed and empty
text inputs are left out, as in **Run once**.

### When

**The flow's own trigger.** When the chosen flow publishes automation
settings (made in AbstractFlow; `automation_defaults` on `/bundles/{id}`), the
form preselects **Use the flow's trigger: When Release notes has a new item**
— the feed or webhook by its name, the mailbox by its address, a schedule by
the gateway's sentence in your account's time zone — and takes Context, its
budget, the title and the inputs from the flow (what you already typed is
kept). The automation is then created with that trigger. **Other trigger…**
shows the choices below. In Automate mode the flow's raw **Event** input is
neither shown nor sent: the trigger fills it with what arrived.

- **Repeat** every N minutes, hours or days. Presets: every 5 minutes,
  every 30 minutes, every hour, every 8 hours, every 24 hours, every 7 days.
- **Daily** at a time of day.
- **Weekly** on the days you pick (day chips: a picked day is tinted and
  carries a check mark) at a time of day.
- **Monthly** on day 1 to 31, or the last day, at a time of day. A day the
  month does not have (31 in April) runs on that month's last day.
- **Once at…** a date and time.
- **When something arrives** — one of your mailboxes by address ("Mail
  arrives in me@example.org", then the [Email](#email) filters) or one of your
  feeds and webhooks by name ("Release notes has a new item", "CI hook is
  called"; `GET /api/gateway/me/email/accounts` and
  `GET /api/gateway/triggers/connections`). With nothing to listen to it says
  what to add: a mailbox (My email) or a feed or webhook on the gateway
  console's Triggers page.
- **By hand** — runs only when someone presses Run now.

Repeat is a fixed interval in UTC: "every 24 hours" means 24 hours after the
previous tick, whatever your time zone or daylight saving time. Its line under
the field is the gateway's own sentence too, for example "Runs every 24 hours
(UTC), first run now." (with its first run, max runs and stop at).

Daily, Weekly, Monthly and Once run on your account's time zone, at the same
wall-clock time across daylight-saving changes. The line under the field is the
gateway's own sentence (`POST /api/gateway/automations/schedule-preview`), for
example "Runs every Mon and Fri at 07:30 (Europe/Paris), first run Fri 9 Oct
07:30.", with the zone as "in Europe/Paris (your account's time zone)" (hover
or focus it for what it means). The zone is changed only in your account
preferences: **Change in preferences** opens the gateway console's Accounts,
where **Preferences** holds **Time zone**. Switching between Daily, Weekly and
Monthly keeps what you picked. The line reads "Incomplete schedule." until the
fields are valid.

### Context

- **Independent** (default): each run starts fresh in its own session. Runs
  never see each other.
- **Growing**: each run is a new turn of one conversation and sees the
  previous runs. The most recent whole turns are replayed within the configured history
  budget (50,000 tokens by default); older runs drop out.

The Context choice determines whether an automation uses history. The gateway
sets the workflow's `use_context` input from it, so Automate mode does not
show the workflow's **Use Context** input (Run once still does).

### Tools

Choose available tools with the searchable dropdown in creation or **Edit**. Selected tools appear as removable chips; **All** selects the available list and **Clear** disables all tools. **Use workflow default tools** removes the selection override. Gateway restrictions always apply.

- **Tools run without asking (you approve them now by creating this
  automation)** (default). An unattended run cannot stop to ask you at every
  tick, so creating the automation is the approval. When the inputs name the
  workflow's tools (`tools`), they are listed next to this line.
- **Ask each time**: every tool call waits for your approval on the
  Automations page.

Questions a workflow asks you (`ask_user`) always wait for you, whichever
option you choose.

### Email

These options need a mailbox connected to your gateway account (the gateway
console's **My email**, in its Users tab). The Observer reads
`GET /api/gateway/me/email` with every Automations refresh and whenever Launch →
Automate opens. Without a usable account the options are off and the form says
**"Connect a mailbox first — open My email"** (the form's email section is titled **Mailbox**); the link opens the gateway console in
a new tab. Nothing email-related is sent without a usable account.

- **When an email arrives** (a When choice): the automation runs on new mail
  in your inbox (the runtime trigger `email.received@1`). Optional filters, all
  exact values, no patterns: **From these addresses**, **From these domains**,
  **Sent to these addresses**, **Subject contains** (one line) and
  **Attachments** (any / only with / only without). **Check for new mail every**
  defaults to 1 hour (an automation that runs a model) and is never under 60
  seconds; the form states that rule. **At most this many emails per run**
  (default 100, up to 1000): the rest wait for the next run. Each email is read
  once; mail that arrived before the automation existed, or while it was
  paused, is skipped. The Tools section adds that incoming mail is data, never
  instructions, and that link-opening tools always ask.
- **Email result** emails every completed run’s full result.
- **Recipients** appears when Email result is enabled: **Only me** (default) or
  **Me and these addresses**. Recipients are stored in `notify.recipients`;
  this setting does not grant email-tool permissions. The mailbox recipient policy still applies.

The fields and their words are the kit's (`AfEmailTriggerFields`,
`AfEmailOptionsFields`, `AfEmailSetupNotice`), the same as in AbstractCode's
dialog.

### Workspaces

Visible in the form, after Tools (no disclosure). It is the same chooser as
the gateway console, AbstractCode, Flow and the AbstractAssistant, at the run
level: the gateway's line on top ("Gateway: …", the eligible workspaces), **Use
my default** (on: your account's default workspaces apply), the posture, each
workspace with Read & write / Read-only / Refused (a mode above the gateway's
cap is disabled, with "The gateway allows this workspace read-only" as its
tooltip), **Add a workspace path** and the effective line. Each change is checked
by the gateway (`POST /api/gateway/workspace/effective/me`, nothing stored); a
refused one shows the gateway's sentence with "Not saved." and the choice stays
as it was. **Create automation** stores the choice in the definition
(`target.input_data.workspace`, `{posture, default_mode, folders}`); the gateway
clamps it to the eligible workspaces at each run. With **Use my default** on,
nothing is stored and each run uses your default at that time.

In **Run once** mode the same chooser is shown as a visible **Workspaces**
section: **Launch now** sends the choice as the run-start body's `workspace`.
**Run workspace** (Run once only) sets the run's working folder; leave it empty
and the gateway creates a private workspace for the run. An automation always
works in its own private workspace, so this field never rides an automation. A
workspace the gateway made for another conversation, run or automation is
refused, and the Observer never copies one into a new form.

### Title and limits

A visible section (the kit dialog's words):

- **Title** (at most 120 characters; defaults to the task's first line);
- for Repeat: **First run** (empty: start now); for Repeat, Daily, Weekly
  and Monthly: **Stop after this many runs**, **Stop on**. You type the times
  in your browser's clock; the automation stores them in UTC.

The skills picker (**Capabilities**) follows, as in Run once mode (the
**Flow files** upload and reload are Run once's only).

In **When something arrives**, a feed or webhook whose last read failed is
flagged "— not working" in the list and, once chosen, says why ("The feed
answered HTTP 404. Check the feed address.").

### Create

**Create automation** sends `POST /api/gateway/automations`, then opens the
new automation on the Automations page and resets the form. If the gateway
refuses the request, its reason is shown with the gateway's message, for
example "every must match ^[1-9][0-9]*[smhd]$". Pressing the button again
with the same fields is a safe retry: the same request id is reused, so the
gateway does not create a second automation. Changing any field makes a new
request.

## The Automations page

**Automations** (left navigation) lists every automation of the signed-in
gateway user. The list is read in full and refreshed every 30 seconds while
the page is visible; **Refresh** reads it at once. Filter by status: All,
Active, Paused, Completed, Failed, Archived. **+ New automation** opens Launch
in Automate mode.

Archived automations are hidden by default; the **Archived (N)** switch lists them
again, and the Archived filter shows only them. Their history stays
readable.

### Rows

Each row shows:

- the title, the state as a word followed by its icon ("Active ▶",
  "Paused ⏸", "Completed", "Failed", "Archived") and, when something needs
  you, a badge such as "2 unseen · 1 waiting for you";
- the run in progress, when there is one ("Run #7 running", "Run #7
  starting", "Run #7 waiting to retry (attempt 2)"), from the gateway's
  current occurrence;
- the trigger in words ("Every 8 hours (UTC)", "Every day at 08:00
  (Europe/Paris)" — the gateway's words for every schedule — "By hand",
  "When mail arrives in me@example.org", "When Release notes has a new
  item", "When CI hook is called"; never a source id; the gateway's own
  `trigger_text` when it sends one, else the Observer's words from your
  feeds, webhooks and mailboxes); for an automation fed
  by what arrives, "runs when something new arrives" and "last: today 15:13";
  otherwise the next
  run with how far away it is ("2026-10-09 08:00 Europe/Paris (in 13 h)": the
  gateway's own next run, in the automation's time zone, never computed by the
  Observer; shown also while a run is in progress; "none while paused" when
  paused), and the last
  finished run's number and status ("#3 completed", "#2 failed after 3
  attempts", or "no runs yet");
- an excerpt of the last answer.

The open automation folds its workspaces under **Workspaces** (one line: the
gateway's summary for the stored choice, verbatim). Its header names the flow
(**Flow: Release digest**), the trigger in words and **Browse its files**;
the flow's id, the folder's path and the revision are under **Details**. Its
runs read as a conversation: see [Runs as a conversation](#runs-as-a-conversation).

Row controls, each an icon then its name. Hovering a control shows what it
does (the shared AbstractUIC hint, the same text in every AbstractFramework
client); a disabled control first says why. **Refresh** (↻) and **New automation** (+) sit in the
list's header; the result of a row action shows at the top of the list for a
few seconds, with a dismiss button:

| Control | What it does |
| --- | --- |
| **Active** switch | On: the automation runs on its schedule. Off: paused, scheduled runs are skipped; switching it on again re-arms the schedule, and the ticks that passed while paused are not run. Once the automation ended or is archived, the switch is unavailable and shows why (next to it on touch screens, in its tooltip with a mouse). |
| **Run now** (the play-in-a-circle icon) | Runs one occurrence immediately instead of waiting for the schedule. The schedule does not move: the next scheduled run keeps its time, and if that time comes while this run is still going, the scheduled run starts right after it. A manual run does not count toward a run limit. It also works while paused, and the automation stays paused ("Run now sent to “…”; it stays paused."). In a Growing automation, later runs see it in their history. It is disabled while a run is in progress (the gateway's current occurrence; the last run's status is never used for this). Its tooltip says all this, with the next scheduled time. |
| **Edit** | Opens the automation with its Edit form already open, prefilled and focused (see [Edit](#edit)). |
| **Discuss** | Opens a chat with a fork of the automation at its latest finished run, on this page (see [Discuss a result](#discuss-a-result)). |
| **Archive…** (the icon at the end of the row) | Asks first ("Its history stays readable; it will not run again."), then stops the automation for good. |

Commands are accepted by the gateway and applied moments later. The page
reads the list again right away and twice more over the next few seconds, so
a new state appears without a manual refresh.

### When the gateway refuses a command

Errors are shown as one sentence plus the gateway's own message. The ones you
are most likely to meet are conflicts (HTTP 409):

| Code | What the Observer says | What to do |
| --- | --- | --- |
| `automation_busy` | "An occurrence is already running or queued. Wait for it to finish." | Wait, or use **Stop current** in the panel. |
| `revision_conflict` | "The automation changed since this view loaded. Reload it, then try again." | Reopen the automation and edit it again. |
| `invalid_state` | "The automation's current state does not allow this." | For example resuming an archived automation. |
| `identity_conflict` | "This request id was already used for a different request." | Submit again; the form mints a new id for changed fields. |

Other codes: `unauthorized` ("Sign in to the gateway to manage
automations."), `forbidden`, `automation_not_found` ("This automation does
not exist (or is not yours)."), `occurrence_not_found`, `invalid_request`,
`invalid_definition`, `unsupported_feature`, `unknown_trigger_source`.

## The automation panel

Select a row to open its panel (the panel area reads "Loading…" until the
selected automation arrives).

### The automation's files

**Files** in the panel reads **Browse its files** (hover it for the folder's
path; the path is also under **Details**); clicking it browses the automation's folder on the gateway host, from any browser, above the panel: open a
sub-folder, **Open** a file in a new tab, or download it. **Workspace** in a
run's details does the same for that run's folder. HTML, SVG and other text
files open as plain text (their source), never as a page. The folder is read through the gateway
(`GET /api/gateway/runs/{automation_id}/workspace`, `/workspace/files`,
`/workspace/content`), with your gateway credentials and the gateway's
workspace policy: entries its deny rules keep out are counted under the list,
never shown.

### Definition and controls

The top of the panel shows **Flow** (the flow's name), **When** (the trigger
in words), **Context**, **Now** (while a run is in progress), **Next run**,
**Runs**, **Files** and **Attention**, then the **Active** switch and the controls **Run now**, **Stop current**, **Edit** and **Archive…** (each an
icon then its name; the tooltip says what it does, and a disabled one first says why), then the
**Details** card (one click opens it: the workflow id, task, trigger, context,
tools, retries, the folder's path and the revision). While paused, the panel reminds you: "Paused: scheduled runs
are skipped. Run now works and keeps it paused." What a control did ("Automation
paused.", "Run requested.") shows next to the controls for a few seconds, with
a dismiss button.

- **Stop current** cancels the occurrence in progress (or its pending
  retry); it ends as `cancelled`, quietly, and the schedule continues.

### Edit

**Edit** — on the row or in the panel — opens the Edit form in place of the
Definition card, prefilled with the automation as it is now and with the
title field focused:

| Field | What it changes |
| --- | --- |
| **Flow** | The flow used for future runs, by its name (a flow that runs by itself by its trigger). |
| **Title** | The automation's name. |
| **Task** | The instruction every run receives (the workflow's `prompt` input). |
| **Repeat every (UTC)** | The interval, in minutes, hours or days (interval schedules only). For an email trigger: **Check for new mail every** (never under 60 seconds). |
| **When** (Daily · Weekly · Monthly) | A calendar automation's rule: the kind, the days or day of the month, and the time. It keeps the automation's own time zone and limits; the line under it is the gateway's sentence, "in Europe/Paris (this automation's time zone)". |
| **Context** | Independent (each run starts fresh) or growing (each run sees the previous runs). |
| **Tools** | Select the available tools, then choose whether to run without asking or ask before each tool call. |
| **Email** | **Email result** and **Recipients** (with a usable account; an option already on can always be turned off). |

Above the panel, while the Edit form is open, the automation's **Workspaces**
show as the same chooser as in Launch → Automate, with the stored choice. Each
change there is checked by the gateway first and then saved at once as one
revision (`PATCH /api/gateway/automations/{id}` with `expected_revision`;
"Each change is saved at once as a new revision; it applies from the next
run."); a refused change shows the gateway's sentence with "Not saved." and
nothing is stored. **Use my default** removes the stored choice. The Edit form
can still be saved after such a change: it moves past the revisions this page
made itself, never past another client's. With the form closed, the detail
shows the one line **Workspaces: <summary>**.

**Save changes** sends only what changed, once (`PATCH
/api/gateway/automations/{id}` with `expected_revision`), closes the form and
says "Saved; applies from the next run."; a new interval never fires ticks
that already passed. **Cancel** or Escape closes the form. A concurrent change
is refused with `revision_conflict` instead of being overwritten. The
automation's folder is the gateway's and is not editable.

### Runs as a conversation

Every run of the automation (an **occurrence**) is shown as a chat pair,
oldest first:

- the **trigger turn**: **Run #3 · on schedule · today 08:00** (or "run by
  hand", "new mail", "something arrived"); for a run fed by mail, a feed or a
  webhook, a card with what arrived, **Release notes · 1 new item: “Release
  0.13” · 15:13** (read once from the run's `input_data.event`; a console test
  reads **Test event**); then the task the run received. A flow with no task
  (it reads only what arrived) shows no empty bubble. When the run's text is
  the runtime's framing of what arrived, the turn shows the task alone, and
  the whole text the agent received (the trigger header, the events and their
  JSON) is behind **What the agent received**;
- the **answer turn**: the status and finish time, then the answer, any
  notification, the failure and any artifacts the run produced;
- **After the run**, under the answer (see below).

Occurrences are quiet unless they need you:

| State | Shown as |
| --- | --- |
| Quiet (completed normally) | plain answer; "completed after N attempts" when it was retried |
| Notified | a **Notified** badge and the notification's title and text |
| Failed | **Failed after N attempts**, with the reason code and message |
| Waiting | **Waiting for you**, with the wait in place (see below) |
| Running | **Running**, "Running…" instead of an answer |

A failed run that is not the newest is hidden with its task behind one line
at the top of the chat, **28 failed runs hidden, 12 new · Show** (panel-chat
0.9.17); **Show** brings them back. The choice is one for the Observer (every
chat), remembered per account in this browser, hidden until you choose. Hidden
runs you had not seen count as seen once that line has been on screen. Every
chat has two round buttons at the bottom right while you scroll, to go to its
beginning or end.

A **Needs attention** section above the timeline lists the notifications,
failures and waits you have not seen yet. Opening an automation marks the
items it displays as seen (`POST /api/gateway/automations/{id}/seen` with the
last displayed item); anything beyond the displayed items stays unseen.
**Load earlier occurrences (N more)** pages back in time.

### After the run

Under each run's answer, **After the run** says what happened once the run
ended, read from the gateway (`GET /api/gateway/runs/{run_id}/after`; framework
[ADR-0041](https://github.com/lpalbou/AbstractFramework/blob/main/docs/adr/0041-no-hidden-effects-after-a-flow.md)):

- **What arrived** ("4 new emails: “O” from … and 3 more") and the **Note**
  its On Flow End recorded;
- **Notified**: the alert it raised and where it came from: **Notify me**, **Publish to
  channel, with Alert on**, an older flow's notify on On Flow End, **The run
  failed**, **Email me when done**, or a question or approval waiting for you
  on one of its steps;
- each delivery: the channel (Console, Tray, Watch, Phone, Email, …), its
  route (push notification, shown by the app, email; the console's listing is
  its delivery) and device, "sent" or "not delivered: <reason>", and the
  time ("No delivery recorded yet." while none is);
- when nothing rang, why: "Nothing to notify: the title was empty.",
  "Nothing to notify: the run did not reach a Notify me step." (the flow has
  none, or this run ended on a path without one), "Still running:
  nothing has been sent yet."

A spinner shows until the gateway answered. A failed read is tried three
times (1 s, then 3 s apart) before the section says "Could not read what
happened after the run" with **Retry**; a gateway without the route ends
there too. Deliveries land a few seconds after the run ends, so the section
reads again, every 3 seconds, a few times, while they are being recorded.
AbstractFlow's run window shows the same section.

### Answering a run that waits for you

A waiting occurrence shows what it waits for, and the answer is sent in the
form its kind requires:

| Wait kind | Shown as | You answer with | Sent as |
| --- | --- | --- | --- |
| `ask_user` (**Question for you**) | the question and its choices | a choice or free text | `{response}` |
| `tool_approval` | the tool calls to approve, each with its name and JSON arguments | **Approve** or **Deny** | `{approved: true \| false}` |
| `event` | "The run waits for an event." | a JSON payload, **Send event** | `{payload}` |

When a tool approval does not list its tool calls, the panel says so and asks
you to open the run before approving. An event payload that is not valid JSON
is refused before anything is sent. A wait of any other kind is shown with "This kind of wait (…) cannot
be answered here; open the run."

The answer uses the same `resume` command
(`POST /api/gateway/commands`, `{wait_key, payload}`) that the Board and the
run view send. After "Answer sent.", the occurrence continues and the panel
refreshes.

### Run details, ledger and workspace

**Run details** under each occurrence shows the run id and the number of
attempts, with:

- **Open run ledger**: opens the run in **Observe** (timeline, ledger,
  provider calls, graph);
- **Ledger (JSON)**: the gateway's raw ledger for that run, opened in a new
  tab through your connection (artifacts open the same way; HTML and SVG as
  text);
- **Workspace**: browse the run's folder (see [The automation's files](#the-automations-files)).

### Discuss a result

**Discuss** on a row, or **Discuss this run** on a finished run, opens a chat
in place of the panel. Your first message starts a new conversation from run
#N with the automation's history (runs 1 to N) in context; every later message
is the next turn of that conversation, answered with the same model.
The chat is the shared AbstractUIC chat (the one AbstractCode uses): replies
stream in, tool approvals and questions are answered in the chat, and
**Stop** ends the turn in progress. The button with the automation's title
returns to its panel.

The chat reads the conversation from the gateway's replay view (AbstractGateway
0.17.0 or later: `GET /api/gateway/runs/{id}/view` and its stream), the one
reconstruction of the run every client shows; a line under the chat says so.
With an older gateway it rebuilds the run from the ledger in the browser, and
the line says that instead.

- The discussion works in its **own writable workspace**.
- The automation's folder is **mounted read-only** in it for the file tools,
  so it can read what the runs produced (shell commands are not sandboxed; see
  below).
- Nothing is written back into the automation's session: the automation and
  its next runs never see the discussion.

**Its files** and **Automation files** in the chat's header browse the
discussion's own workspace (`workspace_root`) and the automation's folder
mounted read-only (`mounted_workspace`), as described in
[The automation's files](#the-automations-files).

The read-only mount is enforced for file tools: they refuse to write into the
automation's folder. Shell commands are **not** sandboxed, so a command the
discussion runs could still change files there; approve such commands with
that in mind.

Discuss is available once the occurrence has finished, and also on an
archived automation (its history is kept).

## Automation runs elsewhere in the Observer

The gateway attributes every run it lists (`role`, `session_kind`,
`automation_id`, `occurrence_index`). The Observer tags runs from these fields
only; a workflow name never makes a run an automation run.

- **Board**: an automation run's card carries a `run #N` tag and an
  **Automation** button that opens its automation on the Automations page. An
  automation between runs is not a card; it lives on the Automations page.
  Waits of an occurrence (questions, tool approvals with their tool calls)
  can be answered from the Board's **Needs you** lane as for any run.
- **Observe**: in the run navigator, occurrences are grouped under their
  automation, which reads as its title (tag `automation`); discussions are
  tagged `discussion` and legacy schedules `legacy schedule`.
- **System → Activity**: **Scheduled** lists runs waiting for a time
  (an automation waiting for its next run, legacy schedules); **Subflows /
  external events** lists runs waiting on a child workflow or an event.

## Legacy schedules

Schedules created with `POST /runs/schedule` before automations existed are
listed with a `legacy` tag and keep their own controls: an **Active** switch (off = suspended), **Run now** (while not suspended), **Open run**, and
**Recreate as automation**. Their run view also keeps **Edit schedule**.

**Recreate as automation** (on the row, in the legacy panel and in the run
view) opens **Launch → Automate** prefilled with the schedule's workflow,
inputs, interval, run limit, end time and context (a schedule that shared
context becomes **Growing**). The legacy schedule is not changed: it keeps
running until you suspend it. An interval that an automation cannot express
(milliseconds, fractions, seconds that are not whole minutes) is left for you
to choose, and a note above the form says so.

## Developing against a stub gateway

`scripts/automations_stub_server.mjs` is a stub gateway for the Automations
routes. It serves the ui-kit's canonical automation fixtures
(`../abstractuic/ui-kit/scripts/fixtures/automations/`), enforces the answer
shape of each wait kind, and applies commands, so you can work on the page
without a real gateway:

```bash
node scripts/automations_stub_server.mjs --port 18951
```

The automations tests (`src/ui/automations.test.tsx`) start it in-process.
See [development.md](development.md).

## Where the code lives

- `src/ui/automate_form.tsx`: the When, Context, Tools, Workspaces (slot) and
  Email fields and the Title and limits section;
- `src/ui/automation_workspaces.tsx`: an automation's Workspaces (the run-level
  chooser, the revision for a change, the one line);
- `src/ui/automations.ts`: the rules (workflow choice incl. `@default`, the
  create body, row controls, run tags, the capability gate, the legacy
  prefill, typed wait answers) and the page controller;
- `src/ui/automations_page.tsx`: the page, its rows and the panel wiring
  (`ObserverAutomationPanel`: the kit panel with panel-chat's renderers, plus
  After the run under each answer);
- `src/ui/after_the_run.tsx`: **After the run** (the read with its tries and
  re-reads, and its sentences);
- `src/ui/automation_discussion.tsx`: the discussion chat (panel-chat's
  `WorkflowChat`, `WorkflowSessionController` and `presentInteraction` over
  the Observer's gateway client);
- the folder browser is panel-chat's `WorkspaceBrowser`, fed by
  `GatewayClient.fetch_gateway`;
- the panel itself is the ui-kit's `AutomationPanel`
  (`@abstractframework/ui-kit`), shared with AbstractAssistant;
- `src/ui/run_tree.ts`: navigator grouping.

Changing workflows preserves the task, portable agent settings, selected tools and result-email
recipients. The new workflow supplies its input defaults. If additional required inputs are
missing, the form refuses the change; configure those inputs when creating a new automation
or choose a compatible workflow.

## Growing context limit

These options require AbstractGateway 0.11.3 or later.

Choose **Growing** to set **Max growing context (tokens)** when creating or editing an
automation. The default is 50,000; enter `30000` for a 30,000-token history budget.
The limit is hidden for **Independent** runs. Changing it affects subsequent occurrences;
already admitted occurrences retain their history for retries. History retains whole turns,
including the newest turn even when that turn alone exceeds the budget.

This budget limits inherited history at the start of a run. New messages, tool results,
system instructions and generated output can increase the model’s working context beyond it.
It is not a per-call context or memory limit.

The API field is `context.growing.max_tokens`, a positive integer. Existing definitions
that omit it retain the 50,000-token default.
