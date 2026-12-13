import React from "react";

import { ChatMessageCard, type ChatUnsent } from "@abstractframework/panel-chat";

import type { RunChatHistoryReport } from "../lib/types";

export type { RunChatHistoryReport };

/**
 * The run "Ask" chat's history contract (ADR-0026, operator ruling 2026-09-28).
 *
 * The Observer sends the WHOLE chat: no message count, no character cut. The
 * gateway bounds it with the runtime's one history window (the newest whole
 * messages up to 50,000 tokens) and returns the window's receipt as
 * `history`; the Observer shows it when older messages were not replayed.
 */

/** One message of the Ask chat. `unsent`: a question the gateway refused, shown by panel-chat as
 * "Not sent" with the reason and Retry / Edit / Delete; the model never read it. */
export type RunChatRow = { id: string; role: "user" | "assistant"; content: string; ts: string; unsent?: ChatUnsent };

/**
 * Every message of the chat plus the new question, as the gateway's
 * `messages`. A question that was not sent (`unsent`) never reached the
 * model: it is not sent back as history.
 */
export function run_chat_history(
  messages: ReadonlyArray<{ role: string; content: string; unsent?: unknown }>,
  question: { role: string; content: string }
): Array<{ role: string; content: string }> {
  return [...messages.filter((m) => !m.unsent), question].map((m) => ({ role: m.role, content: m.content }));
}

function sent(row: RunChatRow): RunChatRow {
  const { unsent: _unsent, ...rest } = row;
  return rest;
}

/**
 * The chat while `question` is asked, and what the model reads: the question goes last (a Retry
 * moves it there, "Sending…") so its answer follows it; the history is every sent message before it.
 */
export function run_chat_asking(rows: readonly RunChatRow[], question: RunChatRow): { rows: RunChatRow[]; history: Array<{ role: string; content: string }> } {
  const others = rows.filter((m) => m.id !== question.id);
  const asked = sent(question);
  return {
    rows: [...others, question.unsent ? { ...asked, unsent: { reason: question.unsent.reason, sending: true } } : asked],
    history: run_chat_history(others, asked),
  };
}

/**
 * The gateway answered: the question is sent and the answer follows it. When the chat no longer
 * holds the question (the person looked at another run and came back before the reply), both come
 * back at the end: a reply is never dropped.
 */
export function run_chat_answered(rows: readonly RunChatRow[], question: RunChatRow, answer: RunChatRow): RunChatRow[] {
  if (!rows.some((m) => m.id === question.id)) return [...rows, sent(question), answer];
  return [...rows.map((m) => (m.id === question.id ? sent(m) : m)), answer];
}

/**
 * The gateway refused: the question is "Not sent" with the gateway's reason (Retry asks it again),
 * in its place, or at the end when the chat no longer holds it: a refusal is never silent.
 */
export function run_chat_refused(rows: readonly RunChatRow[], question: RunChatRow, reason: string): RunChatRow[] {
  if (!rows.some((m) => m.id === question.id)) return [...rows, { ...sent(question), unsent: { reason } }];
  return rows.map((m) => (m.id === question.id ? { ...sent(m), unsent: { reason } } : m));
}

/** On leaving a run: its questions not sent join what is kept for it (once each), to come back with it. */
export function run_chat_stash(kept: readonly RunChatRow[], rows: readonly RunChatRow[]): RunChatRow[] {
  const unsent = rows.filter((m) => m.unsent && !m.unsent.sending);
  return [...kept.filter((k) => !unsent.some((u) => u.id === k.id)), ...unsent];
}

/** What a saved or exported discussion holds: the messages that were sent (a question not sent is not one). */
export function run_chat_sent_messages(rows: readonly RunChatRow[]): Array<{ role: "user" | "assistant"; content: string; ts: string }> {
  return rows.filter((m) => !m.unsent).map((m) => ({ role: m.role, content: m.content, ts: m.ts }));
}

/** Edit on a question not sent: its words join the message box after what is typed there (as the kit's Edit). */
export function run_chat_edit_draft(current: string, words: string): string {
  return current.trim() ? `${current.trimEnd()}\n${words}` : words;
}

function count(n: unknown): number {
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
}

/** The note for a reply whose older history was not replayed, or null when all of it was. */
export function history_replay_note(history: RunChatHistoryReport | null | undefined): string | null {
  const dropped = count(history?.dropped_messages);
  if (!history || dropped <= 0) return null;
  const replayed = count(history.replayed_messages);
  const tokens = count(history.dropped_tokens);
  const budget = count(history.max_tokens);
  const parts = [
    `Earlier messages not replayed: ${dropped.toLocaleString("en-US")}${tokens ? ` (~${tokens.toLocaleString("en-US")} tokens)` : ""}.`,
    `The model read the newest ${replayed.toLocaleString("en-US")} message${replayed === 1 ? "" : "s"}` +
      (budget ? ` (history window: the most recent ${budget.toLocaleString("en-US")} tokens of whole messages).` : "."),
  ];
  if (history.oversize_turn_kept) parts.push("Your latest message alone is larger than the window; it was sent whole.");
  return parts.join(" ");
}

/** The replay note as a chat notice card (shared panel-chat primitive), or nothing. */
export function RunChatReplayNote(props: { history: RunChatHistoryReport | null | undefined }): React.ReactElement | null {
  const note = history_replay_note(props.history);
  if (!note) return null;
  return <ChatMessageCard message={{ role: "system", level: "info", title: "History", content: note }} />;
}
