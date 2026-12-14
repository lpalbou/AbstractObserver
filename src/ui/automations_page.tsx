/**
 * The Automations page: one row per automation of the signed-in gateway user
 * (`GET /api/gateway/automations`, full pages, polled every 30 s while the page
 * is visible) and the kit's `AutomationPanel` for the selected one.
 *
 * The list view (`AutomationsListView`) and the panel wiring
 * (`automation_panel_props`) are hook-free so the tests render them in any
 * state and call their handlers without a DOM; `AutomationsPage` only
 * subscribes to the controller and runs the poll timer.
 */
import { LoadingState } from "./loading";
import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";

import {
  AutomationView,
  ChatSendAttempts,
  type AutomationChatProps,
  type ChatUnsentCopy,
  WorkspaceBrowser,
  renderAutomationText,
  type AutomationPanelWithMarkdownProps,
  type GatewayFetch,
  type RunContextReader,
} from "@abstractframework/panel-chat";
import {
  AUTOMATION_EDIT_WORDS,
  AfModal,
  AfSwitch,
  AutomationGroupFold,
  type AutomationHeaderCardProps,
  type OccurrenceRow,
  AutomationStateLabel as KitAutomationStateLabel,
  CONTROL_ICONS,
  CONTROL_LABELS,
  controlHint,
  type ControlId,
  Icon,
  type IconName,
  apiErrorText,
  type AutomationCommandType,
  type AutomationModelPickerOptions,
  type AutomationWorkflowPickerOptions,
  createGatewayModelTransport,
  type AutomationStatus,
  type AutomationSummary,
  type DiscussResponse,
  type ToolCatalogItem,
  type WorkspaceRequest,
  randomId,
} from "@abstractframework/ui-kit";

import { gateway_error, request_words, type GatewayClient, type RunWorkspace } from "../lib/gateway_client";
import { RunSentLine, type RunAfter } from "./after_the_run";
import { AutomationDiscussion, type OpenDiscussion } from "./automation_discussion";
import { kept_attempt, list_holds, type ShowErrors, type UnsentList } from "./chat_state";
import { LostSendNote, drop_lost_send, keep_lost_send, lost_reason, lost_send_key, type LostSend } from "./lost_send";
import { use_observer_voice, use_voice_prefs } from "./observer_voice";
import {
  AUTOMATION_WORKSPACES_TITLE,
  AutomationWorkspacesChooser,
  WorkspaceRevisions,
  use_workspaces_summary,
  workspaces_line,
  automation_workspace,
  save_automation_workspace,
} from "./automation_workspaces";
import { ListDisclosure, useListOpen } from "./list_disclosure";
import {
  discuss_index,
  automation_row_controls,
  LAUNCH_AUTOMATE_HASH,
  archived_count,
  automation_row_view,
  discussion_notice,
  automation_groups,
  poll_automations,
  visible_automations,
  is_legacy_summary,
  legacy_row_controls,
  type AutomationsController,
  type AutomationsState,
  type LegacyAction,
  type RowAction,
} from "./automations";
import "./automations.css";

export type AutomationsHandlers = {
  on_select(id: string): void;
  on_row_action(summary: AutomationSummary, action: RowAction): void;
  on_legacy_action(summary: AutomationSummary, action: LegacyAction): void;
  on_confirm_archive(summary: AutomationSummary): void;
  on_cancel_archive(): void;
  on_status_filter(status: AutomationStatus | ""): void;
  on_refresh(): void;
  on_new(): void;
  on_show_archived(show: boolean): void;
  /** Open or fold the Paused group (ADR 0048). */
  on_show_paused(show: boolean): void;
  /** Open or fold the Failed group (spec A: folding it hides the failed automations). */
  on_show_failed(show: boolean): void;
  /** Dismiss the list's feedback line / error (the page wires these to the controller). */
  on_dismiss_notice?(): void;
  on_dismiss_error?(): void;
};

/** How long the list's feedback line stays (it can also be dismissed). */
export const LIST_NOTICE_MS = 5000;

const STATUS_FILTERS: Array<[AutomationStatus | "", string]> = [
  ["", "All"],
  ["active", "Active"],
  ["paused", "Paused"],
  ["completed", "Completed"],
  ["failed", "Failed"],
  ["archived", "Archived"],
];

/** One name and one icon per action: the kit's (the panel uses the same). */
const ROW_LABELS: Record<RowAction, string> = {
  pause: CONTROL_LABELS.pause,
  resume: CONTROL_LABELS.resume,
  run_now: CONTROL_LABELS.run_now,
  edit: CONTROL_LABELS.revise,
  archive: `${CONTROL_LABELS.archive}…`,
  discuss: CONTROL_LABELS.discuss,
};

export const ROW_ICONS: Record<RowAction, IconName> = {
  pause: CONTROL_ICONS.pause,
  resume: CONTROL_ICONS.resume,
  run_now: CONTROL_ICONS.run_now,
  edit: CONTROL_ICONS.revise,
  archive: CONTROL_ICONS.archive,
  discuss: CONTROL_ICONS.discuss,
};

/** Row action → the kit control whose hint (tooltip + aria-description) it carries. */
const ROW_CONTROL: Record<RowAction, ControlId> = {
  pause: "pause",
  resume: "resume",
  run_now: "run_now",
  edit: "revise",
  archive: "archive",
  discuss: "discuss",
};

const LEGACY_ICONS: Record<LegacyAction, IconName> = {
  legacy_pause: CONTROL_ICONS.pause,
  legacy_resume: CONTROL_ICONS.resume,
  legacy_run_now: CONTROL_ICONS.run_now,
  open_run: "list",
  recreate: "refresh",
};

/** The state as WORD then ICON: the kit's one rendering, in a row field. */
export function AutomationStateLabel(props: { status: AutomationStatus }): React.ReactElement {
  return (
    <span className="auto_state" data-field="state">
      <KitAutomationStateLabel status={props.status} />
    </span>
  );
}

function Fact(props: { icon: IconName; field: string; label: string; children: React.ReactNode; className?: string }): React.ReactElement {
  return (
    <span className={`auto_fact${props.className ? ` ${props.className}` : ""}`} data-field={props.field} title={props.label}>
      <Icon name={props.icon} size={12} />
      <span>{props.children}</span>
    </span>
  );
}

const LEGACY_LABELS: Record<LegacyAction, string> = {
  legacy_pause: "Suspend",
  legacy_resume: "Resume",
  legacy_run_now: "Run now",
  open_run: "Open run",
  recreate: "Recreate as automation",
};

/** What the legacy schedule's switch does (legacy rows have no kit hint). */
const LEGACY_ACTIVE_HINT = "On: the schedule runs at its times. Off: suspended, scheduled runs are skipped until it is on again.";

