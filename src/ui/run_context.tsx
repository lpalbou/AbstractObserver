/**
 * "Context" of one automation run: what the run was given, opened from the kit panel's Context
 * button (`AutomationPanel.onOpenContext`) in the kit's modal (a phone gets the full-screen sheet).
 * Now panel-chat's `RunContextDialog` (opened by `AutomationPanelWithMarkdown.readRunContext`).
 *
 * Where each fact lives (AbstractRuntime `automations/controller.py` prepares an occurrence's inputs
 * at admission; AbstractGateway serves them):
 * - the run is the occurrence's own `run_id` (the controller's child run, `parent_run_id` = the
 *   automation id);
 * - `GET runs/{id}/input_data` → `input_data`: the flow's entry pins of that run — `context.messages`
 *   (the earlier runs carried in, each message stamped `metadata.kind === "session_turn"` with its
 *   own run id; a finished run's record also holds its own turn after them, which was not carried
 *   in), `context.task`, `system`, `prompt`, `provider`, `model`, `tools`;
 * - `GET runs/{id}` → `session_history`: the window's receipt (`replayed_messages`,
 *   `replayed_tokens`, `max_tokens`, …), absent for a run that starts fresh. `input_data` never
 *   carries it (the gateway serves the entry pins only, `_runtime` is not one).
 * - this run's trigger message as the agent received it: the occurrence's `user_turn`.
 *
 * `run_context_view` is pure (the tests map every shape); numbers are READ from the receipt, never
 * counted or estimated. `RunContextBody` renders a state; `RunContextDialog` reads both routes off
 * the render path (a loading and a failure state in plain words).
 */
// The view itself moved to panel-chat (spec H: any host of the automation panel opens it; the
// earlier messages are the shared chat card, the raw inputs its JsonViewer). This module keeps the
// Observer names its tests and callers use.
export {
  RunContextBody,
  RunContextDialog,
  runContextView as run_context_view,
  runContextSummarySentence as summary_sentence,
  type CarriedMessage,
  type RunContextData,
  type RunContextReader,
  type RunContextState,
  type RunContextSummary,
  type RunContextTarget,
} from "@abstractframework/panel-chat";
