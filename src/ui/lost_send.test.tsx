import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { GatewayClient } from "../lib/gateway_client";
import { AutomationDiscussion } from "./automation_discussion";
import { fork_left } from "./automations_page";
import { LostSendNote, drop_lost_send, keep_lost_send, kept_words_dropped, lost_reason, lost_send_key, type LostSend } from "./lost_send";

describe("a message the Automations page could not send after the person left it", () => {
  it("says where it was going, why and the words, with Open it and Dismiss", () => {
    const html = renderToStaticMarkup(
      <LostSendNote lost={{ automation_id: "a1", automation_title: "Inbox triage", occurrence_index: 5, text: "And the run before?", reason: "The gateway is unavailable.", }} on_open={() => undefined} on_dismiss={() => undefined} />,
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain("Your message to the discussion of run #5 of “Inbox triage” was not sent: The gateway is unavailable.");
    expect(html).toContain("“And the run before?”");
    expect(html).toContain('data-action="lost-send-open"');
    expect(html).toContain('data-action="lost-send-dismiss"');
    expect(lost_reason({ message: "Refused." })).toBe("Refused.");
    expect(lost_reason({ detail: "Busy." })).toBe("Busy.");
  });

  it("a fork's failure is kept when its discussion is gone (page left, closed, or another opened since)", () => {
    expect(fork_left(3, { opened: 3 }, true)).toBe(false);
    expect(fork_left(3, null, true)).toBe(true);
    expect(fork_left(3, { opened: 4 }, true)).toBe(true);
    expect(fork_left(3, { opened: 3 }, false)).toBe(true);
  });

  it("Open it reopens the discussion with the words in its message box", () => {
    const gateway = new GatewayClient({ base_url: "http://gw.test", auth_token: "" });
    const html = renderToStaticMarkup(
      <AutomationDiscussion gateway={gateway} connected={false} on_fork={async () => { throw new Error("not called"); }} on_close={() => undefined}
        discussion={{ automation_id: "a1", automation_title: "Inbox", occurrence_index: 5, initial_draft: "And the run before?" }} />,
    );
    expect(html).toMatch(/<textarea[^>]*>And the run before\?<\/textarea>/);
  });
});

describe("lost messages: each once, never one that went or was dismissed", () => {
  it("a Retry that fails again replaces its note; the same words sent later remove it", () => {
    const lost = (text: string, reason: string, occurrence_index: number | null = 5): LostSend => ({ automation_id: "a1", automation_title: "Inbox", occurrence_index, text, reason });
    let list = keep_lost_send([], lost("And the run before?", "busy"));
    list = keep_lost_send(list, lost(" And the run before? ", "still busy"));
    expect(list.map((l) => l.reason)).toEqual(["still busy"]);
    list = keep_lost_send(list, lost("What changed?", "busy", null));
    expect(list).toHaveLength(2);
    list = drop_lost_send(list, lost_send_key({ automation_id: "a1", occurrence_index: 5, text: "And the run before?" }));
    expect(list.map((l) => l.text)).toEqual(["What changed?"]);
  });
});

describe("kept words and the account", () => {
  it("a reconnect (no account for a moment) keeps them; only another account drops them", () => {
    const me = JSON.stringify(["https://gw", "direct"]);
    expect(kept_words_dropped(me, "")).toBe(false);
    expect(kept_words_dropped(me, me)).toBe(false);
    expect(kept_words_dropped("", me)).toBe(false);
    expect(kept_words_dropped(me, JSON.stringify(["https://gw", "bob"]))).toBe(true);
  });
});
