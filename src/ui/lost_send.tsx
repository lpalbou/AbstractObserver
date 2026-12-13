/**
 * A message the Automations page could not send after the person left it (closed the discussion,
 * or opened another page, while it was being sent): panel-chat's "Not sent" lived in the chat that
 * is gone, so the app keeps it and the page shows it, with the words and a way back.
 */
import React from "react";

export type LostSend = {
  automation_id: string;
  automation_title: string;
  /** The run a discussion's first message forks; null for "Talk about its latest run". */
  occurrence_index: number | null;
  text: string;
  reason: string;
};

/** One per message: the automation, the run it was written for (or the talk), the words. */
export function lost_send_key(l: Pick<LostSend, "automation_id" | "occurrence_index" | "text">): string {
  return JSON.stringify([l.automation_id, l.occurrence_index ?? "talk", l.text.trim()]);
}

/** Keeps a lost message once: the same message lost again (a Retry failed again) replaces it. */
export function keep_lost_send(list: readonly LostSend[], lost: LostSend): LostSend[] {
  const key = lost_send_key(lost);
  return list.some((l) => lost_send_key(l) === key) ? list.map((l) => (lost_send_key(l) === key ? lost : l)) : [...list, lost];
}

/** The list without that message (opened, dismissed, or the same words went). */
export function drop_lost_send(list: readonly LostSend[], key: string): LostSend[] {
  return list.filter((l) => lost_send_key(l) !== key);
}

export function LostSendNote(props: { lost: LostSend; on_open(): void; on_dismiss(): void }): React.ReactElement {
  const { lost } = props;
  const where = lost.occurrence_index === null ? `“${lost.automation_title}”` : `the discussion of run #${lost.occurrence_index} of “${lost.automation_title}”`;
  return (
    <div className="observe_context_card error" role="alert" data-lost-send="true">
      Your message to {where} was not sent: {lost.reason} Your words: “{lost.text}”.{" "}
      <button type="button" className="btn btn_sm" data-action="lost-send-open" onClick={props.on_open}>
        Open it
      </button>{" "}
      <button type="button" className="btn btn_sm" data-action="lost-send-dismiss" onClick={props.on_dismiss}>
        Dismiss
      </button>
    </div>
  );
}

/** A refusal's sentence (an Error, the gateway's `{message}` / `detail`), never "[object Object]". */
export function lost_reason(e: unknown): string {
  if (e instanceof Error && e.message) return e.message;
  const o = e as { message?: unknown; detail?: unknown } | null;
  if (o && typeof o.message === "string" && o.message) return o.message;
  if (o && typeof o.detail === "string" && o.detail) return o.detail;
  return String(e);
}

/**
 * Whether the messages kept for a person go when the account becomes `next`: only when ANOTHER
 * account signs in. A reconnect passes through no account ("") and keeps them.
 */
export function kept_words_dropped(kept_for: string, next: string): boolean {
  return Boolean(kept_for) && Boolean(next) && kept_for !== next;
}
