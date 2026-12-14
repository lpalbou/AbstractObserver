/**
 * A discussion with a fork of an automation, IN PLACE on the Automations page
 * (operator report 2026-09-28: Discuss switched to the Observe tab instead of
 * opening a chat). The chat is panel-chat's shared `WorkflowChat` driven by
 * its `WorkflowSessionController` — the same stack AbstractCode's chat uses —
 * over this Observer's gateway connection.
 *
 * - Draft: nothing exists yet; the first message forks the automation at
 *   occurrence N (`POST /automations/{id}/discuss`).
 * - Active: the session's latest run is shown with every earlier turn (the
 *   history bundle's session turns); a later message starts the next turn
 *   with `POST /runs/start {session_id}` on the discussion's own workflow.
 *   The gateway re-stamps each turn (own writable workspace, the
 *   automation's folder read-only, strict history).
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { readAloudPhase } from "@abstractframework/panel-chat";

import {
  WorkflowChat,
  WorkspaceBrowser,
  createReplayViewTransport,
  presentInteraction,
  useWorkflowSession,
  workflowPendingInteraction,
  workflowSourceLabel,
  type WorkflowTransport,
} from "@abstractframework/panel-chat";
import { Icon, gatewayApiPath, randomId, type DiscussResponse } from "@abstractframework/ui-kit";

import type { GatewayClient } from "../lib/gateway_client";
import { VoiceDictate, use_observer_voice, use_read_aloud, use_voice_defaults, use_voice_prefs } from "./observer_voice";
import { discussion_identity, unsent_left_behind, type ShowErrors, type UnsentList } from "./chat_state";
import type { ChatUnsentCopy } from "@abstractframework/panel-chat";

export const OBSERVER_CLIENT_ID = "abstractobserver";

/**
 * panel-chat's transport over the Observer's gateway client. `replayView` (panel-chat 0.6.0):
 * the chat renders the gateway's replay view (`GET runs/{id}/view` + its stream, AbstractGateway
 * 0.17.0) instead of rebuilding the run from ledger records; on an older gateway the controller
 * keeps its ledger fold and says so (`snapshot.source`, `sourceReason`).
 */
export function observer_workflow_transport(
  gw: Pick<GatewayClient, "get_run" | "get_run_history_bundle" | "get_ledger" | "stream_ledger" | "submit_command" | "fetch_gateway">,
): WorkflowTransport {
  return {
    replayView: createReplayViewTransport({ fetch: (path, init) => gw.fetch_gateway(gatewayApiPath(path), init) }),
    getRun: (id) => gw.get_run(id),
    getHistory: (id) => gw.get_run_history_bundle(id, { include_subruns: true, include_session: true, ledger_mode: "full" }),
    getLedger: (id, after, signal) => gw.get_ledger(id, { after, limit: 200, signal }),
    streamLedger: (id, after, onStep, signal, onOpen) => gw.stream_ledger(id, { after, on_step: onStep, signal, on_open: onOpen }),
    submitCommand: (command) => gw.submit_command(command),
  };
}

/** `bundle@version:flow` → the `/runs/start` target of the discussion's next turn. */
export function discussion_turn_target(workflow_id: string): { bundle_id: string; flow_id: string } {
  const wid = String(workflow_id || "").trim();
  const i = wid.indexOf(":");
  if (i <= 0 || i === wid.length - 1) throw new Error(`The discussion's workflow id ${JSON.stringify(wid)} is not bundle@version:flow; its next turn cannot be started.`);
  return { bundle_id: wid.slice(0, i), flow_id: wid.slice(i + 1) };
}

export type OpenDiscussion = {
  automation_id: string;
  automation_title: string;
  occurrence_index: number;
  /** Set once the fork exists (the gateway's answer to `/discuss`). */
  session?: DiscussResponse;
  /** Words to put in the message box when it opens (a message that could not be sent, reopened). */
  initial_draft?: string;
};

const TERMINAL = new Set(["completed", "failed", "cancelled"]);

