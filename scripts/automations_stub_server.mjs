#!/usr/bin/env node
// Automations v1 stub gateway — contract F of automations-CONTRACTS.md rev 2,
// seeded from the ui-kit's CANONICAL fixtures
// (../abstractuic/ui-kit/scripts/fixtures/automations/*.json, read at start,
// never copied). It exists so the Observer can be built and tested before the
// real gateway routes land; the integration pass against a hermetic gateway
// replaces it (mission G).
//
// It serves only the automation surface plus the two legacy paths the
// Observer uses for automation rows:
//   GET/POST  /api/gateway/automations
//   GET/PATCH /api/gateway/automations/{id}
//   POST      /api/gateway/automations/{id}/commands|discuss|seen
//   GET       /api/gateway/automations/{id}/occurrences|attention
//   GET       /api/gateway/trigger-sources
//   POST      /api/gateway/automations/schedule-preview (round 16; nothing stored)
//   GET       /api/gateway/discovery/capabilities   (contracts.common.automations)
//   POST      /api/gateway/commands                 (legacy types + wait resume)
//   GET       /api/gateway/runs/{id}, /runs/{id}/input_data (legacy rows only)
//   GET       /api/gateway/discovery/providers[/{p}/models], discovery/models/capabilities,
//             config/capability-defaults (the Edit form's Model section)
// Every non-2xx body is the contract envelope {"detail": {reason_code, message, field?, command_id?}}.
// Every request (method, path + query, JSON body) is kept in `requests`, in order.
//
//   GET       /api/gateway/discovery/tools, /bundles, /bundles/{b}/flows/{f}/input_schema,
//             /runs/{id}/after (an occurrence's "After the run": nothing sent)
// Every non-2xx body is the contract envelope (see above).
//
// Usage: `node scripts/automations_stub_server.mjs [--port 18951] [--model-pins] [--failed-live]`
// (logs the URL), or `startAutomationsStub({port: 0, modelPins: true, failedLive: true})` from a test.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const FIXTURES_DIR = resolve(HERE, "../../abstractuic/ui-kit/scripts/fixtures/automations");

export function loadFixture(name) {
  return JSON.parse(readFileSync(resolve(FIXTURES_DIR, `${name}.json`), "utf8"));
}

const DURATION_RE = /^[1-9][0-9]*[smhd]$/;
const UNIT_S = { s: 1, m: 60, h: 3600, d: 86400 };
const clone = (v) => JSON.parse(JSON.stringify(v));
/** A fixture row's copy that keeps the gateway's captured served fields until its trigger or next run changes (round 16). */
const fixtureRow = (s) => Object.defineProperty(clone(s), "_served", { value: servedKey(s), writable: true, enumerable: false });

class ApiFailure extends Error {
  constructor(status, reason_code, message, extra = {}) {
    super(message);
    this.status = status;
    this.detail = { reason_code, message, ...extra };
  }
}

function intervalLabel(every) {
  const m = /^([1-9][0-9]*)([smhd])$/.exec(every);
  const words = { s: ["second", "seconds"], m: ["minute", "minutes"], h: ["hour", "hours"], d: ["day", "days"] };
  if (!m) return `every ${every}`;
  const [one, many] = words[m[2]];
  return Number(m[1]) === 1 ? `every ${one}` : `every ${m[1]} ${many}`;
}

// --- round 16 (R16.1): the served schedule facts ------------------------------------------------
// The real gateway computes them (abstractgateway automation_schedule.py) in the owner's zone; this
// stub's "host" zone is UTC, so a row it creates or changes is described in UTC — no zone arithmetic
// here. Fixture rows keep their captured values until their trigger or next run changes.
const STUB_ZONE = "UTC";
const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const DAY_SHORT = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" };
const DAY_ABBR = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function shortUtc(iso) {
  const d = new Date(Date.parse(iso));
  const p = (n) => String(n).padStart(2, "0");
  return `${DAY_ABBR[d.getUTCDay()]} ${d.getUTCDate()} ${MONTH_ABBR[d.getUTCMonth()]} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}
function cap(t) {
  return t.charAt(0).toUpperCase() + t.slice(1);
}
/** The gateway's rule_text wording (automation_schedule.rule_text), for this stub's UTC rows. */
function stubRuleText(trigger) {
  const c = trigger.config || {};
  if (trigger.source_id === "manual") return "Manual runs only";
  if (trigger.source_id === "email.received") return "When an email arrives";
  const kind = trigger.source_version === 2 ? c.kind : c.every ? "every" : "once";
  const bounds = `${typeof c.count === "number" ? ` · ${c.count} ${c.count === 1 ? "run" : "runs"} max` : ""}${c.until ? ` · until ${shortUtc(c.until)}` : ""}`;
  if (kind === "every") return `${cap(intervalLabel(c.every))} (UTC)${bounds}`;
  if (kind === "once") return c.start_at ? `Once at ${shortUtc(c.start_at)} (${STUB_ZONE})` : c.at ? `Once at ${c.at.replace("T", " ")} (${STUB_ZONE})` : "Once, now";
  const zone = c.time_zone || STUB_ZONE;
  const head =
    kind === "daily"
      ? "Every day"
      : kind === "weekly"
        ? (() => {
            const n = WEEKDAYS.filter((d) => (c.days || []).includes(d)).map((d) => DAY_SHORT[d]);
            return `Every ${n.length === 1 ? n[0] : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`}`;
          })()
        : c.day === "last"
          ? "Monthly on the last day"
          : c.day > 28
            ? `Monthly on day ${c.day} (or the last day)`
            : `Monthly on day ${c.day}`;
  return `${head} at ${c.at} (${zone})${bounds}`;
}
function servedKey(s) {
  return JSON.stringify([s.trigger, s.next_fire_at ?? null]);
}
/** The summary as the gateway serves it: time_zone, schedule_rule_text, schedule_text, next_run_at?, next_run_local?. */
function served(s) {
  const out = clone(s);
  delete out._served;
  if (s._served === servedKey(s)) return out;
  for (const k of ["time_zone", "schedule_rule_text", "schedule_text", "next_run_at", "next_run_local"]) delete out[k];
  const rule = stubRuleText(s.trigger);
  out.time_zone = (s.trigger.source_version === 2 && s.trigger.config?.time_zone) || STUB_ZONE;
  out.schedule_rule_text = rule;
  out.schedule_text = rule;
  if (s.next_fire_at) {
    out.next_run_at = s.next_fire_at;
    out.next_run_local = new Date(Date.parse(s.next_fire_at)).toISOString().replace(/\.000Z$|Z$/, "+00:00");
    out.schedule_text = `${rule} · next ${shortUtc(s.next_fire_at)}`;
  }
  return out;
}

function seqOf(cursor) {
  const m = /^att1:(\d+)$/.exec(String(cursor || ""));
  return m ? Number(m[1]) : null;
}

/** The legacy schedule row comes from the canonical list fixture (captured
 * from abstractgateway 5161785). Its RUN projection (`GET /runs/{id}` and
 * `/runs/{id}/input_data`) is not a fixture: it is built here in the real
 * shape observed on that gateway — `schedule` names the target only by
 * target_bundle_ref / target_flow_id / target_workflow_id. */
export const LEGACY_ID = loadFixture("list").items.find((s) => s.legacy === true)?.automation_id;
if (!LEGACY_ID) throw new Error("list.json has no legacy row; the stub needs one");
export const LEGACY_TARGET = { bundle_id: "acceptance-automations", bundle_version: "1.0.0", flow_id: "echo" };
function legacyRunSeed(summary) {
  const ref = `${LEGACY_TARGET.bundle_id}@${LEGACY_TARGET.bundle_version}`;
  return {
    run: {
      run_id: LEGACY_ID,
      workflow_id: `scheduled:${LEGACY_ID}`,
      status: "waiting",
      is_scheduled: true,
      role: "legacy_schedule",
      session_kind: "automation",
      legacy: true,
      paused: false,
      waiting: { reason: "until", until: summary.next_fire_at ?? null, wait_key: `until:${LEGACY_ID}` },
      schedule: {
        kind: "scheduled_run",
        interval: summary.trigger.config.every,
        repeat_count: null,
        repeat_until: null,
        start_at: null,
        share_context: summary.context_mode === "growing",
        target_workflow_id: `${ref}:${LEGACY_TARGET.flow_id}`,
        target_bundle_ref: ref,
        target_flow_id: LEGACY_TARGET.flow_id,
        created_at: "2026-09-27T06:00:00+00:00",
        updated_at: null,
      },
    },
    input_data: {
      run_id: LEGACY_ID,
      workflow_id: `scheduled:${LEGACY_ID}`,
      bundle_id: LEGACY_TARGET.bundle_id,
      bundle_version: LEGACY_TARGET.bundle_version,
      flow_id: LEGACY_TARGET.flow_id,
      input_data: {
        prompt: "Legacy hourly digest",
        provider: "lmstudio",
        workflow_selection: { workflow_id: `${ref}:${LEGACY_TARGET.flow_id}`, source: "client" },
        _runtime: { thinking: "low" },
      },
    },
  };
}