/**
 * The row's "Active" switch: ON = the schedule runs, OFF = paused. A click
 * requests the other state; unavailable (ended, archived, not permitted) shows
 * the reason as text next to the switch on touch screens (a tap must say why;
 * with a hover-capable fine pointer it is the tooltip, automations.css). While
 * a command is in flight the switch is busy, not unavailable.
 */
export function ActiveSwitch(props: {
  summary: AutomationSummary;
  busy: boolean;
  ctl: { enabled: boolean; reason?: string };
  hint?: string;
  onChange: () => void;
}): React.ReactElement {
  const reason = props.busy || props.ctl.enabled ? null : props.ctl.reason || "Not available now.";
  return (
    <AfSwitch
      variant="sm"
      className="auto_switch"
      action="active"
      id={`auto-active-${props.summary.automation_id}`}
      label={CONTROL_LABELS.active}
      checked={props.summary.status === "active"}
      unavailableReason={reason}
      busy={props.busy}
      hint={props.hint}
      onChange={props.onChange}
    />
  );
}

/** Where the page reads an automation's workspaces for its card: the definition (per revision) and the gateway's dry run. */
export type RowWorkspaces = { request: WorkspaceRequest; connected: boolean; definition(summary: AutomationSummary): Promise<{ target: { input_data?: unknown } } | null> };

function AutomationRow(props: { summary: AutomationSummary; state: AutomationsState; h: AutomationsHandlers }): React.ReactElement {
  const s = props.summary;
  const v = automation_row_view(s, Date.now(), { connections: props.state.trigger_connections, mailboxes: props.state.mailboxes });
  const selected = props.state.selected_id === s.automation_id;
  const busy = props.state.busy;
  // `iconOnly`: the label becomes the button's accessible name and leads its tooltip.
  // `hint`: what the control does (the kit's `controlHint`), the tooltip after the
  // label/reason and the button's aria-description.
  const btn = (key: string, label: string, ctl: { enabled: boolean; reason?: string }, onClick: () => void, extra?: string, icon?: IconName, iconOnly?: boolean, hint?: string) => (
    <button
      key={key}
      type="button"
      className={`btn btn_sm auto_action${iconOnly ? " auto_action_icon" : ""}${extra ? ` ${extra}` : ""}`}
      data-action={key}
      disabled={!ctl.enabled}
      title={[iconOnly ? label : null, ctl.enabled ? null : ctl.reason, hint].filter(Boolean).join("\n") || undefined}
      aria-label={iconOnly ? label : undefined}
      aria-description={hint}
      onClick={onClick}
    >
      {icon ? <Icon name={icon} size={13} /> : null}
      {iconOnly ? null : <span>{label}</span>}
    </button>
  );
  let actions: React.ReactNode;
  if (v.legacy) {
    const c = legacy_row_controls(s, busy);
    // The schedule's on/off state is a switch labelled by the feature
    // (docs/state-toggles.md), never a Suspend/Resume verb swap.
    const toggle: LegacyAction = s.status === "paused" ? "legacy_resume" : "legacy_pause";
    const order: LegacyAction[] = ["legacy_run_now", "open_run", "recreate"];
    actions = [
      <ActiveSwitch key="active" summary={s} busy={busy} ctl={c[toggle]} hint={LEGACY_ACTIVE_HINT} onChange={() => props.h.on_legacy_action(s, toggle)} />,
      // "Recreate as automation" is an icon with its label as tooltip: with its text the row's one
      // line of controls was wider than the list (458 px in a 418 px pane).
      ...order.map((a) => btn(a, LEGACY_LABELS[a], c[a], () => props.h.on_legacy_action(s, a), undefined, LEGACY_ICONS[a], a === "recreate")),
    ];
  } else {
    const c = automation_row_controls(s, busy);
    // Archive (destructive, rare) is the icon at the end of the row.
    // "Active" (on = runs on its schedule, off = paused): the kit's state
    // switch, sending automation.pause / automation.resume.
    const toggle: RowAction = s.status === "active" ? "pause" : "resume";
    const order: RowAction[] = ["run_now", "edit", "discuss", "archive"];
    // A stopped automation the gateway can turn back on: Restart (automation.resume) in place of
    // the dimmed Run now, so it is restarted without opening it (operator 2026-11-28).
    const restart = s.status === "failed" && c.resume.enabled;
    actions = [
      <ActiveSwitch key="active" summary={s} busy={busy} ctl={c.active} hint={controlHint("active", s)} onChange={() => props.h.on_row_action(s, toggle)} />,
      ...order.map((a) =>
        a === "run_now" && restart
          ? btn("restart", AUTOMATION_EDIT_WORDS.failed.restart, c.resume, () => props.h.on_row_action(s, "resume"), "primary", "refresh", false, AUTOMATION_EDIT_WORDS.failed.restart_hint)
          : btn(a, ROW_LABELS[a], c[a], () => props.h.on_row_action(s, a), a === "archive" ? "danger auto_action_end" : undefined, ROW_ICONS[a], a === "archive", controlHint(ROW_CONTROL[a], s)),
      ),
    ];
  }
  const confirming = props.state.confirm_archive_id === s.automation_id;
  return (
    <li className={`auto_row${selected ? " selected" : ""}`} data-automation-id={s.automation_id} data-legacy={v.legacy ? "true" : undefined}>
      <button type="button" className="auto_row_main" onClick={() => props.h.on_select(s.automation_id)} aria-current={selected ? "true" : undefined}>
        <span className="auto_row_title">
          {v.title}
          {v.legacy ? <span className="chip scheduled">legacy</span> : null}
          <AutomationStateLabel status={v.state} />
          {v.attention ? (
            <span className="chip warn auto_row_attention" data-field="attention">
              <Icon name="warning" size={12} /> {v.attention}
            </span>
          ) : null}
        </span>
        <span className="auto_row_facts">
          <Fact icon="refresh" field="cadence" label="When it runs">
            {v.cadence}
          </Fact>
          {v.current ? (
            <Fact icon="loader" field="current" label="Running now" className="auto_row_current">
              {v.current}
            </Fact>
          ) : null}
          <Fact icon="clock" field="next" label={v.listening ? "When it runs" : "Next run"}>
            {v.listening ? v.next_run : `next: ${v.next_run}`}
          </Fact>
          {v.last_status ? (
            <Fact icon="info" field="last-status" label="Last run">
              {v.last_status}
            </Fact>
          ) : null}
        </span>
        {v.last ? (
          <span className="auto_row_excerpt" data-field="excerpt">
            {renderAutomationText(v.last)}
          </span>
        ) : null}
      </button>
      <div className="auto_row_actions" role="toolbar" aria-label={`Controls for ${v.title}`}>
        {actions}
      </div>
      {confirming ? (
        <div className="auto_row_confirm" role="group" aria-label="Confirm archive">
          <span>Archive “{v.title}”? Its history stays readable; it will not run again.</span>
          <button type="button" className="btn btn_sm danger auto_action" data-action="archive-confirm" disabled={busy} onClick={() => props.h.on_confirm_archive(s)}>
            <Icon name="archive" size={13} />
            <span>Archive</span>
          </button>
          <button type="button" className="btn btn_sm auto_action" data-action="archive-cancel" onClick={props.h.on_cancel_archive}>
            <Icon name="x" size={13} />
            <span>Keep it</span>
          </button>
        </div>
      ) : null}
    </li>
  );
}

