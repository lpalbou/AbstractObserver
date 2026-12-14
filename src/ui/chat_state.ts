/**
 * What the Observer's chats share with the app (no component here): the earlier-errors choice, the
 * one list of messages not sent, and the identity of a draft discussion.
 */
import { ChatSendAttempts, type ChatUnsentCopy } from "@abstractframework/panel-chat";

/** The chats' earlier-errors choice (panel-chat `useStoredShowErrors`): the pair a chat takes. */
export type ShowErrors = { showErrors: boolean; onShowErrorsChange: (show: boolean) => void };

/** The messages not sent, every chat's (the app's one list, panel-chat `onUnsentChange` /
 * `initialUnsent`): a "Not sent" message survives leaving its chat. */
export type UnsentList = { initial: readonly ChatUnsentCopy[]; on_change: (list: ChatUnsentCopy[], conversation: string) => void };

/**
 * A discussion's identity for the kit: its session, or a draft id of its own until its first message
 * forks the run (the same id afterwards, so its messages not sent stay with it; two drafts never share).
 */
export function discussion_identity(session_id: string | undefined, draft_id: string): string {
  return session_id || `draft:${draft_id}`;
}

/** Whether the app's list still holds these words for this chat (the kit keeps its bubble: no note). */
export function list_holds(list: readonly { conversation: string; text: string }[], conversation: string, text: string): boolean {
  return list.some((c) => c.conversation === conversation && c.text.trim() === text.trim());
}

/** Leaving a chat: its messages not sent that cannot come back with it (a discussion that never
 * started), to be kept as the page's note. A started one keeps them in the list. */
export function unsent_left_behind<C extends { conversation: string }>(list: readonly C[], conversation: string, started: boolean): C[] {
  return started ? [] : list.filter((c) => c.conversation === conversation);
}

/**
 * Which send attempts to keep when `conversation`'s unsent list changes (`ChatSendAttempts.retain`):
 * other conversations' untouched; its own only while their message is still there (a Retry may
 * come). A message that went, was deleted or put back in the box is let go.
 */
export function kept_attempt(conversation: string, list: readonly { text: string }[], in_flight: ReadonlySet<string> = new Set()): (key: string) => boolean {
  const keep = new Set(list.map((c) => ChatSendAttempts.keyOf(conversation, c.text)));
  return (key) => {
    // A send still in flight keeps its request id (deleting another message must not forget it).
    if (in_flight.has(key)) return true;
    let scope: unknown;
    try {
      scope = JSON.parse(key)[0];
    } catch {
      return true;
    }
    return scope !== conversation || keep.has(key);
  };
}
