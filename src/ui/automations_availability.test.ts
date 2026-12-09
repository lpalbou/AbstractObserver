// "Sign in to a gateway to use automations." only when signed out: a signed-in page whose
// capability read is still in flight (a busy gateway answers it in up to 30 s) or being retried
// says it is checking; once read, the capability's own answer.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  AUTOMATIONS_CAP_RETRY_MS,
  AUTOMATIONS_CHECKING_REASON,
  AUTOMATIONS_SIGN_IN_REASON,
  automations_availability_shown,
  automations_capability,
} from "./automations";

describe("automations_availability_shown", () => {
  it("says sign in only when signed out", () => {
    expect(automations_availability_shown(false, null)).toEqual({ available: false, reason: AUTOMATIONS_SIGN_IN_REASON });
    expect(automations_availability_shown(false, { available: true, reason: "" })).toEqual({ available: false, reason: AUTOMATIONS_SIGN_IN_REASON });
  });

  it("says it is checking while signed in and the capability is not read yet", () => {
    const shown = automations_availability_shown(true, null);
    expect(shown).toEqual({ available: false, reason: AUTOMATIONS_CHECKING_REASON });
    expect(shown.reason).not.toMatch(/sign in/i);
  });

  it("shows the capability's answer once read", () => {
    const on = automations_capability({ capabilities: { contracts: { common: { automations: { available: true } } } } });
    expect(automations_availability_shown(true, on)).toEqual({ available: true, reason: "" });
    const off = automations_capability({ capabilities: { contracts: { common: { automations: { available: false } } } } });
    expect(automations_availability_shown(true, off).available).toBe(false);
    expect(automations_availability_shown(true, off).reason).toMatch(/turned off/);
  });

  it("retries a failed read with growing delays", () => {
    expect(AUTOMATIONS_CAP_RETRY_MS.length).toBeGreaterThan(1);
    for (let i = 1; i < AUTOMATIONS_CAP_RETRY_MS.length; i += 1) expect(AUTOMATIONS_CAP_RETRY_MS[i]).toBeGreaterThan(AUTOMATIONS_CAP_RETRY_MS[i - 1]);
  });
});

describe("app wiring", () => {
  const app = readFileSync(join(__dirname, "app.tsx"), "utf8");

  it("never starts from the sign-in sentence, and shows the derived availability everywhere", () => {
    expect(app).not.toMatch(/useState<[^>]*>\(\{\s*available: false,\s*reason: "Sign in/);
    expect(app).toMatch(/available=\{automations_avail\}/);
    expect(app).not.toMatch(/automations_cap\.(available|reason)/);
  });

  it("reads the capability on its own, not behind the runs listing, and forgets it on disconnect", () => {
    expect(app).toMatch(/void read_automations_capability\(gateway_for_connect, epoch, \+\+automations_cap_chain_ref\.current\)/);
    expect(app).toMatch(/discovery_epoch_ref\.current \+= 1;\s*automations_cap_chain_ref\.current \+= 1;\s*set_automations_cap\(null\);/);
  });

  it("keeps refreshing while a failed capability read is retried, never after the gateway's own 'off'", () => {
    expect(app).toMatch(/keepPolling=\{gateway_connected && automations_cap\?\.read_failed === true\}/);
    expect(app).toMatch(/read_failed: true/);
    const page = readFileSync(join(__dirname, "automations_page.tsx"), "utf8");
    expect(page).toMatch(/!\(props\.available\.available \|\| props\.keepPolling\)/);
  });
});