// --- the Edit form's Model section -----------------------------------------------------------------
// The text-model discovery routes the kit's model transport reads (ui-kit gateway_models.ts):
//   GET discovery/providers?include_models=false           → {items:[{id, label}]}
//   GET discovery/providers/{p}/models?capability_route=…  → {provider, models:[…]}
//   GET discovery/models/capabilities?model_name&provider  → {capabilities, execution:{speculation}}
//   GET config/capability-defaults                         → {routes:[{key, provider, model, source}]}
// With `modelPins` (CLI `--model-pins`) the list gains two automations: one pinned to a model the
// provider no longer lists (the operator's deleted MLX model), one with nothing pinned and one
// pinned to a model of a provider that answers an empty list.
export const STUB_PROVIDERS = [
  { id: "mlx", label: "MLX" },
  { id: "lmstudio", label: "LM Studio" },
  { id: "vllm", label: "vLLM" },
];
export const STUB_MODELS = {
  mlx: ["mlx-community/Qwen3-4B-4bit", "mlx-community/Qwen3-30B-A3B-4bit"],
  lmstudio: ["qwen/qwen3-4b", "qwen/qwen3-30b-a3b"],
  // A provider that answers an empty list without an error (e.g. a server that is still loading).
  vllm: [],
};
export const STUB_TEXT_DEFAULT = { provider: "lmstudio", model: "qwen/qwen3-4b" };
export const REASONING_MODEL = STUB_MODELS.mlx[1];
export const REASONING_LEVELS = ["low", "medium", "high"];
export const MISSING_MODEL = { provider: "mlx", model: "Jundot/Qwen3.8-27B-oQ4e-mtp" };
export const MODEL_PINNED_ID = "a0de1000-0000-5000-8000-000000000001";
export const MODEL_UNPINNED_ID = "a0de1000-0000-5000-8000-000000000002";
export const EMPTY_LIST_MODEL = { provider: "vllm", model: "Qwen/Qwen3-32B" };
export const MODEL_EMPTY_LIST_ID = "a0de1000-0000-5000-8000-000000000003";
if (STUB_MODELS[MISSING_MODEL.provider].includes(MISSING_MODEL.model)) throw new Error("the missing model must not be listed");

function modelPinSeed(automation_id, title, input_data) {
  const at = "2026-09-27T06:00:00Z";
  return {
    summary: {
      automation_id,
      title,
      status: "active",
      trigger: { binding_id: `${automation_id.slice(0, -4)}b0b0`, source_id: "schedule", source_version: 1, config: { start_at: at, anchor: at, every: "1d" } },
      context_mode: "independent",
      next_fire_at: "2026-09-28T06:00:00Z",
      occurrence_count: 0,
      attention: { pending_waits: 0, unread: false, unseen_count: 0, cursor: "att1:0", items: [], waits: [] },
      legacy: false,
      revision: 1,
      updated_at: at,
      capabilities: ["revise", "pause", "resume", "run_now", "stop_current", "archive", "discuss"],
      session_kind: "automation",
      workspace_root: `/tmp/stub-gateway/workspaces/session-automation-${automation_id}`,
      current_occurrence: null,
    },
    target: { workflow_id: "basic-agent@1.0.0:main", bundle_ref: "basic-agent@1.0.0", flow_id: "main", input_data },
    occurrences: [],
    attention: [],
    seen_seq: 0,
    discussions: [],
    prompt: input_data.prompt,
  };
}

// --- the automations wave (failed / flow missing / live line / tool catalog) -----------------------
// With `failedLive` (CLI `--failed-live`) the stub answers as a gateway with the failed-automation
// change: every row carries its `section` (active · failed · paused · archived) and `flow_missing`
// (its pinned flow is not among STUB_BUNDLES), the list carries `failed_automations_count` /
// `paused_automations_count` / `archived_automations_count`, `automation.resume` turns a failed
// automation back on, an edit that resends a missing flow is a 422, and four automations are added:
//   FAILED_ID       stopped (`failed`), capabilities revise/resume/archive/discuss, `failed_reason`
//   FLOW_MISSING_ID paused by the gateway: its flow is not installed (`paused_reason`)
//   RUNNING_ID      60 finished runs and the 61st running; its detail read serves `current_occurrence.live`
//   INTERVAL_ID     every 24 hours (start_at/anchor stored), for the schedule edit
//   CONTEXT_ID      builds on earlier runs: 7 runs; run 7's inputs carry the 12 earlier messages of
//                   runs 1-6 and its window receipt (`GET runs/{id}` → `session_history`), run 7 notified
//                   with its whole answer, run 6 with a different message. RUNNING_ID's run 60 serves
//                   the inputs of a run that starts fresh. (`GET runs/{id}/input_data` of an occurrence:
//                   the shape AbstractGateway serves for a bundle flow, the entry pins only.)
// The tool catalog (`GET discovery/tools`) and the flow list (`GET bundles`, `…/input_schema`) are
// served always.
export const FAILED_ID = "fa11ed00-0000-5000-8000-000000000001";
export const FLOW_MISSING_ID = "f10a0000-0000-5000-8000-000000000002";
export const RUNNING_ID = "4a1ee000-0000-5000-8000-000000000003";
export const INTERVAL_ID = "1a7e0000-0000-5000-8000-000000000004";
export const CONTEXT_ID = "c0e7e000-0000-5000-8000-000000000005";
export const CONTEXT_RUNS = 7;
export const CONTEXT_RECEIPT = { policy: "most_recent_whole_turns", max_tokens: 50000, token_estimator: "abstractruntime.memory.token_budget.estimate_message_tokens", replayed_messages: 12, replayed_tokens: 4820, dropped_messages: 0, dropped_tokens: 0, dropped_counts_complete: true, oversize_turn_kept: false, strict: true, session_kind: "automation" };
export const CONTEXT_SYSTEM = "Write in a style suitable for voice over.";
export const CONTEXT_NOTIFY_OTHER = { title: "AI digest ready", body: "Six new items today; one is about model safety." };
/** The run id of run `index` of automation `id` (the stub's `pastRun` rule). */
export const stubRunId = (id, index) => `${id.slice(0, 24)}${String(index).padStart(12, "0")}`;
/** The raw error the failed automation stopped on (served apart from the sentence, as `failed_detail`). */
export const FAILED_DETAIL = "Effect failed after 1 attempts: Workflow 'python-digest@1' not found in registry";
/** The sentence the gateway serves as `failed_reason`: a plain fact, what happened and when (the gateway's `stopped_sentence`), no instruction. */
export const FAILED_REASON = "It stopped on 7 Nov while starting run #3.";
export const MISSING_FLOW = { workflow_id: "python-digest@0.0.9:main", bundle_ref: "python-digest@0.0.9", flow_id: "main" };
export const PAUSED_REASON = `Its workflow ${MISSING_FLOW.workflow_id} is not installed on this gateway: choose another one in Edit, then turn it back on.`;
export const RUNNING_PAST_RUNS = 60;
// Spec F (files): run 7 of CONTEXT_ID made one real file for the person (a named PDF), its trigger
// carried one attachment, and the run also stored internal offloads (never a person's file). The
// row's `artifacts` is what an older gateway serves: every stored artifact, the offloads named by
// their id; the chat chips hide those by their metadata (`internalArtifactMetadata`).
export const FILE_PDF = { artifact_id: "5f0c2e1a9b7d4c3e8f6a1b2c3d4e5f60", name: "ai-digest-7.pdf", mime_type: "application/pdf" };
export const FILE_ATTACHMENT = { artifact_id: "a77ac4e2b1d94f0e8c6b5a4f3e2d1c0b", name: "reading-brief.txt", mime_type: "text/plain" };
export const FILE_OFFLOADS = [
  { artifact_id: "0ff10ad0c1e24b3f9a8d7c6b5e4f3a21", source: "run_store_offload", mime_type: "application/json" },
  { artifact_id: "0ff10ad0d2f35c4e8b9a6d5c4f3e2b12", source: "node_trace_offload", mime_type: "application/json" },
  { artifact_id: "0ff10ad0e3a46d5f7c8b5e4d3a2f1c03", source: "ledger_result_offload", mime_type: "application/json" },
];
export const LIVE_TOOL = { name: "web_search", arguments: { query: "AI news" } };
export const LIVE_STEPS_DONE = 7;
export const STUB_BUNDLES = [
  { bundle_id: "basic-agent", bundle_version: "1.0.0", name: "Basic agent", description: "Answers the task with the tools it is given." },
  { bundle_id: "news-digest", bundle_version: "1.2.0", name: "News digest", description: "Reads the news on a subject and writes a short digest." },
];
const INSTALLED_FLOWS = new Set(STUB_BUNDLES.map((b) => `${b.bundle_id}@${b.bundle_version}:main`));
if (INSTALLED_FLOWS.has(MISSING_FLOW.workflow_id)) throw new Error("the missing flow must not be installed");
export const STUB_TOOLS = [
  { name: "web_search", description: "Search the web.", toolset: "web", enabled: true, approval_default: "auto" },
  { name: "fetch_url", description: "Read a web page.", toolset: "web", enabled: true, approval_default: "auto" },
  { name: "read_file", description: "Read a file of the workspace.", toolset: "files", enabled: true, approval_default: "auto" },
  { name: "write_file", description: "Write a file of the workspace.", toolset: "files", enabled: true, approval_default: "ask" },
  { name: "execute_command", description: "Run a shell command.", toolset: "system", enabled: true, approval_default: "ask" },
  { name: "send_email", description: "Send an email.", toolset: "email", enabled: false, available: false },
];
const ALL_CAPS = ["revise", "pause", "resume", "run_now", "stop_current", "archive", "discuss"];
const SECTION_OF = { active: "active", completed: "active", failed: "failed", paused: "paused", archived: "archived" };

