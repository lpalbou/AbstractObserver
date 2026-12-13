/**
 * The chats' earlier errors (panel-chat 0.9.17 hides them behind one line, "28 failed runs hidden ·
 * Show"; the kit stores nothing): ONE choice for every chat of the Observer (an automation's runs, a
 * discussion), remembered per account (gateway + signed-in user) in this browser. Hidden until the
 * person shows them. Every storage access is guarded: a browser that keeps nothing applies the choice
 * for this page view.
 */
import { useCallback, useMemo, useState } from "react";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function default_storage(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** The account a choice belongs to; "" (not signed in) is never saved. */
export function show_errors_scope(gateway_url: string, principal: string): string {
  const user = String(principal || "").trim();
  return user ? JSON.stringify([String(gateway_url || "").trim(), user]) : "";
}

export function show_errors_key(scope: string): string {
  return `abstractobserver_show_errors:${scope}`;
}

export function read_show_errors(scope: string, storage: StorageLike | null = default_storage()): boolean {
  try {
    return Boolean(scope) && storage?.getItem(show_errors_key(scope)) === "1";
  } catch {
    return false;
  }
}

export function write_show_errors(scope: string, show: boolean, storage: StorageLike | null = default_storage()): void {
  if (!scope) return;
  try {
    if (show) storage?.setItem(show_errors_key(scope), "1");
    else storage?.removeItem(show_errors_key(scope));
  } catch {
    // blocked or full storage: the choice lives for this page view only
  }
}

/** The kit's controlled pair (`showErrors` / `onShowErrorsChange`). */
export type ShowErrors = { show: boolean; on_change(show: boolean): void };

export function use_show_errors(scope: string): ShowErrors {
  const saved = useMemo(() => read_show_errors(scope), [scope]);
  const [chosen, set_chosen] = useState<{ scope: string; show: boolean } | null>(null);
  const on_change = useCallback(
    (show: boolean) => {
      set_chosen({ scope, show });
      write_show_errors(scope, show);
    },
    [scope],
  );
  return { show: chosen?.scope === scope ? chosen.show : saved, on_change };
}
