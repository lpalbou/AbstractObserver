import { describe, expect, it } from "vitest";

import { TalkAttempts } from "./automations";
import { fork_key, with_fork_session } from "./automations_page";

describe("Talk about its latest run: a Retry is the first attempt again", () => {
  it("same words: the run they were written for and the first request id, until they went", () => {
    let n = 0;
    const talks = new TalkAttempts(() => `req-${++n}`);
    const first = talks.attempt("auto-1", 5, "What changed?");
    expect(first).toMatchObject({ index: 5, request_id: "req-1" });
    // A newer run arrived before the Retry: it still forks run 5, with the same id.
    expect(talks.attempt("auto-1", 6, " What changed? ")).toMatchObject({ index: 5, request_id: "req-1" });
    // Other words, or another automation: a new attempt.
    expect(talks.attempt("auto-1", 6, "Something else")).toMatchObject({ index: 6, request_id: "req-2" });
    expect(talks.attempt("auto-2", 6, "What changed?")).toMatchObject({ index: 6, request_id: "req-3" });
    talks.done(first.key);
    expect(talks.attempt("auto-1", 6, "What changed?")).toMatchObject({ index: 6, request_id: "req-4" });
  });

  it("a discussion's fork is keyed by its run (the page's fork_key): the same words at run #6 after a failure at run #5 fork #6", () => {
    let n = 0;
    const forks = new TalkAttempts(() => `req-${++n}`);
    expect(forks.attempt(fork_key("a1", 5), 5, "why?")).toMatchObject({ index: 5, request_id: "req-1" });
    expect(forks.attempt(fork_key("a1", 6), 6, "why?")).toMatchObject({ index: 6, request_id: "req-2" });
    // The same run again (a Retry): the first attempt.
    expect(forks.attempt(fork_key("a1", 5), 5, "why?")).toMatchObject({ index: 5, request_id: "req-1" });
  });

  it("a fork answering late attaches only to the discussion that asked (the page's with_fork_session)", () => {
    const session = { session_id: "s-x", run_id: "r-x" } as never;
    const y = { opened: 4, occurrence_index: 6 };
    expect(with_fork_session(y, 3, session)).toBe(y);
    expect(with_fork_session(null, 3, session)).toBeNull();
    expect(with_fork_session({ opened: 3, occurrence_index: 5 }, 3, session)).toMatchObject({ opened: 3, session });
  });
});