function bundlesListing() {
  return {
    items: STUB_BUNDLES.map((b) => ({
      bundle_id: b.bundle_id,
      bundle_version: b.bundle_version,
      owner: { kind: "gateway" },
      shipped: true,
      registry_scope: "shared",
      description: b.description,
      metadata: { name: b.name },
      entrypoints: [{ flow_id: "main", name: b.name, description: b.description, interfaces: ["abstractcode.agent.v1"], workflow_id: `${b.bundle_id}@${b.bundle_version}:main` }],
    })),
    default_agent_workflows: { "abstractcode.agent.v1": { bundle_id: "basic-agent", bundle_version: "1.0.0", flow_id: "main", name: "Basic agent" } },
  };
}

/** A route's answer that is raw bytes (a file's content), not JSON. */
const RAW_BODY = Symbol("raw body");
/** A one-page PDF (the person's file of CONTEXT_ID's run 7). */
const STUB_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 144]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length 52>>stream\nBT /F1 18 Tf 24 70 Td (AI digest 7: three stories) Tj ET\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);

function waveSeed(automation_id, title, { status = "active", every = "24h", capabilities = ALL_CAPS, target, extra = {}, at = "2026-08-01T06:00:00Z" } = {}) {
  const base = modelPinSeed(automation_id, title, { prompt: title === "AI news watch" ? "Search the web for AI news and write five bullet points." : `${title}: do it as usual.` });
  base.summary = { ...base.summary, status, capabilities, ...extra };
  base.summary.trigger = { ...base.summary.trigger, config: { start_at: at, anchor: at, every } };
  if (status !== "active") delete base.summary.next_fire_at;
  if (target) base.target = { ...target, input_data: base.target.input_data };
  return base;
}

/** A finished run of `a` (index `index`, `mins` minutes before `now`). */
function pastRun(a, index, firedMs, status = "completed", answer = `Run ${index}: five items, nothing urgent.`) {
  const fired = new Date(firedMs).toISOString().replace(/\.\d{3}Z$/, "Z");
  const finished = new Date(firedMs + 90_000).toISOString().replace(/\.\d{3}Z$/, "Z");
  const run_id = `${a.summary.automation_id.slice(0, 24)}${String(index).padStart(12, "0")}`;
  return {
    run_id,
    index,
    attempts: status === "failed" ? 3 : 1,
    fired_at: fired,
    ...(status === "running" ? {} : { finished_at: finished }),
    status,
    trigger: { source_id: "schedule", summary: `schedule: ${stubRuleText(a.summary.trigger)}, tick ${index - 1}` },
    user_turn: `[Trigger schedule@1 · occurrence ${index} · fired ${fired}]\n${a.prompt}`,
    // The task as written for this run (AbstractGateway serves it beside the framed `user_turn`).
    task: a.prompt,
    answer: status === "running" ? "" : answer,
    notify: null,
    artifacts: [],
    waits: [],
    ledger_url: `/api/gateway/runs/${run_id}/ledger`,
    ...(status === "failed" ? { failure: { reason_code: "dispatch_failed", message: "The gateway could not start the run.", attempts: 3 } } : {}),
  };
}

