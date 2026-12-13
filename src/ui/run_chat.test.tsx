import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GatewayClient } from "../lib/gateway_client";
import { RunChatReplayNote, history_replay_note, run_chat_answered, run_chat_asking, run_chat_edit_draft, run_chat_history, run_chat_refused, run_chat_sent_messages, run_chat_stash, type RunChatRow } from "./run_chat";

function conversation(turns: number): Array<{ role: "user" | "assistant"; content: string }> {
  const out: Array<{ role: "user" | "assistant"; content: string }> = [];
  for (let i = 0; i < turns; i++) {
    out.push({ role: "user", content: `question-${i}` });
    out.push({ role: "assistant", content: `answer-${i} ` + "x".repeat(i === 1 ? 40_000 : 10) });
  }
  return out;
}

describe("run Ask chat history (ADR-0026: no caps; the gateway applies the 50k-token window)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends every message of the chat, whole, plus the new question", () => {
    const chat = conversation(30); // 60 messages: the old code sent only the last 20
    const question = { role: "user", content: "the-newest-question" };
    const sent = run_chat_history(chat, question);
    expect(sent).toHaveLength(61);
    expect(sent[0]).toEqual({ role: "user", content: "question-0" });
    expect(sent[3].content.length).toBe("answer-1 ".length + 40_000);
    expect(sent[60]).toEqual(question);
  });

  it("the client posts the whole history and returns the gateway's history receipt", async () => {
    const posted: any[] = [];
    const history = { replayed_messages: 12, dropped_messages: 49, dropped_tokens: 61234, max_tokens: 50000 };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: any) => {
        posted.push(JSON.parse(init.body));
        return new Response(JSON.stringify({ ok: true, run_id: "r1", provider: "p", model: "m", generated_at: "t", answer: "a", history }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      })
    );
    const client = new GatewayClient({ base_url: "http://gw.test", auth_token: "" });
    const messages = run_chat_history(conversation(30), { role: "user", content: "q" });
    const res = await client.run_chat("r1", { messages });
    expect(posted[0].messages).toEqual(messages);
    expect(res.history).toEqual(history);
  });

  it("says how many earlier messages were not replayed, and nothing when all were", () => {
    const note = history_replay_note({ replayed_messages: 12, dropped_messages: 49, dropped_tokens: 61234, max_tokens: 50000 });
    expect(note).toContain("Earlier messages not replayed: 49 (~61,234 tokens).");
    expect(note).toContain("The model read the newest 12 messages");
    expect(note).toContain("the most recent 50,000 tokens");
    expect(history_replay_note({ replayed_messages: 61, dropped_messages: 0 })).toBeNull();
    expect(history_replay_note(undefined)).toBeNull();
    expect(history_replay_note({ replayed_messages: 1, dropped_messages: 2, oversize_turn_kept: true })).toContain("sent whole");
  });

  it("a question that was not sent is never sent back to the model as history", () => {
    const chat = [
      { role: "user", content: "why did it stop?", unsent: { reason: "Gateway request timed out" } },
      { role: "user", content: "what did it read?" },
      { role: "assistant", content: "Two files." },
    ];
    const sent = run_chat_history(chat, { role: "user", content: "and then?" });
    expect(sent).toEqual([
      { role: "user", content: "what did it read?" },
      { role: "assistant", content: "Two files." },
      { role: "user", content: "and then?" },
    ]);
  });

  const row = (id: string, role: "user" | "assistant", content: string, extra: Partial<RunChatRow> = {}): RunChatRow => ({ id, role, content, ts: "t", ...extra });

  it("a refused question stays the person's message, Not sent with the gateway's reason; no error message is added", () => {
    const q = row("q1", "user", "why did it stop?");
    const asking = run_chat_asking([row("a0", "assistant", "hello")], q);
    expect(asking.rows.map((m) => m.id)).toEqual(["a0", "q1"]);
    expect(asking.history).toEqual([{ role: "assistant", content: "hello" }, { role: "user", content: "why did it stop?" }]);
    const refused = run_chat_refused(asking.rows, q, "Gateway request timed out");
    expect(refused).toEqual([row("a0", "assistant", "hello"), row("q1", "user", "why did it stop?", { unsent: { reason: "Gateway request timed out" } })]);
  });

  it("Retry asks the same question once: it moves to the end, Sending…, its answer follows it, never a duplicate", () => {
    const q = row("q1", "user", "why did it stop?", { unsent: { reason: "timed out" } });
    const chat = [q, row("q2", "user", "what did it read?"), row("a2", "assistant", "Two files.")];
    const asking = run_chat_asking(chat, q);
    expect(asking.rows.map((m) => m.id)).toEqual(["q2", "a2", "q1"]);
    expect(asking.rows[2].unsent).toEqual({ reason: "timed out", sending: true });
    expect(asking.history.at(-1)).toEqual({ role: "user", content: "why did it stop?" });
    expect(asking.history.filter((m) => m.content === "why did it stop?")).toHaveLength(1);
    const answered = run_chat_answered(asking.rows, q, row("a1", "assistant", "It hit the tool budget."));
    expect(answered.map((m) => m.id)).toEqual(["q2", "a2", "q1", "a1"]);
    expect(answered[2].unsent).toBeUndefined();
    // Refused again: still one bubble, Not sent with the new reason.
    const again = run_chat_refused(asking.rows, q, "Gateway unavailable");
    expect(again.filter((m) => m.id === "q1")).toEqual([row("q1", "user", "why did it stop?", { unsent: { reason: "Gateway unavailable" } })]);
  });

  it("ask on run A, look at run B, back to A before the reply: a refusal or an answer still shows", () => {
    const q = row("q1", "user", "why did it stop?");
    // Back on A the chat holds what A kept (here nothing): the reply lands after it, never dropped.
    expect(run_chat_refused([], q, "timed out")).toEqual([row("q1", "user", "why did it stop?", { unsent: { reason: "timed out" } })]);
    expect(run_chat_answered([row("k", "user", "kept", { unsent: { reason: "x" } })], q, row("a1", "assistant", "It hit the budget.")).map((m) => m.id)).toEqual(["k", "q1", "a1"]);
    // Refused twice: still one bubble.
    const twice = run_chat_refused(run_chat_refused([], q, "timed out"), q, "refused again");
    expect(twice).toEqual([row("q1", "user", "why did it stop?", { unsent: { reason: "refused again" } })]);
  });

  it("leaving a run keeps its questions not sent, once each; a question being retried is not one", () => {
    const chat = [row("q1", "user", "a", { unsent: { reason: "x" } }), row("a1", "assistant", "b"), row("q2", "user", "c", { unsent: { reason: "y", sending: true } })];
    const kept = run_chat_stash([], chat);
    expect(kept.map((m) => m.id)).toEqual(["q1"]);
    expect(run_chat_stash(kept, chat).map((m) => m.id)).toEqual(["q1"]);
  });

  it("a saved or exported discussion holds only what was sent: a question not sent never reaches the model on reload", () => {
    const chat = [row("q1", "user", "first"), row("a1", "assistant", "answer"), row("q2", "user", "lost", { unsent: { reason: "x" } })];
    expect(run_chat_sent_messages(chat)).toEqual([{ role: "user", content: "first", ts: "t" }, { role: "assistant", content: "answer", ts: "t" }]);
  });

  it("a chat holding only questions not sent has nothing to save or export (Save and Export stay off)", () => {
    expect(run_chat_sent_messages([row("q1", "user", "lost", { unsent: { reason: "x" } }), row("q2", "user", "lost too", { unsent: { reason: "y" } })])).toHaveLength(0);
  });

  it("Edit on a question not sent puts its words after what is typed, never over it", () => {
    expect(run_chat_edit_draft("", "why did it stop?")).toBe("why did it stop?");
    expect(run_chat_edit_draft("and the files ", "why did it stop?")).toBe("and the files\nwhy did it stop?");
  });

  it("renders the note as a panel-chat notice card", () => {
    const html = renderToStaticMarkup(<RunChatReplayNote history={{ replayed_messages: 12, dropped_messages: 49, max_tokens: 50000 }} />);
    expect(html).toContain("Earlier messages not replayed: 49");
    expect(html).toContain("History");
    expect(renderToStaticMarkup(<RunChatReplayNote history={{ replayed_messages: 3, dropped_messages: 0 }} />)).toBe("");
  });

});
