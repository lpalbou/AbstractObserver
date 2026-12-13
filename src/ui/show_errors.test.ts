import { describe, expect, it } from "vitest";

import { read_show_errors, show_errors_key, show_errors_scope, write_show_errors } from "./show_errors";

function memory() {
  const store = new Map<string, string>();
  return { store, storage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) } };
}

describe("the chats' earlier errors: one choice per account in this browser", () => {
  it("hidden by default; Show is remembered for that account (gateway + user) only", () => {
    const { storage } = memory();
    const me = show_errors_scope("https://gw.example", "alice");
    const other_user = show_errors_scope("https://gw.example", "bob");
    const other_gateway = show_errors_scope("https://other.example", "alice");
    expect(read_show_errors(me, storage)).toBe(false);
    write_show_errors(me, true, storage);
    expect(read_show_errors(me, storage)).toBe(true);
    expect(read_show_errors(other_user, storage)).toBe(false);
    expect(read_show_errors(other_gateway, storage)).toBe(false);
    write_show_errors(me, false, storage);
    expect(read_show_errors(me, storage)).toBe(false);
  });

  it("not signed in: nothing is saved; a browser that keeps nothing never throws", () => {
    const { store, storage } = memory();
    expect(show_errors_scope("https://gw.example", "  ")).toBe("");
    write_show_errors("", true, storage);
    expect(store.size).toBe(0);
    const refusing = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } };
    const me = show_errors_scope("https://gw.example", "alice");
    expect(() => write_show_errors(me, true, refusing)).not.toThrow();
    expect(read_show_errors(me, refusing)).toBe(false);
    expect(show_errors_key(me)).toBe(`abstractobserver_show_errors:${me}`);
  });
});