export function AutomationDiscussion(props: {
  gateway: GatewayClient;
  discussion: OpenDiscussion;
  /** Forks the automation (the page controller's `discuss`). */
  /** Forks the run; `identity` is this discussion's (its first message's attempt and its "Not sent"). */
  on_fork(automation_id: string, occurrence_index: number, prompt: string, identity: string): Promise<DiscussResponse>;
  /** Leaving a discussion that never started: its messages not sent (they cannot come back with it). */
  on_left_unsent?(copies: ChatUnsentCopy[]): void;
  on_close(): void;
  connected: boolean;
  /** The session whose media run holds dictation until the discussion's own session exists. */
  voice_session_id?: string;
  /** Earlier errors shown (the app's one choice); absent = the kit's own, hidden. */
  show_errors?: ShowErrors;
  /** The app's list of messages not sent: a message not sent here survives closing the discussion. */
  unsent?: UnsentList;
}): React.ReactElement {
  const { gateway, discussion } = props;
  const transport = useMemo(() => observer_workflow_transport(gateway), [gateway]);
  const [run_id, set_run_id] = useState<string>(discussion.session?.run_id || "");
  const [draft, set_draft] = useState(discussion.initial_draft ?? "");
  const [starting, set_starting] = useState(false);
  const [files, set_files] = useState<"" | "own" | "mounted">("");
  const { controller, snapshot } = useWorkflowSession({ transport, runId: run_id, enabled: props.connected, clientId: OBSERVER_CLIENT_ID });
  const session = discussion.session;
  // Its identity for the kit: the session it was opened on, or a draft id of its own that it keeps
  // after its first message forks the run (its "Not sent" messages stay with it).
  const [identity] = useState(() => discussion_identity(discussion.session?.session_id, randomId()));
  const left = useRef({ started: Boolean(session), unsent: props.unsent, on_left: props.on_left_unsent });
  left.current = { started: left.current.started || Boolean(session), unsent: props.unsent, on_left: props.on_left_unsent };
  useEffect(() => () => {
    const { started, unsent, on_left } = left.current;
    const copies = unsent_left_behind(unsent?.initial ?? [], identity, started);
    if (!copies.length) return;
    on_left?.(copies);
    unsent?.on_change([], identity);
  }, [identity]);
  const running = Boolean(run_id) && !TERMINAL.has(snapshot.status) && snapshot.status !== "idle";
  const pending = workflowPendingInteraction(snapshot);

  // Voice: the kit stack over this connection — dictation fills the draft, each
  // reply has a speaker (sentence-chunked streaming), Read aloud speaks new replies.
  const [voice_prefs] = use_voice_prefs();
  const voice_defaults = use_voice_defaults(props.connected ? gateway : null, props.connected);
  const [voice_error, set_voice_error] = useState("");
  const voice = use_observer_voice({
    gateway: props.connected ? gateway : null,
    session_id: session?.session_id || props.voice_session_id || "",
    prefs: voice_prefs,
    on_error: set_voice_error,
    on_transcript: (text) => set_draft((prev) => (prev.trim() ? `${prev.trimEnd()}\n${text}` : text)),
  });
  const latest_reply = useMemo(() => {
    for (let i = snapshot.messages.length - 1; i >= 0; i -= 1) {
      const m = snapshot.messages[i];
      if (m.role !== "assistant" || m.live) continue;
      return { key: String(m.id || ""), text: String(m.content || "") };
    }
    return null;
  }, [snapshot.messages]);
  use_read_aloud(voice, voice_prefs.read_aloud === true, latest_reply, `discussion:${session?.session_id || props.voice_session_id || ""}`, readAloudPhase(snapshot.status, starting));
  const speak_state = (m: { id?: string }) => (voice.tts_playback.key && voice.tts_playback.key === String(m.id || "") ? voice.tts_playback.status : "idle");

  const send = async (text: string) => {
    const prompt = text.trim();
    if (!prompt) return;
    set_starting(true);
    try {
      if (!session) {
        const r = await props.on_fork(discussion.automation_id, discussion.occurrence_index, prompt, identity);
        set_run_id(r.run_id);
      } else {
        const workflow_id = String(snapshot.run?.workflow_id || "");
        const target = discussion_turn_target(workflow_id);
        const next = await gateway.start_run(target.flow_id, { prompt }, { bundle_id: target.bundle_id, session_id: session.session_id });
        set_run_id(next);
      }
      // Only while the box still holds these words (a Retry never erases what was typed since).
      set_draft((cur) => (cur.trim() === prompt ? "" : cur));
    } finally {
      set_starting(false);
    }
  };

  const header = (
    <div className="discussion_head">
      <button type="button" className="btn btn_sm" data-action="discussion-back" onClick={props.on_close} title={`Back to ${discussion.automation_title}`}>
        <Icon name="chevronRight" size={13} className="flip_x" /> {discussion.automation_title}
      </button>
      <span className="discussion_title">
        <Icon name="chat" size={15} /> Discussion — fork at #{discussion.occurrence_index}
      </span>
      <span className="pane_spacer" />
      {session ? (
        <>
          <button type="button" className={`btn btn_sm${files === "own" ? " active" : ""}`} data-action="discussion-files" onClick={() => set_files(files === "own" ? "" : "own")} title={session.workspace_root}>
            <Icon name="folder" size={14} /> Its files
          </button>
          <button type="button" className={`btn btn_sm${files === "mounted" ? " active" : ""}`} data-action="automation-files" onClick={() => set_files(files === "mounted" ? "" : "mounted")} title={session.mounted_workspace}>
            <Icon name="folder" size={14} /> Automation files
          </button>
        </>
      ) : null}
    </div>
  );

  return (
    <section className="pane auto_detail auto_discussion" data-discussion-session={session?.session_id || undefined}>
      {files && session ? (
        <WorkspaceBrowser
          fetchGateway={gateway.fetch_gateway}
          runId={files === "own" ? session.run_id : discussion.automation_id}
          title={files === "own" ? "Discussion files" : "Automation files"}
          note={files === "own" ? "The discussion's own writable folder." : "Mounted read-only for the discussion's file tools; nothing is written back."}
          onClose={() => set_files("")}
          refreshKey={snapshot.status}
        />
      ) : null}
      <WorkflowChat
        header={header}
        // The conversation: the fork's session once it exists, else the draft of a fork at run N.
        conversationKey={identity}
        {...(props.show_errors ?? {})}
        {...(props.unsent ? { initialUnsent: props.unsent.initial, onUnsentChange: props.unsent.on_change } : {})}
        messages={snapshot.messages}
        draft={draft}
        onDraftChange={set_draft}
        onSend={send}
        busy={running || starting}
        busyLabel={starting ? (session ? "Starting…" : "Forking the automation…") : pending ? "Waiting for you" : "Working…"}
        onCancel={running ? () => controller.cancel() : undefined}
        stopState={snapshot.stop ?? null}
        disabled={!props.connected}
        interaction={presentInteraction(pending, controller, { records: snapshot.records, currentRun: snapshot.run })}
        placeholder={session ? "Ask a follow-up…" : `Ask about run #${discussion.occurrence_index}…`}
        emptyState={
          <div className="help_text muted discussion_intro">
            A new conversation from run #{discussion.occurrence_index} with the automation's history (runs 1–{discussion.occurrence_index}). It works in its own folder;
            it can read the automation's files but not change them (by the file tools; shell commands are not sandboxed), and nothing is written back into the
            automation.
          </div>
        }
        composerTrailingActions={
          <VoiceDictate
            voice={voice}
            defaults={voice_defaults.value}
            prefs={voice_prefs}
            blocked={!props.connected ? "Connect to the gateway first." : null}
            error={voice_error}
          />
        }
        messageProps={
          voice.tts_supported
            ? {
                onSpeakToggle: (m) => {
                  set_voice_error("");
                  void voice.toggle_tts(String(m.id || ""), String(m.content || ""));
                },
                getSpeakState: speak_state,
              }
            : undefined
        }
        footer={
          <>
            {snapshot.error ? <div className="observe_context_card error" role="alert">{snapshot.error}</div> : null}
            {snapshot.source ? (
              <div className="help_text muted discussion_source" data-source={snapshot.source} title={snapshot.sourceReason || undefined}>
                {workflowSourceLabel(snapshot)}
              </div>
            ) : null}
          </>
        }
      />
    </section>
  );
}
