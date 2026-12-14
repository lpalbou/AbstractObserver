import { describe, expect, it } from "vitest";
import { ChatSendAttempts } from "@abstractframework/panel-chat";

import { discussion_identity, kept_attempt, list_holds, unsent_left_behind } from "./chat_state";
import { with_fork_session } from "./automations_page";

describe("Talk about its latest run: a Retry is the first attempt, until its message leaves the unsent list", () => {
  it("the same words keep the run they were written for and the first request id; a deleted or sent talk is let go", () => {
    let n = 0;
    const talks = new ChatSendAttempts<number>(() => `req-${++n}`);
    expect(talks.attempt("auto-1", "What changed?", 5)).toMatchObject({ requestId: "req-1", data: 5 });
    // A newer run arrived before the Retry: it still asks run 5, with the same id.
    expect(talks.attempt("auto-1", " What changed? ", 6)).toMatchObject({ requestId: "req-1", data: 5 });
    talks.attempt("auto-2", "What changed?", 3);
    // auto-1's list no longer holds it (deleted, or it went): let go; auto-2's attempt is not touched.
    talks.retain(kept_attempt("auto-1", []));
    expect(talks.attempt("auto-1", "What changed?", 7)).toMatchObject({ data: 7 });
    expect(talks.attempt("auto-2", "What changed?", 9)).toMatchObject({ data: 3 });
    // Still in the list: kept.
    talks.retain(kept_attempt("auto-1", [{ text: "What changed?" }]));
    expect(talks.attempt("auto-1", "What changed?", 8)).toMatchObject({ data: 7 });
  });
});

describe("a discussion's identity and its fork", () => {
  it("each draft has its own identity, kept after it starts; a discussion opened on a session uses it", () => {
    expect(discussion_identity(undefined, "d1")).toBe("draft:d1");
    expect(discussion_identity(undefined, "d2")).not.toBe(discussion_identity(undefined, "d1"));
    expect(discussion_identity("s-9", "d1")).toBe("s-9");
    // A Retry in the same draft is the same request; another draft of the same run is another fork.
    let n = 0;
    const forks = new ChatSendAttempts(() => `req-${++n}`);
    expect(forks.attempt("draft:d1", "why?").requestId).toBe("req-1");
    expect(forks.attempt("draft:d1", "why?").requestId).toBe("req-1");
    expect(forks.attempt("draft:d2", "why?").requestId).toBe("req-2");
  });

  it("a send in flight keeps its request id when another message leaves the list", () => {
    const forks = new ChatSendAttempts(() => "req");
    const a = forks.attempt("draft:d1", "in flight");
    forks.retain(kept_attempt("draft:d1", [], new Set([a.key])));
    expect(forks.size).toBe(1);
    forks.retain(kept_attempt("draft:d1", []));
    expect(forks.size).toBe(0);
  });

  it("one message, one place: no note while the kit holds the words; a never-started discussion's messages become notes when left", () => {
    const list = [{ conversation: "draft:d1", text: "why?" }, { conversation: "a1", text: "other" }];
    expect(list_holds(list, "draft:d1", " why? ")).toBe(true);
    expect(list_holds(list, "a1", "why?")).toBe(false);
    expect(unsent_left_behind(list, "draft:d1", false)).toEqual([list[0]]);
    expect(unsent_left_behind(list, "draft:d1", true)).toEqual([]);
  });

  it("answering late attaches only to the discussion that asked (with_fork_session)", () => {
    const session = { session_id: "s-x", run_id: "r-x" } as never;
    const y = { opened: 4, occurrence_index: 6 };
    expect(with_fork_session(y, 3, session)).toBe(y);
    expect(with_fork_session(null, 3, session)).toBeNull();
    expect(with_fork_session({ opened: 3, occurrence_index: 5 }, 3, session)).toMatchObject({ opened: 3, session });
  });
});