/** The list half of the page (hook-free). */
export function AutomationsListView(props: {
  state: AutomationsState;
  available: { available: boolean; reason: string };
  h: AutomationsHandlers;
  /** The list disclosure (DESIGN §12); absent = open, no toggle. */
  list?: { open: boolean; on_toggle: () => void };
  /**
   * Kept for hosts that pass it; the cards no longer print the workspace policy (UX review
   * 2026-10-25 #4: it is under the automation's Workspaces disclosure).
   */
  ws?: RowWorkspaces;
}): React.ReactElement {
  const st = props.state;
  const open = props.list ? props.list.open : true;
  const shown = st.error ?? st.list_error;
  const groups = automation_groups(st);
  const rows = (list: AutomationSummary[]) => (
    <ul className="auto_rows">
      {list.map((s) => (
        <AutomationRow key={s.automation_id} summary={s} state={st} h={props.h} />
      ))}
    </ul>
  );
  const err = shown ? apiErrorText(shown) : null;
  return (
    <section className={`pane auto_list${open ? "" : " list_collapsed"}`} aria-label="Automations">
      <div className="pane_header">
        {props.list ? (
          <ListDisclosure open={open} on_toggle={props.list.on_toggle} controls="auto_list_body" title="Automations" count={visible_automations(st).length} />
        ) : (
          <>
            <span className="pane_title">Automations</span>
            <span className="pane_count">{visible_automations(st).length}</span>
          </>
        )}
        <span className="pane_spacer" />
        <select className="seg_select" value={st.status_filter} onChange={(e) => props.h.on_status_filter(e.target.value as AutomationStatus | "")} aria-label="Filter by status">
          {STATUS_FILTERS.map(([v, l]) => (
            <option key={v || "all"} value={v}>
              {l}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="btn btn_sm auto_icon_btn"
          data-action="refresh"
          onClick={props.h.on_refresh}
          disabled={st.loading || !props.available.available}
          title="Refresh"
          aria-label="Refresh"
        >
          <Icon name={st.loading ? "loader" : "refresh"} size={14} />
        </button>
        <a
          className={`btn btn_sm auto_new${props.available.available ? "" : " disabled"}`}
          data-action="new"
          href={LAUNCH_AUTOMATE_HASH}
          aria-disabled={!props.available.available}
          title="New automation: run a flow by itself"
          aria-label="New automation"
          onClick={(e) => {
            e.preventDefault();
            if (props.available.available) props.h.on_new();
          }}
        >
          <Icon name="plus" size={14} />
          <span className="auto_new_label">New automation</span>
        </a>
      </div>
      <div className="pane_body scroll" id="auto_list_body" hidden={!open}>
        {!props.available.available ? (
          <div className="warn_callout" role="note" data-unavailable="true">
            {props.available.reason}
          </div>
        ) : null}
        {err ? (
          <div className="observe_context_card error auto_list_error" role="alert" data-code={shown?.code}>
            <Icon name="error" size={14} />
            <span className="auto_list_msg">
              <strong>{err.title}</strong> <span>{err.detail}</span>
            </span>
            {st.error && props.h.on_dismiss_error ? (
              <button type="button" className="auto_dismiss" data-action="dismiss-error" aria-label="Dismiss" title="Dismiss" onClick={props.h.on_dismiss_error}>
                <Icon name="x" size={12} />
              </button>
            ) : null}
          </div>
        ) : null}
        <div className={`auto_notice${st.notice ? " on" : ""}`} role="status">
          {st.notice ? (
            <>
              <Icon name="check" size={13} />
              <span className="auto_list_msg">{st.notice}</span>
              {props.h.on_dismiss_notice ? (
                <button type="button" className="auto_dismiss" data-action="dismiss-notice" aria-label="Dismiss" title="Dismiss" onClick={props.h.on_dismiss_notice}>
                  <Icon name="x" size={12} />
                </button>
              ) : null}
            </>
          ) : null}
        </div>
        {props.available.available && !st.loaded && st.loading ? <LoadingState what="automations" /> : null}
        {props.available.available && st.loaded && !st.items.length ? (
          <div className="help_text muted" data-empty="automations">No automations yet. Make one in Flow, or press New automation.</div>
        ) : null}
        {archived_count(st) > 0 && st.status_filter !== "archived" ? (
          <div className="auto_show_archived">
            <AfSwitch
              variant="sm"
              action="show-archived"
              label={`Archived (${archived_count(st)})`}
              hint="List archived automations too. Their history stays readable; they do not run."
              checked={st.show_archived}
              onChange={(next) => props.h.on_show_archived(next)}
            />
          </div>
        ) : null}
        {/* Spec A: the main list, then the kit's folds "Failed · N" (open until folded) and
            "Paused · N" (folded until opened); a status filter draws its rows as one list. */}
        {rows(groups ? groups.active.rows : visible_automations(st))}
        {groups ? (
          <>
            <AutomationGroupFold group="failed" count={groups.failed.count} open={st.show_failed} onToggle={props.h.on_show_failed}>
              {rows(groups.failed.rows)}
            </AutomationGroupFold>
            <AutomationGroupFold group="paused" count={groups.paused.count} open={st.show_paused} onToggle={props.h.on_show_paused}>
              {rows(groups.paused.rows)}
            </AutomationGroupFold>
          </>
        ) : null}
      </div>
    </section>
  );
}

export type PanelHostHandlers = {
  on_open_run(run_id: string): void;
  /** Browse a run's folder (the automation id = its controller run). Absent: no folder controls. */
  on_open_workspace?(run_id: string): void;
  /** Opens the gateway console's My email ("Connect a mailbox first — open My email" in the Edit form). */
  on_open_my_email?(): void;
  /** Credentialed gateway request (`GatewayClient.fetch_gateway`): the panel opens a run's ledger and
   * artifacts through it (panel-chat `openGatewayResource`, safe tab-open), never as raw links. */
  fetch_gateway?: GatewayFetch;
  /** A discussion was forked at occurrence `index` (the full gateway answer, both workspace paths included). */
  on_open_session(session: DiscussResponse, notice: string, index: number): void;
  /** `GET /runs/{id}/after` (framework ADR-0041): each finished run's card gains "After the run". Absent: no section. */
  read_run_after?(run_id: string): Promise<RunAfter>;
  /** A run's inputs (`GET runs/{id}/input_data`) and its record (`GET runs/{id}`): each run gains a
   * "Context" button opening what it was given. Absent: the kit's "What the agent received". */
  read_run_context?: RunContextReader;
  /** The chat's voice props for the run cards (the speaker on each answer): the same the page passes
   * to a discussion's chat. Absent: no speaker. */
  message_props?: AutomationPanelWithMarkdownProps["messageProps"];
  /** The Edit form's Model section (provider, model, reasoning over the gateway's discovery routes).
   * ONE object per connection (`automation_model_picker`): the picker re-reads the gateway default
   * whenever `fetchGatewayDefault` changes identity. Absent: no Model section. */
  model_picker?: AutomationModelPickerOptions;
};

/** One model transport per gateway connection (the app keeps one `GatewayClient` per identity). */
const MODEL_PICKERS = new WeakMap<object, AutomationModelPickerOptions>();

/**
 * The kit's model transport (`createGatewayModelTransport`) over this connection's credentialed
 * request (`GatewayClient.fetch_gateway`: base URL + bearer or session CSRF; `path` is the
 * relative "api/gateway/…" path the kit builds). Built once per client and reused on every render,
 * so the picker does not refetch the gateway default in a loop. A refusal is thrown with the
 * gateway's own reason (the picker shows it).
 */
export function automation_model_picker(gateway: Pick<GatewayClient, "fetch_gateway">): AutomationModelPickerOptions {
  const known = MODEL_PICKERS.get(gateway);
  if (known) return known;
  const made = createGatewayModelTransport(async (path) => {
    const r = await gateway.fetch_gateway(path);
    if (!r.ok) throw await gateway_error(r, request_words(path));
    return await r.json();
  });
  MODEL_PICKERS.set(gateway, made);
  return made;
}

/**
 * The kit panel's props for the selected automation, wired to the controller
 * (and through it to the gateway). Null when nothing (non-legacy) is open.
 */
/** The panel's Edit form, driven by the page (a row's Edit opens it at once). */
export type PanelEdit = { open: boolean; on_change(open: boolean): void };

export function automation_panel_props(ctl: AutomationsController, host: PanelHostHandlers, edit?: PanelEdit, revisions?: WorkspaceRevisions): AutomationPanelWithMarkdownProps | null {
  const st = ctl.state;
  const d = st.detail;
  if (!d || is_legacy_summary(d.summary)) return null;
  const id = d.automation_id;
  return {
    summary: d.summary,
    ...(d.definition ? { definition: d.definition } : {}),
    occurrences: d.occurrences,
    triggerSources: st.trigger_sources,
    // Triggers by name: "When Release notes has a new item", "When mail arrives in me@example.org".
    triggerConnections: st.trigger_connections,
    mailboxes: st.mailboxes,
    // What arrived, above each run's task (the runs' `input_data.event`).
    occurrenceEvents: d.occurrence_events,
    busy: st.busy,
    ...(d.error ? { error: d.error } : {}),
    // The panel mints one id per user action and reuses it on retry: forward
    // it so a retried command/discussion is idempotent at the gateway.
    // The Edit form saves after this page's own Workspaces revisions (never past another client's).
    onRevise: async (changes, expected, meta) => {
      if (!revisions) return ctl.revise(id, changes, expected, meta?.command_id);
      const rev = revisions.expected(id, expected);
      const receipt = await ctl.revise(id, revisions.changes(id, changes), rev, meta?.command_id);
      revisions.note(id, rev);
      return receipt;
    },
    onCommand: (type, payload, meta) => ctl.command(id, type as AutomationCommandType, payload as Record<string, any> | undefined, meta?.command_id),
    onDiscuss: async (index, prompt, meta) => {
      const r = await ctl.discuss(id, index, prompt, meta?.request_id);
      host.on_open_session(r, discussion_notice(index, r), index);
      return r;
    },
    onSeen: (cursor) => ctl.seen(id, cursor),
    onLoadMore: () => void ctl.load_more(),
    onOpenRun: (run_id) => host.on_open_run(run_id),
    ...(host.on_open_workspace ? { onOpenWorkspace: host.on_open_workspace } : {}),
    ...(host.fetch_gateway ? { fetchGateway: host.fetch_gateway } : {}),
    // The run cards' speaker: the discussion's voice props (spec F).
    ...(host.message_props ? { messageProps: host.message_props } : {}),
    // The Edit form's Model section; a saved change arrives through onRevise as `changes.target`.
    ...(host.model_picker ? { modelPickerOptions: host.model_picker } : {}),
    onAnswerWait: (run_id, wait_key, payload) => ctl.answer_wait(id, run_id, wait_key, payload as Record<string, any>),
    ...(edit ? { editOpen: edit.open, onEditOpenChange: edit.on_change } : {}),
    // The Edit form offers the email options only with a usable account.
    emailStatus: st.email_status,
    // Round 16: the Edit form's calendar line is the gateway's schedule-preview.
    previewSchedule: ctl.preview_schedule,
    ...(host.on_open_my_email ? { onOpenMyEmail: () => host.on_open_my_email?.() } : {}),
  };
}

/**
 * The flow's name for a person ("Release digest") from the gateway's executable list (the
 * entry whose `bundle@version:flow` is the target's `workflow_id`, else the same bundle and
 * flow); undefined when the list does not have it — the panel then names no flow (its id
 * stays under Details; UX review 2026-10-25 #4).
 */
export function workflow_name_of(
  workflow_id: string | null | undefined,
  entries: ReadonlyArray<{ value: string; bundleId: string; flowId: string; name: string }> | null | undefined,
): string | undefined {
  const id = String(workflow_id || "").trim();
  if (!id || !entries?.length) return undefined;
  const exact = entries.find((e) => e.value === id);
  if (exact?.name) return exact.name;
  const at = id.indexOf("@");
  const colon = id.lastIndexOf(":");
  if (at <= 0 || colon <= at) return undefined;
  const bundle = id.slice(0, at);
  const flow = id.slice(colon + 1);
  return entries.find((e) => e.bundleId === bundle && e.flowId === flow)?.name || undefined;
}

/** The automation's Workspaces for the header's chip (spec G): the gateway's one-line summary, and
 * the chooser it opens in the kit's modal. */
export type ObserverWorkspaces = {
  request: WorkspaceRequest;
  connected: boolean;
  value: RunWorkspace | null;
  /** Re-read the summary when this changes (the automation's revision). */
  refresh_key?: string | number;
  /** The chooser (AutomationWorkspacesChooser), shown in the modal. */
  chooser: React.ReactNode;
};

/**
 * The automation as a chat (operator 2026-11-27: "FOR ALL PURPOSES, AN AUTOMATION MUST READ LIKE A
 * CHAT"): the kit's header card (title + state, the buttons, the parameters as chips that open the
 * Edit form at their section; the Workspaces chip opens the chooser in the kit's modal), then
 * panel-chat's `AutomationChat` (each run's task and answer as the shared chat messages; where a
 * result went, from `GET /runs/{id}/after`, as one line under the answer; Context; "Talk about its
 * latest run" opens a discussion of it here); the page's own notes under the thread.
 */
export function ObserverAutomationView(
  props: AutomationPanelWithMarkdownProps & {
    readRunAfter?: (run_id: string) => Promise<RunAfter>;
    readRunContext?: RunContextReader;
    workspaces?: ObserverWorkspaces;
    /** What needs the person (a message not sent, a speaker that failed): under the thread, in view
     * even when the header is one row (the view's facts would ride behind Controls). */
    notes?: React.ReactNode;
    /** Reads the next older page of runs; absent when there is none (the gateway's `next_cursor`). */
    loadEarlier?: () => Promise<void>;
    /** Earlier failed runs shown (the app's one choice); absent = the kit's own, hidden. */
    showErrors?: ShowErrors;
    /** The app's list of messages not sent: a talk not sent survives leaving this view. */
    unsent?: UnsentList;
    /** A "Talk about its latest run" that failed after this view was gone. */
    onTalkLost?: (text: string, reason: string) => void;
    /** A "Talk about its latest run" that went (a kept copy of the same words is no longer lost). */
    onTalkWent?: (text: string) => void;
  },
): React.ReactElement {
  const { readRunAfter, readRunContext, workspaces, notes, loadEarlier, showErrors, unsent, onTalkLost, onTalkWent, ...p } = props;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [ws_open, set_ws_open] = useState(false);
  const [earlier, set_earlier] = useState(false);
  // "Talk about its latest run": one request id per message and the run it was written for (a Retry is
  // the same request at the same run); let go once the message leaves the unsent list.
  const talks = useRef<ChatSendAttempts<number> | null>(null);
  if (!talks.current) talks.current = new ChatSendAttempts<number>(randomId);
  const talking = useRef(new Set<string>());
  const unsent_now = useRef(unsent?.initial ?? []);
  unsent_now.current = unsent?.initial ?? [];
  const summary = use_workspaces_summary(workspaces?.request ?? null, workspaces?.connected === true, workspaces?.value ?? null, workspaces?.refresh_key);
  const label = summary ?? AUTOMATION_WORKSPACES_TITLE;
  const headerChip = workspaces
    ? {
        label,
        title: `${summary === null ? AUTOMATION_WORKSPACES_TITLE : workspaces_line(summary)}\n${AUTOMATION_EDIT_WORDS.header.workspaces_open}`,
        onClick: () => set_ws_open(true),
      }
    : undefined;
  const renderSent = readRunAfter
    ? (row: OccurrenceRow): React.ReactNode =>
        row.status === "running" || row.status === "admitted" || row.status === "backoff" ? null : (
          <RunSentLine run_id={row.run_id} read={readRunAfter} words={(where) => AUTOMATION_EDIT_WORDS.thread.sent_to.replace("{where}", where)} />
        )
    : undefined;
  // panel-chat's AutomationView: the header card above, the runs below as the one scroll surface
  // keeping most of the height (a one-row header with Controls when the full card would not leave
  // them that); the page's notes under the thread, always in view.
  const header: AutomationHeaderCardProps = {
    summary: p.summary,
    ...(p.definition ? { definition: p.definition } : {}),
    occurrences: p.occurrences,
    triggerSources: p.triggerSources,
    busy: p.busy,
    ...(p.error ? { error: p.error } : {}),
    onRevise: p.onRevise,
    onCommand: p.onCommand,
    ...(p.workflowPickerOptions ? { workflowPickerOptions: p.workflowPickerOptions } : {}),
    ...(p.modelPickerOptions ? { modelPickerOptions: p.modelPickerOptions } : {}),
    ...(p.toolCatalog ? { toolCatalog: p.toolCatalog } : {}),
    emailStatus: p.emailStatus,
    ...(p.onOpenMyEmail ? { onOpenMyEmail: p.onOpenMyEmail } : {}),
    previewSchedule: p.previewSchedule,
    triggerConnections: p.triggerConnections,
    mailboxes: p.mailboxes,
    ...(p.workflowName ? { workflowName: p.workflowName } : {}),
    ...(headerChip ? { headerChip } : {}),
    ...(p.onOpenWorkspace ? { onOpenWorkspace: p.onOpenWorkspace } : {}),
    ...(p.editOpen !== undefined ? { editOpen: p.editOpen, onEditOpenChange: p.onEditOpenChange } : {}),
    renderText: renderAutomationText,
  };
  const chat: AutomationChatProps = {
    summary: p.summary,
    occurrences: p.occurrences,
    ...(loadEarlier
      ? {
          onLoadEarlier: () => {
            set_earlier(true);
            void loadEarlier().finally(() => set_earlier(false));
          },
          loadingEarlier: earlier,
        }
      : {}),
    ...(p.fetchGateway ? { fetchGateway: p.fetchGateway } : {}),
    ...(p.messageProps ? { messageProps: p.messageProps } : {}),
    onTalk: async (text, index) => {
      // A Retry forks the run the words were written for, with the first attempt's request id.
      const a = talks.current!.attempt(p.summary.automation_id, text, index);
      talking.current.add(a.key);
      try {
        const r = await p.onDiscuss(a.data, text, { request_id: a.requestId });
        talks.current!.done(a.key);
        onTalkWent?.(text);
        return r;
      } catch (e) {
        // Gone from the page and no longer held by the kit (a first message): the page's note keeps it.
        if (!mounted.current && !list_holds(unsent_now.current, p.summary.automation_id, text)) onTalkLost?.(text, lost_reason(e));
        throw e;
      } finally {
        talking.current.delete(a.key);
      }
    },
    ...(readRunContext ? { readRunContext } : {}),
    ...(renderSent ? { renderSent } : {}),
    onAnswerWait: (run_id, wait_key, payload) => p.onAnswerWait(run_id, wait_key, payload as Record<string, any>),
    onSeen: p.onSeen,
    ...(showErrors ?? {}),
    ...(unsent
      ? {
          initialUnsent: unsent.initial,
          onUnsentChange: (list: ChatUnsentCopy[], conversation: string) => {
            unsent.on_change(list, conversation);
            talks.current!.retain(kept_attempt(conversation, list, talking.current));
          },
        }
      : {}),
    ...(p.nowMs !== undefined ? { nowMs: p.nowMs } : {}),
    ...(notes ? { footer: notes } : {}),
  };
  return (
    <>
      <AutomationView header={header} chat={chat} />
      {workspaces ? (
        <AfModal open={ws_open} onClose={() => set_ws_open(false)} size="narrow" title={AUTOMATION_WORKSPACES_TITLE} className="auto_workspaces_dialog">
          {workspaces.chooser}
        </AfModal>
      ) : null}
    </>
  );
}

/** The detail half: the kit panel, or the legacy explanation. Hook-free. */
export function AutomationDetailView(props: {
  workflowPickerOptions?: AutomationWorkflowPickerOptions;
  /** The gateway's tool catalog (`normalizeToolCatalog` of discovery/tools): the Edit form offers
   * "Choose per tool". Absent (not read, or refused): the two plain choices only. */
  toolCatalog?: readonly ToolCatalogItem[];
  ctl: AutomationsController;
  host: PanelHostHandlers;
  h: AutomationsHandlers;
  /** What needs the person (a message not sent, the voice error): under the thread. */
  notice?: React.ReactNode;
  edit?: PanelEdit;
  /** The automation's Workspaces: its one line, and the chooser while its Edit form is open. Absent = neither. */
  workspaces?: { request: WorkspaceRequest; connected: boolean; revisions: WorkspaceRevisions };
  /** Earlier failed runs shown (the app's one choice); absent = the kit's own, hidden. */
  show_errors?: ShowErrors;
  /** The app's list of messages not sent. */
  unsent?: UnsentList;
  /** A "Talk about its latest run" that failed after the view was gone. */
  on_talk_lost?: (automation_id: string, automation_title: string, text: string, reason: string) => void;
  on_talk_went?: (automation_id: string, text: string) => void;
}): React.ReactElement {
  const d = props.ctl.state.detail;
  if (!d && props.ctl.state.selected_id) {
    return (
      <section className="pane auto_detail auto_detail_empty" aria-busy="true">
        <LoadingState what="automation" size="block" />
      </section>
    );
  }
  if (!d) {
    return (
      <section className="pane auto_detail auto_detail_empty">
        <div className="help_text muted">Select an automation to read its runs, change it, or talk about a result.</div>
      </section>
    );
  }
  if (is_legacy_summary(d.summary)) {
    const v = automation_row_view(d.summary);
    return (
      <section className="pane auto_detail" data-legacy="true">
        <div className="pane_header">
          <span className="pane_title">{v.title}</span>
          <span className="chip scheduled">legacy</span>
        </div>
        <div className="pane_body">
          <p className="help_text">
            A schedule created before automations ({v.cadence}). It keeps working with its existing controls: suspend, resume, run now and edit the
            interval from its run view. “Recreate as automation” opens Launch → Automate prefilled with its workflow, inputs and interval; the legacy
            schedule is not changed.
          </p>
          <div className="auto_row_actions">
            <button type="button" className="btn btn_sm" data-action="open_run" onClick={() => props.h.on_legacy_action(d.summary, "open_run")}>
              Open run
            </button>
            <button type="button" className="btn btn_sm primary" data-action="recreate" onClick={() => props.h.on_legacy_action(d.summary, "recreate")}>
              Recreate as automation
            </button>
          </div>
        </div>
      </section>
    );
  }
  const ws = props.workspaces;
  const p = automation_panel_props(props.ctl, props.host, props.edit, ws?.revisions);
  const ctl = props.ctl;
  const definition = d.definition;
  const value = automation_workspace(definition);
  // The runs are the shared chat cards (panel-chat's AutomationPanelWithMarkdown); the Workspaces
  // are the header's chip, its chooser in the kit's modal (spec G: one header, no fold above it).
  const workspaces: ObserverWorkspaces | undefined =
    ws && definition
      ? {
          request: ws.request,
          connected: ws.connected,
          value,
          refresh_key: d.summary.revision ?? "",
          chooser: (
            <AutomationWorkspacesChooser
              footer={<p className="help_text muted auto_workspaces_help">Each change is saved at once as a new revision; it applies from the next run.</p>}
              id_prefix={`observer-automation-workspace-${d.automation_id}`}
              connected={ws.connected}
              request={ws.request}
              value={value}
              disabled={ctl.state.busy}
              on_change={(next) => save_automation_workspace(ctl, ws.revisions, { automation_id: d.automation_id, summary: d.summary, definition }, next, randomId())}
            />
          ),
        }
      : undefined;
  // panel-chat's AutomationView: the header card first, the thread second, the page's notes under it.
  return (
    <section className="pane auto_detail auto_detail_chat" data-automation-id={d.automation_id}>
      {p ? (
        <ObserverAutomationView
          {...p}
          {...(props.host.read_run_after ? { readRunAfter: props.host.read_run_after } : {})}
          {...(props.host.read_run_context ? { readRunContext: props.host.read_run_context } : {})}
          {...(workspaces ? { workspaces } : {})}
          workflowName={workflow_name_of(definition?.target.workflow_id, props.workflowPickerOptions?.workflows?.data?.entries)}
          workflowPickerOptions={props.workflowPickerOptions}
          {...(props.toolCatalog ? { toolCatalog: props.toolCatalog } : {})}
          {...(d.next_cursor ? { loadEarlier: () => ctl.load_more() } : {})}
          {...(props.show_errors ? { showErrors: props.show_errors } : {})}
          {...(props.unsent ? { unsent: props.unsent } : {})}
          {...(props.on_talk_lost ? { onTalkLost: (text: string, reason: string) => props.on_talk_lost?.(d.automation_id, d.summary.title, text, reason) } : {})}
          {...(props.on_talk_went ? { onTalkWent: (text: string) => props.on_talk_went?.(d.automation_id, text) } : {})}
          {...(props.notice ? { notes: props.notice } : {})}
        />
      ) : null}
    </section>
  );
}

/** A fork's session goes to the discussion that asked (`opened`), never to one opened since. */
export function with_fork_session<D extends { opened: number }>(now: D | null, opened: number, session: DiscussResponse): (D & { session: DiscussResponse }) | D | null {
  return now && now.opened === opened ? { ...now, session } : now;
}

/** Whether the discussion that forked (`opened`) is gone: the page left, or closed or replaced since. */
export function fork_left(opened: number, now: { opened: number } | null, mounted: boolean): boolean {
  return !mounted || now?.opened !== opened;
}

/** Where a row action goes: Discuss opens a chat with a fork at the latest
 * finished occurrence ON THIS PAGE; Edit selects the automation and opens
 * its Edit form at once, on this page; everything else goes to the app handlers. */
export function route_row_action(
  summary: AutomationSummary,
  action: RowAction,
): { kind: "discuss"; index: number } | { kind: "edit" } | { kind: "forward" } | { kind: "none" } {
  if (action === "edit") return { kind: "edit" };
  if (action !== "discuss") return { kind: "forward" };
  const index = discuss_index(summary);
  return index === null ? { kind: "none" } : { kind: "discuss", index };
}

/** Stateful page: subscribes to the controller, polls while visible; owns the
 * open discussion (a chat in place, never a jump to Observe) and the folder
 * browser toggle. */
export function AutomationsPage(props: {
  workflowPickerOptions?: AutomationWorkflowPickerOptions;
  /** See `AutomationDetailView.toolCatalog`. */
  toolCatalog?: readonly ToolCatalogItem[];
  ctl: AutomationsController;
  gateway: GatewayClient;
  active: boolean;
  available: { available: boolean; reason: string };
  /** Keep the list and the open automation refreshing although `available` is false: the
   * capability read failed (a busy gateway) and is being retried, which says nothing about the
   * automations routes. Only the gateway's own "off" (or no Automations API) stops the poll. */
  keepPolling?: boolean;
  host: PanelHostHandlers;
  h: AutomationsHandlers;
  /** This Observer's own session: its media run holds dictation before a discussion exists. */
  voice_session_id?: string;
  /** The gateway transport for the Workspaces lines and chooser (the kit's request shape). */
  workspace_request?: WorkspaceRequest;
  /** Earlier failed runs and errors shown in the chats (the app's one choice, `useStoredShowErrors`). */
  show_errors?: ShowErrors;
  /** The app's list of messages not sent (kept across pages, dropped at sign-out). */
  unsent?: UnsentList;
  /** A message that could not be sent after the person left it, kept by the app across pages. */
  lost_sends?: readonly LostSend[];
  set_lost_sends?: React.Dispatch<React.SetStateAction<LostSend[]>>;
}): React.ReactElement {
  const ctl = props.ctl;
  const page_mounted = useRef(true);
  useEffect(() => {
    page_mounted.current = true;
    return () => {
      page_mounted.current = false;
    };
  }, []);
  const revisions_ref = useRef<WorkspaceRevisions | null>(null);
  if (!revisions_ref.current) revisions_ref.current = new WorkspaceRevisions();
  const row_ws: RowWorkspaces | undefined = props.workspace_request
    ? { request: props.workspace_request, connected: props.active, definition: (summary) => ctl.definition(summary) }
    : undefined;
  const [list_open, toggle_list] = useListOpen("automations");
  /** A discussion's first message (the fork): a Retry reuses its request id. */
  const forks = useRef<ChatSendAttempts | null>(null);
  if (!forks.current) forks.current = new ChatSendAttempts(randomId);
  const forking = useRef(new Set<string>());
  const unsent_now = useRef(props.unsent?.initial ?? []);
  unsent_now.current = props.unsent?.initial ?? [];
  const [discussion, set_discussion] = useState<(OpenDiscussion & { opened: number }) | null>(null);
  // Each discussion opened has its own number, never reused (not after Back): a fork answering late
  // knows whether its discussion is still the one on screen.
  const discussion_seq = useRef(0);
  const open_discussion = (d: OpenDiscussion) => set_discussion({ ...d, opened: ++discussion_seq.current });
  const discussion_ref = useRef(discussion);
  discussion_ref.current = discussion;
  // One note per message (`keep_lost_send`); gone once opened, dismissed, or the same words went.
  const lost = props.lost_sends ?? [];
  const keep_lost = (l: LostSend) => props.set_lost_sends?.((list) => keep_lost_send(list, l));
  const drop_lost = (key: string) => props.set_lost_sends?.((list) => drop_lost_send(list, key));
  const open_lost = (l: LostSend) => {
    set_files_run("");
    props.h.on_select(l.automation_id);
    // A discussion reopens with the words in its box; a talk's note stays (the chat's box is the kit's).
    if (l.occurrence_index === null) return;
    drop_lost(lost_send_key(l));
    open_discussion({ automation_id: l.automation_id, automation_title: l.automation_title, occurrence_index: l.occurrence_index, initial_draft: l.text });
  };
  /** The run whose folder is open (the automation's own id = its folder), or "". */
  const [files_run, set_files_run] = useState("");
  const files_title = files_run === ctl.state.detail?.automation_id ? "Automation files" : "Run files";
  /** The automation whose Edit form is open, or "". */
  const [edit_id, set_edit_id] = useState("");
  useSyncExternalStore(
    (fn) => ctl.subscribe(fn),
    () => ctl.state,
    () => ctl.state,
  );
  const [visible, set_visible] = useState(() => typeof document === "undefined" || document.visibilityState !== "hidden");
  useEffect(() => {
    const on = () => set_visible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  // Spec C: ONE timer, while the page is shown and visible: 3 s while the open automation has a
  // run in progress (its live line), else the 30 s list poll (`poll_automations`).
  useEffect(() => {
    if (!props.active || !visible || !(props.available.available || props.keepPolling)) return;
    return poll_automations(ctl, { visible: () => document.visibilityState !== "hidden" });
  }, [ctl, props.active, visible, props.available.available, props.keepPolling]);
  const detail = ctl.state.detail;
  // The list's feedback line is brief.
  const notice = ctl.state.notice;
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => ctl.dismiss_notice(), LIST_NOTICE_MS);
    return () => window.clearTimeout(t);
  }, [ctl, notice]);
  // The kit panel's per-occurrence Discuss has already forked when this runs:
  // the chat opens on that session, here.
  // One stable reader per connection (the loader re-reads when this identity changes).
  const read_run_after = React.useCallback((run_id: string) => props.gateway.get_run_after(run_id) as Promise<RunAfter>, [props.gateway]);
  // One stable reader per connection (the Context dialog re-reads when this identity changes).
  const read_run_context = React.useMemo<RunContextReader>(() => ({ input_data: (run_id) => props.gateway.get_run_input_data(run_id), run: (run_id) => props.gateway.get_run(run_id) }), [props.gateway]);
  // Voice (spec F): the run cards get the same voice props as a discussion's chat — a speaker on
  // each answer when the gateway has a voice output.
  const [voice_prefs] = use_voice_prefs();
  const [voice_error, set_voice_error] = useState("");
  const voice = use_observer_voice({ gateway: props.active ? props.gateway : null, session_id: props.voice_session_id || "", prefs: voice_prefs, on_error: set_voice_error, on_transcript: () => {} });
  const message_props: PanelHostHandlers["message_props"] = voice.tts_supported
    ? {
        onSpeakToggle: (m) => {
          set_voice_error("");
          void voice.toggle_tts(String(m.id || ""), String(m.content || ""));
        },
        getSpeakState: (m) => (voice.tts_playback.key && voice.tts_playback.key === String(m.id || "") ? voice.tts_playback.status : "idle"),
      }
    : undefined;
  const host: PanelHostHandlers = {
    ...props.host,
    on_open_workspace: (run_id) => set_files_run((cur) => (cur === run_id ? "" : run_id)),
    fetch_gateway: props.gateway.fetch_gateway,
    read_run_after: read_run_after,
    read_run_context: read_run_context,
    ...(message_props ? { message_props } : {}),
    // The same transport object for this connection on every render.
    model_picker: automation_model_picker(props.gateway),
    on_open_session: (session, notice, index) => {
      props.host.on_open_session(session, notice, index);
      if (!detail) return;
      open_discussion({ automation_id: detail.automation_id, automation_title: detail.summary.title, occurrence_index: index, session });
    },
  };
  const h: AutomationsHandlers = {
    ...props.h,
    on_select: (id) => {
      set_discussion(null);
      set_files_run("");
      if (id !== edit_id) set_edit_id("");
      props.h.on_select(id);
    },
    on_dismiss_notice: () => ctl.dismiss_notice(),
    on_dismiss_error: () => ctl.dismiss_error(),
    on_row_action: (summary, action) => {
      const route = route_row_action(summary, action);
      if (route.kind === "forward") props.h.on_row_action(summary, action);
      else if (route.kind === "edit") {
        set_discussion(null);
        set_files_run("");
        set_edit_id(summary.automation_id);
        props.h.on_select(summary.automation_id);
      } else if (route.kind === "discuss") {
        props.h.on_select(summary.automation_id);
        open_discussion({ automation_id: summary.automation_id, automation_title: summary.title, occurrence_index: route.index });
      }
    },
  };
  return (
    <div className={`page auto_page${list_open ? "" : " list_collapsed"}`}>
      <AutomationsListView state={ctl.state} available={props.available} h={h} list={{ open: list_open, on_toggle: toggle_list }} ws={row_ws} />
      {discussion ? (
        <AutomationDiscussion
          key={discussion.opened}
          gateway={props.gateway}
          discussion={discussion}
          connected={props.active}
          voice_session_id={props.voice_session_id || ""}
          {...(props.show_errors ? { show_errors: props.show_errors } : {})}
          {...(props.unsent
            ? {
                unsent: {
                  initial: props.unsent.initial,
                  on_change: (list: ChatUnsentCopy[], conversation: string) => {
                    props.unsent!.on_change(list, conversation);
                    forks.current!.retain(kept_attempt(conversation, list, forking.current));
                  },
                },
              }
            : {})}
          on_fork={async (automation_id, index, prompt, identity) => {
            // One request id per message of this discussion (its own identity: another draft, or another
            // run, is another fork).
            const a = forks.current!.attempt(identity, prompt);
            const opened = discussion.opened;
            let r: DiscussResponse;
            forking.current.add(a.key);
            try {
              r = await ctl.discuss(automation_id, index, prompt, a.requestId);
            } catch (e) {
              // The discussion was closed (or the page left) meanwhile and the kit no longer holds the
              // words (a first message): the page's note keeps them.
              if (fork_left(opened, discussion_ref.current, page_mounted.current) && !list_holds(unsent_now.current, identity, prompt))
                keep_lost({ automation_id, automation_title: discussion.automation_title, occurrence_index: index, text: prompt, reason: lost_reason(e) });
              throw e;
            } finally {
              forking.current.delete(a.key);
            }
            forks.current!.done(a.key);
            drop_lost(lost_send_key({ automation_id, occurrence_index: index, text: prompt }));
            props.host.on_open_session(r, discussion_notice(index, r), index);
            // Only the discussion that asked gets the session (never one opened since).
            set_discussion((prev) => with_fork_session(prev, opened, r));
            return r;
          }}
          on_close={() => set_discussion(null)}
          on_left_unsent={(copies) => {
            for (const c of copies) keep_lost({ automation_id: discussion.automation_id, automation_title: discussion.automation_title, occurrence_index: discussion.occurrence_index, text: c.text, reason: c.reason });
          }}
        />
      ) : (
        <AutomationDetailView
          workflowPickerOptions={props.workflowPickerOptions}
          {...(props.toolCatalog ? { toolCatalog: props.toolCatalog } : {})}
          ctl={ctl}
          host={host}
          h={h}
          {...(props.show_errors ? { show_errors: props.show_errors } : {})}
          {...(props.unsent ? { unsent: props.unsent } : {})}
          edit={{
            open: !!detail && edit_id === detail.automation_id,
            on_change: (open) => set_edit_id(open && detail ? detail.automation_id : ""),
          }}
          workspaces={props.workspace_request ? { request: props.workspace_request, connected: props.active, revisions: revisions_ref.current } : undefined}
          {...(props.set_lost_sends
            ? {
                on_talk_lost: (automation_id: string, automation_title: string, text: string, reason: string) => keep_lost({ automation_id, automation_title, occurrence_index: null, text, reason }),
                on_talk_went: (automation_id: string, text: string) => drop_lost(lost_send_key({ automation_id, occurrence_index: null, text })),
              }
            : {})}
          notice={
            voice_error || lost.length ? (
              <>
                {lost.map((l) => (
                  <LostSendNote key={lost_send_key(l)} lost={l} on_open={() => open_lost(l)} on_dismiss={() => drop_lost(lost_send_key(l))} />
                ))}
                {voice_error ? (
                  <div className="observe_context_card error" role="alert" data-voice-error="true">
                    {voice_error}
                  </div>
                ) : null}
              </>
            ) : undefined
          }
        />
      )}
      {/* A folder opens in a dialog: in the view's header it would make the header too tall and the
          view would fold it behind Controls (AbstractCode's folder pane does the same). */}
      {files_run && !discussion ? (
        <AfModal open size="wide" className="auto_files_dialog" title={files_title} onClose={() => set_files_run("")}>
          <WorkspaceBrowser fetchGateway={props.gateway.fetch_gateway} runId={files_run} title={files_title} />
        </AfModal>
      ) : null}
    </div>
  );
}