export function createAutomationsStub(options = {}) {
  const pageSize = options.pageSize ?? 50;
  const list = loadFixture("list");
  const occurrences = loadFixture("occurrences");
  const attention = loadFixture("attention");
  const triggerSources = loadFixture("trigger-sources");
  const errors = loadFixture("errors");

  let counter = 0;
  const mint = (prefix) => {
    counter += 1;
    const hex = createHash("sha256").update(`${prefix}:${counter}`).digest("hex");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
  };

  /** id → {summary, definition, occurrences[] (any order), attention[], seen_seq, discussions[], request_digest} */
  const autos = new Map();
  const legacyRuns = new Map();
  /** occurrence run id → {input (GET runs/{id}/input_data), run (GET runs/{id})} */
  const runInputs = new Map();
  /** run id → artifact id → {meta (GET runs/{id}/artifacts/{a}), body + type (…/content)} */
  const runFiles = new Map();
  const requests = [];
  const creates = new Map(); // request_id → {digest, response}

  const inboxId = attention.items[0].automation_id;
  for (const s of list.items) {
    if (s.legacy) {
      // Legacy rows have no occurrences on the automation routes.
      autos.set(s.automation_id, { summary: fixtureRow(s), definition: null, occurrences: [], attention: [], seen_seq: 0, discussions: [], prompt: "" });
      legacyRuns.set(s.automation_id, legacyRunSeed(s));
      continue;
    }
    const occ =
      s.automation_id === inboxId
        ? clone(occurrences.items)
        : s.last_occurrence
          ? [
              {
                run_id: s.last_occurrence.run_id,
                index: s.last_occurrence.index,
                attempts: s.last_occurrence.attempts,
                fired_at: s.last_occurrence.fired_at,
                ...(s.last_occurrence.finished_at ? { finished_at: s.last_occurrence.finished_at } : {}),
                status: s.last_occurrence.status,
                trigger: { source_id: "schedule", summary: `schedule: ${s.schedule_rule_text ?? stubRuleText(s.trigger)}, tick ${s.last_occurrence.index}` },
                user_turn: `[Trigger schedule@1 · occurrence ${s.last_occurrence.index} · fired ${s.last_occurrence.fired_at}]\n${s.title}`,
                task: s.title,
                answer: s.last_occurrence.excerpt,
                notify: s.last_occurrence.notify,
                artifacts: [],
                waits: [],
                ledger_url: `/api/gateway/runs/${s.last_occurrence.run_id}/ledger`,
              },
            ]
          : [];
    autos.set(s.automation_id, {
      summary: fixtureRow(s),
      definition: null,
      occurrences: occ,
      attention: s.automation_id === inboxId ? clone(attention.items) : [],
      seen_seq: seqOf(s.attention.cursor) - s.attention.unseen_count,
      discussions: [],
      prompt: s.title,
      // Fixture counts include occurrences the fixtures do not spell out.
      unlisted: s.occurrence_count - occ.length,
    });
  }
  if (options.modelPins) {
    const { provider, model } = MISSING_MODEL;
    autos.set(MODEL_PINNED_ID, modelPinSeed(MODEL_PINNED_ID, "Daily research digest", { prompt: "Summarise the new papers on speculative decoding.", provider, model, _runtime: { provider, model } }));
    autos.set(MODEL_UNPINNED_ID, modelPinSeed(MODEL_UNPINNED_ID, "Morning tidy-up", { prompt: "List the files changed in my notes yesterday." }));
    const e = EMPTY_LIST_MODEL;
    autos.set(MODEL_EMPTY_LIST_ID, modelPinSeed(MODEL_EMPTY_LIST_ID, "Weekly reading list", { prompt: "Pick three articles worth reading this week.", provider: e.provider, model: e.model, _runtime: { provider: e.provider, model: e.model } }));
  }
  const wave = Boolean(options.failedLive);
  if (wave) {
    const t0 = options.now ? options.now() : Date.now();
    const DAY = 86_400_000;
    // (c) running: 60 finished runs, one a day, and the 61st started two minutes ago.
    const running = waveSeed(RUNNING_ID, "AI news watch");
    for (let i = 1; i <= RUNNING_PAST_RUNS; i++) running.occurrences.push(pastRun(running, i, t0 - (RUNNING_PAST_RUNS - i + 1) * DAY));
    const started = t0 - 120_000;
    running.occurrences.push(pastRun(running, RUNNING_PAST_RUNS + 1, started, "running"));
    running.live = { started_at: new Date(started).toISOString().replace(/\.\d{3}Z$/, "Z"), state: "tool", tool: clone(LIVE_TOOL), attempt: 1, steps_done: LIVE_STEPS_DONE };
    // (a) failed: it stopped on a host fault; two finished runs, the last one failed.
    const failed = waveSeed(FAILED_ID, "Python release watch", { status: "failed", capabilities: ["revise", "resume", "archive", "discuss"], extra: { failed_reason: FAILED_REASON, failed_detail: FAILED_DETAIL } });
    failed.occurrences.push(pastRun(failed, 1, t0 - 3 * DAY), pastRun(failed, 2, t0 - 2 * DAY, "failed", ""));
    // (b) paused by the gateway: its flow is no longer installed.
    const missing = waveSeed(FLOW_MISSING_ID, "Release notes digest", { status: "paused", capabilities: ["revise", "pause", "resume", "run_now", "archive", "discuss"], target: MISSING_FLOW, extra: { paused_reason: PAUSED_REASON } });
    missing.occurrences.push(pastRun(missing, 1, t0 - 4 * DAY));
    // (e) builds on earlier runs: seven finished runs; run 7 was given runs 1-6 (12 messages).
    const ctx = waveSeed(CONTEXT_ID, "Evolution of AI");
    ctx.summary.context_mode = "growing";
    for (let i = 1; i <= CONTEXT_RUNS; i++) ctx.occurrences.push(pastRun(ctx, i, t0 - (CONTEXT_RUNS - i + 1) * DAY, "completed", `# AI digest ${i}\n\nRun ${i}: three stories on models, chips and policy.`));
    const r6 = ctx.occurrences[5];
    const r7 = ctx.occurrences[6];
    r6.notify = clone(CONTEXT_NOTIFY_OTHER);
    const fileUrl = (id) => `/api/gateway/runs/${r7.run_id}/artifacts/${id}/content`;
    r7.artifacts = [
      { ...FILE_ATTACHMENT, url: fileUrl(FILE_ATTACHMENT.artifact_id) },
      { ...FILE_PDF, url: fileUrl(FILE_PDF.artifact_id) },
      ...FILE_OFFLOADS.map((o) => ({ artifact_id: o.artifact_id, name: o.artifact_id, mime_type: o.mime_type, url: fileUrl(o.artifact_id) })),
    ];
    runFiles.set(r7.run_id, new Map([
      [FILE_ATTACHMENT.artifact_id, { meta: { artifact_id: FILE_ATTACHMENT.artifact_id, run_id: r7.run_id, content_type: FILE_ATTACHMENT.mime_type, size_bytes: 214, filename: FILE_ATTACHMENT.name, tags: { kind: "attachment", filename: FILE_ATTACHMENT.name } }, body: Buffer.from("Read the three newest model releases and say what changed for people who use them.\n"), type: FILE_ATTACHMENT.mime_type }],
      [FILE_PDF.artifact_id, { meta: { artifact_id: FILE_PDF.artifact_id, run_id: r7.run_id, content_type: FILE_PDF.mime_type, size_bytes: STUB_PDF.length, filename: FILE_PDF.name, tags: { kind: "generated_file", filename: FILE_PDF.name } }, body: STUB_PDF, type: FILE_PDF.mime_type }],
      ...FILE_OFFLOADS.map((o) => [o.artifact_id, { meta: { artifact_id: o.artifact_id, run_id: r7.run_id, content_type: o.mime_type, size_bytes: 2, tags: { source: o.source } }, body: Buffer.from("{}"), type: o.mime_type }]),
    ]));
    // Notified with its whole result: the same text as the answer.
    r7.notify = { title: "Evolution of AI", body: r7.answer };
    const earlier = ctx.occurrences.slice(0, CONTEXT_RUNS - 1).flatMap((o) => [
      { role: "user", content: o.user_turn, metadata: { kind: "session_turn", run_id: o.run_id, ts: o.fired_at, author: { kind: "person", name: null } } },
      { role: "assistant", content: o.answer, metadata: { kind: "session_turn", run_id: o.run_id, ts: o.finished_at, author: { kind: "agent", name: "basic-agent" } } },
    ]);
    // A finished run's record also holds its own turn after the earlier ones (not carried in).
    const own = [
      { role: "user", content: r7.user_turn, metadata: { kind: "agent_turn", message_id: "m1" } },
      { role: "assistant", content: "[web_search]: args={\"query\": \"AI news\"}", metadata: { kind: "tool_observation", message_id: "m2", tool_name: "web_search" } },
      { role: "assistant", content: r7.answer, metadata: { kind: "agent_turn", message_id: "m3" } },
    ];
    const pins = ["exec-out", "use_context", "memory", "context", "provider", "model", "system", "prompt", "tools", "max_iterations", "max_in_tokens", "temperature", "seed", "resp_schema"];
    runInputs.set(r7.run_id, {
      input: { run_id: r7.run_id, workflow_id: "basic-agent@1.0.0:main", bundle_id: "basic-agent", bundle_version: "1.0.0", flow_id: "main", pin_ids: pins, input_data: { attachments: [{ $artifact: FILE_ATTACHMENT.artifact_id, filename: FILE_ATTACHMENT.name, content_type: FILE_ATTACHMENT.mime_type }], use_context: true, context: { task: "You report on the evolution of AI for a general audience.", messages: [...earlier, ...own] }, provider: "ollama", model: "qwen3:8b", system: CONTEXT_SYSTEM, prompt: r7.user_turn, tools: ["web_search", "fetch_url"], max_iterations: 20, temperature: 0.7, seed: -1 }, workspace: {} },
      run: { run_id: r7.run_id, status: "completed", parent_run_id: CONTEXT_ID, session_id: `automation:${CONTEXT_ID}`, session_history: clone(CONTEXT_RECEIPT) },
    });
    // A run that starts fresh (an independent automation): no earlier messages, no receipt.
    const fresh = running.occurrences[RUNNING_PAST_RUNS - 1];
    runInputs.set(fresh.run_id, {
      input: { run_id: fresh.run_id, workflow_id: "basic-agent@1.0.0:main", bundle_id: "basic-agent", bundle_version: "1.0.0", flow_id: "main", pin_ids: pins, input_data: { use_context: false, provider: "ollama", model: "qwen3:8b", prompt: fresh.user_turn, tools: ["web_search"], max_iterations: 20 }, workspace: {} },
      run: { run_id: fresh.run_id, status: "completed", parent_run_id: RUNNING_ID, session_id: fresh.run_id, session_history: null },
    });
    // The interval automation: every 24 hours, never run yet.
    const interval = waveSeed(INTERVAL_ID, "Daily standup notes", { at: "2026-09-20T06:00:00Z" });
    for (const a of [running, interval, failed, missing, ctx]) {
      a.summary.occurrence_count = a.occurrences.length;
      if (a.summary.status === "active") a.summary.next_fire_at = nextFire(a.summary.trigger.config, t0);
      autos.set(a.summary.automation_id, a);
    }
  }
  /** What the gateway with the failed-automation change adds to a summary it serves. */
  const waveFields = (a, out) => {
    if (!wave) return out;
    out.section = SECTION_OF[out.status] ?? "active";
    if (!out.legacy) out.flow_missing = !INSTALLED_FLOWS.has((a.target ?? { workflow_id: "basic-agent@1.0.0:main" }).workflow_id);
    return out;
  };

  function definitionOf(a) {
    const s = a.summary;
    return {
      schema_version: 1,
      revision: s.revision ?? 1,
      title: s.title,
      controller: { bundle_ref: "abstractframework.automation-controller@1.0.0", flow_id: "controller" },
      target: a.target ?? { workflow_id: "basic-agent@1.0.0:main", bundle_ref: "basic-agent@1.0.0", flow_id: "main", input_data: { prompt: a.prompt } },
      trigger: s.trigger,
      context: { mode: s.context_mode, growing: {} },
      policy: { serial: true, misfire: "coalesce", failure: "continue", retry: { max_attempts: 3, backoff: { initial: "30s", factor: 2, max: "10m" } }, tool_approval: a.tool_approval ?? "auto" },
      session_id: `automation-session:${s.automation_id}`,
      workspace_root: s.workspace_root ?? `/tmp/automations/${s.automation_id}`,
      created_at: s.trigger.config.start_at ?? "2026-09-27T00:00:00Z",
      archived_at: s.status === "archived" ? s.updated_at : null,
    };
  }

  function recomputeAttention(a) {
    const unseen = a.attention.filter((it) => seqOf(it.cursor) > a.seen_seq);
    const waits = [];
    for (const o of a.occurrences) for (const w of o.waits) waits.push({ run_id: w.run_id, wait_key: w.wait_key, index: o.index, kind: w.kind, ...(w.prompt ? { prompt: w.prompt } : {}), ...(w.details ? { details: w.details } : {}) });
    const latest = a.attention.reduce((m, it) => Math.max(m, seqOf(it.cursor)), seqOf(a.summary.attention.cursor) ?? 0);
    a.summary.attention = {
      pending_waits: waits.length,
      unread: unseen.length > 0,
      unseen_count: unseen.length,
      cursor: `att1:${latest}`,
      items: unseen.slice(0, 20),
      waits: waits.slice(0, 20),
    };
  }

  function newestOccurrence(a) {
    return [...a.occurrences].sort((x, y) => y.index - x.index)[0];
  }

  /** The in-flight occurrence (the controller's pending_occurrence), or null. */
  function currentOf(a) {
    const o = [...a.occurrences].sort((x, y) => y.index - x.index).find((x) => ["admitted", "running", "waiting", "backoff"].includes(x.status));
    if (!o) return null;
    return { index: o.index, run_id: o.run_id, attempt: o.attempts, status: o.status === "backoff" ? "backoff" : o.status === "admitted" ? "admitted" : "running" };
  }

  function refreshLast(a) {
    if (!a.summary.legacy) a.summary.current_occurrence = currentOf(a);
    const o = newestOccurrence(a);
    a.summary.occurrence_count = a.occurrences.length + (a.unlisted ?? 0);
    if (o) {
      a.summary.last_occurrence = {
        run_id: o.run_id,
        index: o.index,
        status: o.status,
        attempts: o.attempts,
        fired_at: o.fired_at,
        ...(o.finished_at ? { finished_at: o.finished_at } : {}),
        excerpt: (o.answer || (o.waits[0]?.prompt ? `Waiting for you: ${o.waits[0].prompt}` : "")).slice(0, 200),
        notify: o.notify,
      };
    }
    recomputeAttention(a);
  }
  for (const a of autos.values()) if (!a.summary.legacy) recomputeAttention(a);
  if (wave) for (const id of [RUNNING_ID, FAILED_ID, FLOW_MISSING_ID, INTERVAL_ID, CONTEXT_ID]) refreshLast(autos.get(id));

  function get(id) {
    const a = autos.get(id);
    if (!a) throw new ApiFailure(404, "automation_not_found", "Automation not found.");
    return a;
  }

  function busy(a) {
    return currentOf(a) !== null || a.manualPending;
  }

  function validateTarget(t) {
    if (!t || typeof t !== "object") throw new ApiFailure(422, "invalid_request", "target is required.", { field: "target" });
    const keys = Object.keys(t).sort().join(",");
    if (t.flow_id === "@default") {
      if (keys !== "flow_id,input_data,interface" && keys !== "flow_id,interface")
        throw new ApiFailure(422, "invalid_request", "A @default target is {flow_id, interface, input_data?}.", { field: "target" });
      if (typeof t.interface !== "string" || !t.interface) throw new ApiFailure(422, "invalid_definition", "interface is required with flow_id '@default'.", { field: "target.interface" });
      return;
    }
    if (keys !== "bundle_ref,flow_id,input_data" && keys !== "bundle_ref,flow_id")
      throw new ApiFailure(422, "invalid_request", "A bundle target is {bundle_ref, flow_id, input_data?}.", { field: "target" });
    if (!/^[^@\s]+@[^@\s]+$/.test(String(t.bundle_ref))) throw new ApiFailure(422, "invalid_definition", "bundle_ref must be <bundle_id>@<version>.", { field: "target.bundle_ref" });
  }

  function validateTrigger(tr, field = "trigger") {
    if (!tr || typeof tr !== "object") throw new ApiFailure(422, "invalid_request", "trigger is required.", { field });
    const known = triggerSources.items.find((x) => x.id === tr.source_id && x.version === tr.source_version);
    if (!known) throw new ApiFailure(422, "unknown_trigger_source", `No trigger source ${tr.source_id}@${tr.source_version}.`, { field: `${field}.source_id` });
    const c = tr.config || {};
    const v2 = tr.source_id === "schedule" && tr.source_version === 2;
    const allowed = new Set(v2 ? ["kind", "at", "days", "day", "time_zone", "start_at", "every", "until", "count", "anchor"] : ["start_at", "every", "until", "count", "anchor"]);
    for (const k of Object.keys(c)) if (!allowed.has(k)) throw new ApiFailure(422, "invalid_definition", `Unknown schedule field ${k}.`, { field: `${field}.config.${k}` });
    if (v2 && !["every", "once", "daily", "weekly", "monthly"].includes(c.kind)) throw new ApiFailure(422, "invalid_definition", "kind must be every, once, daily, weekly or monthly.", { field: `${field}.config.kind` });
    if (v2 && ["daily", "weekly", "monthly"].includes(c.kind) && !/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(String(c.at))) throw new ApiFailure(422, "invalid_definition", "at must be HH:MM.", { field: `${field}.config.at` });
    if (v2 && c.kind === "weekly" && (!Array.isArray(c.days) || !c.days.length || c.days.some((d) => !WEEKDAYS.includes(d)))) throw new ApiFailure(422, "invalid_definition", "days must name at least one weekday (mon…sun).", { field: `${field}.config.days` });
    if (v2 && c.kind === "monthly" && !(c.day === "last" || (Number.isInteger(c.day) && c.day >= 1 && c.day <= 31))) throw new ApiFailure(422, "invalid_definition", "day must be 1..31 or last.", { field: `${field}.config.day` });
    if (v2 && c.time_zone !== undefined && !/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+)*$/.test(String(c.time_zone))) throw new ApiFailure(422, "invalid_definition", `time_zone '${c.time_zone}' is not an IANA time zone.`, { field: `${field}.config.time_zone` });
    if (c.every !== undefined && !DURATION_RE.test(c.every)) throw new ApiFailure(422, "invalid_definition", "every must match ^[1-9][0-9]*[smhd]$.", { field: `${field}.config.every` });
    if (c.count !== undefined && (!Number.isInteger(c.count) || c.count < 1)) throw new ApiFailure(422, "invalid_definition", "count must be an integer >= 1.", { field: `${field}.config.count` });
    if (c.count > 1 && c.every === undefined && !(v2 && ["daily", "weekly", "monthly"].includes(c.kind))) throw new ApiFailure(422, "invalid_definition", "count > 1 requires every.", { field: `${field}.config.count` });
    for (const k of ["start_at", "until", "anchor"]) if (c[k] !== undefined && Number.isNaN(Date.parse(c[k]))) throw new ApiFailure(422, "invalid_definition", `${k} must be an RFC3339 timestamp.`, { field: `${field}.config.${k}` });
  }

  function nextFire(config, now) {
    // Calendar and wall-time once rules are projected by the real gateway only (this stub has no zone arithmetic).
    if (config.kind && config.kind !== "every") return undefined;
    if (!config.every) return config.start_at && Date.parse(config.start_at) > now ? config.start_at : undefined;
    const m = /^([1-9][0-9]*)([smhd])$/.exec(config.every);
    const step = Number(m[1]) * UNIT_S[m[2]] * 1000;
    const anchor = Date.parse(config.anchor ?? config.start_at);
    const k = Math.max(0, Math.floor((now - anchor) / step) + 1);
    return new Date(anchor + k * step).toISOString().replace(".000Z", "Z");
  }

  const now = () => (options.now ? options.now() : Date.now());
  const nowIso = () => new Date(now()).toISOString().replace(/\.\d{3}Z$/, "Z");
  let seq = 100;
  // A repeated command_id is not accepted again: {accepted:false, duplicate:true}
  // with the first seq (observed on abstractgateway 5161785).
  const firstSeq = new Map();
  const receipt = (command_id, duplicate = false) => {
    if (!duplicate) firstSeq.set(command_id, ++seq);
    return { command_id, accepted: !duplicate, duplicate, seq: firstSeq.get(command_id) };
  };
  const seenCommands = new Map();

  function create(body) {
    const allowedTop = new Set(["request_id", "title", "target", "trigger", "context", "policy"]);
    for (const k of Object.keys(body || {})) if (!allowedTop.has(k)) throw new ApiFailure(422, "invalid_request", `Unknown field ${k}.`, { field: k });
    if (typeof body.request_id !== "string" || !body.request_id) throw new ApiFailure(422, "invalid_request", "request_id is required.", { field: "request_id" });
    if (typeof body.title !== "string" || !body.title.trim() || body.title.length > 120) throw new ApiFailure(422, "invalid_definition", "title must be 1-120 characters.", { field: "title" });
    validateTarget(body.target);
    validateTrigger(body.trigger);
    const policy = body.policy ?? {};
    for (const k of Object.keys(policy)) if (k !== "retry" && k !== "tool_approval") throw new ApiFailure(422, "invalid_request", `Unknown policy field ${k}.`, { field: `policy.${k}` });
    if (policy.tool_approval !== undefined && !["auto", "ask"].includes(policy.tool_approval))
      throw new ApiFailure(422, "invalid_definition", "policy.tool_approval is auto or ask.", { field: "policy.tool_approval" });
    const mode = body.context?.mode ?? "independent";
    if (mode !== "independent" && mode !== "growing") throw new ApiFailure(422, "invalid_definition", "context.mode is independent or growing.", { field: "context.mode" });
    const digest = createHash("sha256").update(JSON.stringify(body)).digest("hex");
    const prior = creates.get(body.request_id);
    if (prior) {
      if (prior.digest !== digest) throw new ApiFailure(409, "identity_conflict", "request_id was already used with a different request.", { field: "request_id" });
      return prior.response;
    }
    const id = mint("automation");
    const config = { ...body.trigger.config };
    if (body.trigger.source_version === 2 && !config.time_zone) config.time_zone = STUB_ZONE;
    if (!config.start_at) config.start_at = nowIso();
    if (!config.anchor) config.anchor = config.start_at;
    const summary = {
      automation_id: id,
      title: body.title,
      status: "active",
      trigger: { binding_id: mint("binding"), source_id: body.trigger.source_id, source_version: body.trigger.source_version, config },
      context_mode: mode,
      ...(nextFire(config, now()) ? { next_fire_at: nextFire(config, now()) } : {}),
      occurrence_count: 0,
      attention: { pending_waits: 0, unread: false, unseen_count: 0, cursor: "att1:0", items: [], waits: [] },
      legacy: false,
      revision: 1,
      updated_at: nowIso(),
      capabilities: ["revise", "pause", "resume", "run_now", "stop_current", "archive", "discuss"],
      session_kind: "automation",
      workspace_root: `/tmp/stub-gateway/workspaces/session-automation-${id}`,
      current_occurrence: null,
    };
    const t = body.target;
    const resolved =
      t.flow_id === "@default"
        ? { workflow_id: "basic-agent@1.0.0:main", bundle_ref: "basic-agent@1.0.0", flow_id: "main", input_data: t.input_data ?? {} }
        : { workflow_id: `${t.bundle_ref}:${t.flow_id}`, bundle_ref: t.bundle_ref, flow_id: t.flow_id, input_data: t.input_data ?? {} };
    const a = { summary, target: resolved, occurrences: [], attention: [], seen_seq: 0, discussions: [], prompt: String(resolved.input_data.prompt ?? "") };
    autos.set(id, a);
    const response = { automation_id: id, revision: 1, summary: served(summary) };
    creates.set(body.request_id, { digest, response });
    return response;
  }

  function applyCommand(a, body) {
    const allowed = new Set(["command_id", "type", "payload"]);
    for (const k of Object.keys(body || {})) if (!allowed.has(k)) throw new ApiFailure(422, "invalid_request", `Unknown field ${k}.`, { field: k });
    if (typeof body.command_id !== "string" || !body.command_id) throw new ApiFailure(422, "invalid_request", "command_id is required.", { field: "command_id" });
    const key = `${a.summary.automation_id}:${body.command_id}`;
    if (seenCommands.has(key)) return receipt(body.command_id, true);
    const s = a.summary;
    if (a.summary.legacy) throw new ApiFailure(409, "invalid_state", "Legacy schedules take the legacy commands on /api/gateway/commands.", { command_id: body.command_id });
    if (s.status === "archived") throw new ApiFailure(409, "invalid_state", "Automation is archived.", { command_id: body.command_id });
    switch (body.type) {
      case "automation.pause":
        s.status = "paused";
        delete s.next_fire_at;
        break;
      case "automation.resume":
        if (s.status === "failed" && !s.capabilities.includes("resume")) throw new ApiFailure(409, "invalid_state", "This automation cannot be turned back on.", { command_id: body.command_id });
        if (s.status === "paused" || s.status === "failed") {
          // A failed automation comes back ACTIVE, re-armed from now (spec D).
          if (s.status === "failed") {
            s.capabilities = [...ALL_CAPS];
            delete s.failed_reason;
            delete s.failed_detail;
          }
          delete s.paused_reason;
          s.status = "active";
          const nf = nextFire(s.trigger.config, now());
          if (nf) s.next_fire_at = nf;
        }
        break;
      case "automation.run_now": {
        if (busy(a)) throw new ApiFailure(409, "automation_busy", "An occurrence is already running or queued.", { command_id: body.command_id });
        fire(a, { manual: body.command_id });
        break;
      }
      case "automation.stop_current": {
        const cur = a.occurrences.find((o) => ["running", "waiting", "backoff"].includes(o.status));
        if (!cur) throw new ApiFailure(409, "invalid_state", "Nothing is running.", { command_id: body.command_id });
        cur.status = "cancelled";
        cur.waits = [];
        cur.finished_at = nowIso();
        break;
      }
      case "automation.archive":
        s.status = "archived";
        delete s.next_fire_at;
        break;
      default:
        throw new ApiFailure(422, "invalid_request", `Unknown command type ${body.type}.`, { field: "type", command_id: body.command_id });
    }
    seenCommands.set(key, true);
    s.updated_at = nowIso();
    refreshLast(a);
    return receipt(body.command_id);
  }

  function revise(a, body) {
    const allowed = new Set(["command_id", "expected_revision", "changes"]);
    for (const k of Object.keys(body || {})) if (!allowed.has(k)) throw new ApiFailure(422, "invalid_request", `Unknown field ${k}.`, { field: k });
    const s = a.summary;
    if (s.legacy) throw new ApiFailure(409, "invalid_state", "Legacy schedules cannot be revised here.", { command_id: body.command_id });
    if (s.status === "archived") throw new ApiFailure(409, "invalid_state", "Automation is archived.", { command_id: body.command_id });
    if (body.expected_revision !== undefined && body.expected_revision !== s.revision)
      throw new ApiFailure(409, "revision_conflict", `Automation is at revision ${s.revision}, not ${body.expected_revision}.`, { field: "expected_revision", command_id: body.command_id });
    const c = body.changes || {};
    // The gateway's revisable fields (runtime REVISABLE_FIELDS).
    for (const k of Object.keys(c)) if (!["title", "target", "trigger", "context", "policy"].includes(k)) throw new ApiFailure(422, "invalid_definition", `unknown changes field(s) ['${k}']`, { field: `changes.${k}`, command_id: body.command_id });
    if (c.target) {
      // The gateway resolves {bundle_ref, flow_id, input_data} to a concrete target.
      const t = c.target;
      if (!t.bundle_ref || !t.flow_id || (t.input_data !== undefined && (typeof t.input_data !== "object" || Array.isArray(t.input_data))))
        throw new ApiFailure(422, "invalid_definition", "changes.target needs bundle_ref, flow_id and an input_data object.", { field: "changes.target", command_id: body.command_id });
      if (wave && !INSTALLED_FLOWS.has(`${t.bundle_ref}:${t.flow_id}`))
        throw new ApiFailure(422, "workflow_not_found", `Workflow '${t.bundle_ref}:${t.flow_id}' is not installed: choose another one.`, { field: "changes.target", command_id: body.command_id });
      a.target = { workflow_id: `${t.bundle_ref}:${t.flow_id}`, bundle_ref: t.bundle_ref, flow_id: t.flow_id, input_data: { ...(t.input_data || {}) } };
      if (typeof a.target.input_data.prompt === "string") a.prompt = a.target.input_data.prompt;
    }
    if (c.policy) {
      if (c.policy.tool_approval !== undefined && !["auto", "ask"].includes(c.policy.tool_approval))
        throw new ApiFailure(422, "invalid_definition", "policy.tool_approval must be one of ['auto', 'ask']", { field: "changes.policy.tool_approval", command_id: body.command_id });
      if (c.policy.tool_approval) a.tool_approval = c.policy.tool_approval;
    }
    if (c.trigger) {
      validateTrigger(c.trigger, "changes.trigger");
      s.trigger = { binding_id: mint("binding"), source_id: c.trigger.source_id, source_version: c.trigger.source_version, config: { ...c.trigger.config } };
      if (s.status === "active") {
        const nf = nextFire(s.trigger.config, now());
        if (nf) s.next_fire_at = nf;
      }
    }
    if (typeof c.title === "string") s.title = c.title;
    if (c.context?.mode) s.context_mode = c.context.mode;
    s.revision += 1;
    s.updated_at = nowIso();
    return receipt(body.command_id);
  }

  /** Simulate the controller admitting and finishing an occurrence. */
  function fire(a, spec = {}) {
    const index = a.occurrences.reduce((m, o) => Math.max(m, o.index), 0) + 1;
    const run_id = mint(`occ:${a.summary.automation_id}:${index}`);
    const firedAt = spec.fired_at ?? nowIso();
    const manual = spec.manual;
    const every = a.summary.trigger.config.every;
    // The gateway's occurrence line shares the summary's rule sentence (round 16).
    const summary = manual ? `manual: run now (${manual})` : `schedule: ${a.summary._served === servedKey(a.summary) && a.summary.schedule_rule_text ? a.summary.schedule_rule_text : stubRuleText(a.summary.trigger)}, tick ${index - 1}`;
    const status = spec.status ?? (spec.wait ? "waiting" : "completed");
    const row = {
      run_id,
      index,
      attempts: spec.attempts ?? 1,
      fired_at: firedAt,
      ...(status === "waiting" || status === "running" ? {} : { finished_at: firedAt }),
      status,
      trigger: { source_id: manual ? "manual" : "schedule", summary },
      user_turn: `[Trigger ${manual ? "manual" : "schedule"}@1 · occurrence ${index} · fired ${firedAt}]\n${a.prompt}`,
      task: a.prompt,
      answer: spec.answer ?? "",
      notify: spec.notify ?? null,
      artifacts: [],
      waits: spec.wait ? [{ run_id, wait_key: spec.wait.wait_key, kind: spec.wait.kind ?? "ask_user", reason: "user", prompt: spec.wait.prompt, ...(spec.wait.choices ? { choices: spec.wait.choices } : {}), ...(spec.wait.details ? { details: spec.wait.details } : {}) }] : [],
      ledger_url: `/api/gateway/runs/${run_id}/ledger`,
      workspace_url: `/api/gateway/runs/${run_id}/workspace`,
      ...(spec.failure ? { failure: spec.failure } : {}),
    };
    a.occurrences.push(row);
    const notable = status === "failed" ? { kind: "failure", title: `${a.summary.title} failed after ${row.attempts} attempts`, body: spec.failure?.message } : row.notify ? { kind: "notify", title: row.notify.title, body: row.notify.body } : null;
    if (notable) {
      const latest = a.attention.reduce((m, it) => Math.max(m, seqOf(it.cursor)), seqOf(a.summary.attention.cursor) ?? 0);
      a.attention.push({ ...notable, automation_id: a.summary.automation_id, run_id, index, at: firedAt, cursor: `att1:${latest + 1}` });
    }
    a.summary.updated_at = nowIso();
    refreshLast(a);
    return clone(row);
  }

  function resumeWait(body) {
    const p = body.payload || {};
    for (const a of autos.values()) {
      for (const o of a.occurrences) {
        // A wait lives on the run that waits (the occurrence or one of its descendants).
        if (!o.waits.some((x) => x.run_id === body.run_id)) continue;
        const w = o.waits.find((x) => x.run_id === body.run_id && x.wait_key === p.wait_key);
        if (!w) throw new ApiFailure(409, "invalid_state", `Run ${body.run_id} is not waiting on ${p.wait_key}.`);
        const ans = p.payload || {};
        const okShape =
          w.kind === "ask_user" ? typeof ans.response === "string" : w.kind === "tool_approval" ? typeof ans.approved === "boolean" : w.kind === "event" ? "payload" in ans : false;
        if (!okShape) throw new ApiFailure(422, "invalid_request", `A ${w.kind} wait is not answered with ${JSON.stringify(Object.keys(ans))}.`, { field: "payload" });
        o.waits = o.waits.filter((x) => x !== w);
        o.status = o.waits.length ? "waiting" : "completed";
        if (!o.waits.length) o.finished_at = nowIso();
        o.answer = w.kind === "tool_approval" ? `Tools ${ans.approved ? "approved" : "denied"}.` : `Answered: ${String(ans.response ?? JSON.stringify(ans.payload))}`;
        refreshLast(a);
        return { accepted: true, command_id: body.command_id };
      }
    }
    return null;
  }

  function legacyCommand(body) {
    const l = legacyRuns.get(body.run_id);
    if (!l) return null;
    const a = autos.get(body.run_id);
    if (body.type === "pause") {
      l.run.paused = true;
      a.summary.status = "paused";
      delete a.summary.next_fire_at;
    } else if (body.type === "resume" && body.payload?.payload?.mode === "run_now") {
      a.summary.occurrence_count += 1;
    } else if (body.type === "resume") {
      l.run.paused = false;
      a.summary.status = "active";
      a.summary.next_fire_at = l.run.waiting.until;
    } else if (body.type === "update_schedule") {
      l.run.schedule.interval = body.payload.interval;
      a.summary.trigger.config.every = body.payload.interval;
    } else {
      throw new ApiFailure(422, "invalid_request", `Unsupported legacy command ${body.type}.`);
    }
    return { accepted: true, command_id: body.command_id };
  }

  function page(items, url) {
    const cursor = url.searchParams.get("cursor");
    const limit = Math.min(Number(url.searchParams.get("limit") || pageSize), pageSize);
    const start = cursor ? Number(cursor.replace(/^p/, "")) : 0;
    if (!Number.isInteger(start) || start < 0 || start > items.length) throw new ApiFailure(422, "invalid_request", "Unknown cursor.", { field: "cursor" });
    const slice = items.slice(start, start + limit);
    const next = start + limit < items.length ? `p${start + limit}` : null;
    return { items: slice.map((x) => (x && x.trigger && x.session_kind === "automation" ? served(x) : clone(x))), next_cursor: next };
  }

  async function route(method, url, body) {
    const path = url.pathname;
    if (path === "/api/gateway/discovery/capabilities" && method === "GET") {
      return {
        capabilities: {
          contracts: {
            common: {
              automations: { available: true, version: 1, endpoint: "/api/gateway/automations", trigger_sources_endpoint: "/api/gateway/trigger-sources" },
            },
          },
        },
      };
    }
    if (path === "/api/gateway/trigger-sources" && method === "GET") return clone(triggerSources);
    if (path === "/api/gateway/discovery/tools" && method === "GET") return { items: clone(STUB_TOOLS) };
    if (path === "/api/gateway/bundles" && method === "GET") return bundlesListing();
    const fm = /^\/api\/gateway\/bundles\/([^/]+)\/flows\/([^/]+)\/input_schema$/.exec(path);
    if (fm && method === "GET") {
      const b = STUB_BUNDLES.find((x) => x.bundle_id === decodeURIComponent(fm[1]) && (!url.searchParams.get("bundle_version") || x.bundle_version === url.searchParams.get("bundle_version")));
      if (!b || decodeURIComponent(fm[2]) !== "main") throw new ApiFailure(404, "workflow_not_found", `No flow ${fm[1]}:${fm[2]}.`);
      return { input_data_schema: { type: "object", properties: { prompt: { type: "string" } }, required: ["prompt"] }, defaults: {} };
    }
    if (path === "/api/gateway/discovery/providers" && method === "GET") return { items: clone(STUB_PROVIDERS) };
    let pm = /^\/api\/gateway\/discovery\/providers\/([^/]+)\/models$/.exec(path);
    if (pm && method === "GET") {
      const provider = decodeURIComponent(pm[1]);
      if (!STUB_MODELS[provider]) throw new ApiFailure(404, "provider_not_found", `No provider ${provider}.`);
      return { provider, models: [...STUB_MODELS[provider]] };
    }
    if (path === "/api/gateway/discovery/models/capabilities" && method === "GET") {
      const model_name = url.searchParams.get("model_name") || "";
      if (!model_name) throw new ApiFailure(422, "invalid_request", "model_name is required.", { field: "model_name" });
      // One model advertises reasoning levels (the picker then offers "Reasoning effort").
      const capabilities = model_name === REASONING_MODEL ? { thinking_support: true, reasoning_levels: [...REASONING_LEVELS] } : { thinking_support: false };
      return { model_name, provider: url.searchParams.get("provider") || "", capabilities, execution: { speculation: { supported: false } } };
    }
    if (path === "/api/gateway/config/capability-defaults" && method === "GET") {
      const { provider, model } = STUB_TEXT_DEFAULT;
      return {
        routes: [
          { key: "input.text", provider, model, source: "abstractcore.capability_defaults" },
          { key: "output.text", provider, model, source: "abstractcore.capability_defaults" },
        ],
      };
    }
    if (path === "/api/gateway/commands" && method === "POST") {
      if (body?.type === "resume" && body?.payload?.wait_key) {
        const r = resumeWait(body);
        if (r) return r;
      }
      const l = legacyCommand(body || {});
      if (l) return l;
      throw new ApiFailure(404, "run_not_found", `Unknown run ${body?.run_id}.`);
    }
    // "After the run" (framework ADR-0041) of an occurrence: what it sent (nothing, in this stub).
    const ra = /^\/api\/gateway\/runs\/([^/]+)\/after$/.exec(path);
    if (ra && method === "GET") {
      const rid = decodeURIComponent(ra[1]);
      const o = [...autos.values()].flatMap((a) => a.occurrences).find((x) => x.run_id === rid);
      if (!o) throw new ApiFailure(404, "run_not_found", "Run not found.");
      const running = ["admitted", "running", "waiting", "backoff"].includes(o.status);
      return {
        run_id: rid,
        trigger: null,
        run: { status: o.status, started: o.fired_at, ended: o.finished_at ?? null, response_excerpt: o.answer ? o.answer.slice(0, 200) : null },
        attention: null,
        deliveries: [],
        quiet_reason: running ? "still running" : "no notify",
      };
    }
    // The workspaces dry run (kit `workspaceDryRun`): what a run's `workspace` value gives. One account
    // folder, read and write; a run-level value lists its own folders.
    if (path === "/api/gateway/workspace/effective/me" && method === "POST") {
      const w = body?.workspace;
      const folders = w && Array.isArray(w.folders) && w.folders.length ? w.folders.map((f) => ({ path: String(f.path), mode: f.mode, cap: "rw", source: "session" })) : [{ path: "/Users/stub/Documents/automations", mode: "rw", cap: "rw", source: "account" }];
      const line = (f) => `${f.path} (${f.mode})`;
      return { posture: "allowed_only", default_mode: null, folders, summary: `Only listed folders · ${folders.map(line).join(" · ")}`, gateway_summary: "Only listed folders · /Users/stub (rw)" };
    }
    // A run's stored file: its metadata, and its bytes (`/content`, answered raw by `handle`).
    const rf = /^\/api\/gateway\/runs\/([^/]+)\/artifacts\/([^/]+)(\/content)?$/.exec(path);
    if (rf && method === "GET") {
      const f = runFiles.get(decodeURIComponent(rf[1]))?.get(decodeURIComponent(rf[2]));
      if (!f) throw new ApiFailure(404, "artifact_not_found", "artifact not found");
      return rf[3] ? { [RAW_BODY]: f.body, type: f.type } : clone(f.meta);
    }
    let m = /^\/api\/gateway\/runs\/([^/]+)(\/input_data)?$/.exec(path);
    if (m && method === "GET") {
      const ri = runInputs.get(decodeURIComponent(m[1]));
      if (ri) return clone(m[2] ? ri.input : ri.run);
      // Any other occurrence run: the gateway serves its entry pins (the task) and its record.
      const occ = [...autos.values()].flatMap((a) => a.occurrences).find((o) => o.run_id === decodeURIComponent(m[1]));
      if (occ) return m[2] ? { run_id: occ.run_id, input_data: { prompt: occ.user_turn } } : { run_id: occ.run_id, status: occ.status, session_history: null };
      const l = legacyRuns.get(decodeURIComponent(m[1]));
      if (!l) throw new ApiFailure(404, "run_not_found", "Run not found.");
      return clone(m[2] ? l.input_data : l.run);
    }
    if (path === "/api/gateway/automations/schedule-preview" && method === "POST") {
      const tr = body?.trigger;
      validateTrigger(tr);
      const config = { ...(tr.config || {}), ...(tr.source_version === 2 && !tr.config?.time_zone ? { time_zone: STUB_ZONE } : {}) };
      const trigger = { source_id: tr.source_id, source_version: tr.source_version, config };
      const nf = nextFire({ ...config, start_at: config.start_at ?? nowIso() }, now());
      const s = served({ trigger, ...(nf ? { next_fire_at: nf } : {}) });
      const rule = s.schedule_rule_text;
      return { trigger, time_zone: s.time_zone, schedule_rule_text: rule, schedule_text: s.schedule_text, next_run_at: s.next_run_at ?? null, next_run_local: s.next_run_local ?? null, first_run_sentence: `Runs ${rule.charAt(0).toLowerCase()}${rule.slice(1)}${nf ? `, first run ${shortUtc(nf)}` : ""}.` };
    }
    if (path === "/api/gateway/automations") {
      if (method === "GET") {
        if (url.searchParams.has("changed_since")) throw new ApiFailure(422, "unsupported_feature", "changed_since is not supported in v1.", { field: "changed_since" });
        const status = url.searchParams.get("status");
        const all = [...autos.values()];
        const rows = all.filter((a) => !status || a.summary.status === status);
        const out = page(rows.map((a) => a.summary), url);
        if (!wave) return out;
        // The gateway's order (ADR 0048: active, failed, paused, archived) is the seed order per
        // section here; each served row gains its section and flow_missing.
        const byId = new Map(rows.map((a) => [a.summary.automation_id, a]));
        out.items = out.items.map((x) => waveFields(byId.get(x.automation_id), x));
        const n = (st) => all.filter((a) => a.summary.status === st).length;
        return { ...out, failed_automations_count: n("failed"), paused_automations_count: n("paused"), archived_automations_count: n("archived"), archived_automations: n("archived") };
      }
      if (method === "POST") return create(body);
    }
    m = /^\/api\/gateway\/automations\/([^/]+)(?:\/([a-z_]+))?$/.exec(path);
    if (m) {
      const a = get(decodeURIComponent(m[1]));
      const sub = m[2] || "";
      if (!sub && method === "GET") {
        if (a.summary.legacy) throw new ApiFailure(404, "automation_not_found", "Legacy schedules have no automation definition.");
        const summary = waveFields(a, served(a.summary));
        // The live line of the run in progress: on the detail route only, while it runs.
        if (a.live && summary.current_occurrence?.status === "running") summary.current_occurrence.live = clone(a.live);
        return { definition: definitionOf(a), active_revision: a.summary.revision, summary };
      }
      if (!sub && method === "PATCH") return revise(a, body);
      if (sub === "commands" && method === "POST") return applyCommand(a, body);
      if (sub === "occurrences" && method === "GET") return page([...a.occurrences].sort((x, y) => y.index - x.index), url);
      if (sub === "attention" && method === "GET") return page(a.attention.filter((it) => seqOf(it.cursor) > a.seen_seq), url);
      if (sub === "discuss" && method === "POST") {
        const o = a.occurrences.find((x) => x.index === body?.occurrence_index);
        if (!o) throw new ApiFailure(404, "occurrence_not_found", `Automation has no occurrence ${body?.occurrence_index}.`, { field: "occurrence_index" });
        if (typeof body.prompt !== "string" || !body.prompt.trim()) throw new ApiFailure(422, "invalid_request", "prompt is required.", { field: "prompt" });
        // A discussion forks at occurrence N: its OWN writable workspace, the
        // automation's folder mounted read-only (shape of commands.json "discuss").
        const d = {
          session_id: `discussion-session:${body.request_id}`,
          run_id: mint(`discuss:${body.request_id}`),
          session_kind: "discussion",
          workspace_root: `/tmp/stub-gateway/workspaces/session-discussion-session-${body.request_id}`,
          mounted_workspace: definitionOf(a).workspace_root,
        };
        a.discussions.push({ ...d, occurrence_index: o.index, prompt: body.prompt });
        return d;
      }
      if (sub === "seen" && method === "POST") {
        const s = seqOf(body?.attention_cursor);
        const latest = a.attention.reduce((mx, it) => Math.max(mx, seqOf(it.cursor)), seqOf(a.summary.attention.cursor) ?? 0);
        if (s === null || s > latest) throw new ApiFailure(422, "invalid_request", "attention_cursor is beyond the latest attention item.", { field: "attention_cursor" });
        a.seen_seq = Math.max(a.seen_seq, s);
        recomputeAttention(a);
        return { attention_cursor: `att1:${a.seen_seq}` };
      }
    }
    throw new ApiFailure(404, "not_found", `No stub route for ${method} ${path}.`);
  }

  async function handle(req, res) {
    const url = new URL(req.url, "http://stub");
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString("utf8");
    let body;
    let status = 200;
    let out;
    try {
      if (raw) {
        try {
          body = JSON.parse(raw);
        } catch {
          throw new ApiFailure(422, "invalid_request", "Request body is not valid JSON.");
        }
      }
      requests.push({ method: req.method, path: url.pathname + url.search, body: body === undefined ? undefined : clone(body) });
      if (options.failNext) {
        const f = options.failNext(req.method, url.pathname, body);
        if (f) throw new ApiFailure(f.status, f.body.detail.reason_code, f.body.detail.message, { ...f.body.detail });
      }
      out = await route(req.method, url, body);
    } catch (e) {
      if (!(e instanceof ApiFailure)) throw e;
      status = e.status;
      out = { detail: e.detail };
    }
    if (out && typeof out === "object" && RAW_BODY in out) {
      res.writeHead(status, { "content-type": out.type, "content-length": String(out[RAW_BODY].length) });
      res.end(out[RAW_BODY]);
      return;
    }
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(out));
  }

  return {
    handle,
    requests,
    autos,
    errors,
    fire: (id, spec) => fire(get(id), spec),
    /** Puts FAILED_ID back in its stopped state (the shots restart it more than once). */
    stopAgain: (id) => {
      const s = get(id).summary;
      if (id !== FAILED_ID) throw new Error(`stopAgain is for ${FAILED_ID} only, not ${id}`);
      Object.assign(s, { status: "failed", capabilities: ["revise", "resume", "archive", "discuss"], failed_reason: FAILED_REASON, failed_detail: FAILED_DETAIL });
      delete s.next_fire_at;
    },
    summary: (id) => served(get(id).summary),
    discussions: (id) => clone(get(id).discussions),
    occurrences: (id) => clone(get(id).occurrences),
  };
}

export async function startAutomationsStub(options = {}) {
  const stub = createAutomationsStub(options);
  const server = createServer((req, res) => {
    stub.handle(req, res).catch((e) => {
      res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ detail: { reason_code: "stub_error", message: String(e?.stack || e) } }));
    });
  });
  await new Promise((ok) => server.listen(options.port ?? 0, "127.0.0.1", ok));
  const { port } = server.address();
  return {
    ...stub,
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise((ok) => server.close(() => ok())),
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const i = process.argv.indexOf("--port");
  const port = i > 0 ? Number(process.argv[i + 1]) : 18951;
  const stub = await startAutomationsStub({ port, modelPins: process.argv.includes("--model-pins"), failedLive: process.argv.includes("--failed-live") });
  console.log(`automations stub on ${stub.url} (fixtures: ${FIXTURES_DIR})`);
}
