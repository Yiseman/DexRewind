> Historical archive. Describes an earlier release; see RESULTS.md for current verification.

# DexRewind — feasibility prototype v0.0.1

**Private development checkpoint, 29 December 2026. Not a competition submission or a finished agent.**

## What is verified
- Omega core 1.17.0 loads under Node 24 and runs a six-step reconciliation workflow.
- The demo runs a genuine child worker. The worker commits calendar and task effects, then hangs before Omega checkpoints that task. The parent terminates it using SIGKILL, modifies the stored goal and two unrelated human-controlled fields, then resumes the saved Omega checkpoint in a fresh worker.
- The resumed workflow reads live, versioned state and the latest goal. It corrects the previously committed launch date, deadline and trailer choice, completes the release copy, and preserves both human notes. A subsequent reconciliation wrote nothing.
- SQLite transactions record each field mutation with its prior value, owner, version, and goal revision. A field last changed by a human is not silently overwritten. Downstream writes requiring mismatched dependencies are blocked. Final verification compares actual state to target state; orchestration success alone does not mean goal success.
- Six Node tests passed, including 100 deterministic generated goal revisions, same-field conflicts, dependency blocking, invalid dates, and idempotent re-runs.

## Run
Requires Node.js 24 (including node:sqlite), npm and network access to the npm registry for the dependency.
```sh
npm ci --ignore-scripts
npm test
node demo.mjs
```
The demo creates a fresh temporary sandbox with three logical application namespaces in a local SQLite database. It prints its checkpoint, real process termination, resumed goal, final state and write count. No API keys or live business apps needed. The SDK may emit the no-tool-journal warning: calls may repeat during recovery. The local SQLite-backed reconciliation is deliberately idempotent and skips already-correct writes; this is not proof of exactly-once behavior for remote services.

## Scope and honest limitations
- The three apps (calendar, task board, documents) are **simulated logical services**, not live integrations. A single SQLite database is an intentionally small proof; real independent APIs and changing versions need dedicated adapters, conditional writes and their own deduplication.
- The goal compiler and dependencies are **hand-authored for one domain**. This version uses a deterministic Omega workflow, not an LLM agent interpreting arbitrary language. No model intelligence or production-readiness claim.
- A blocked conflict must be resolved by a human; no automatic overwrite or claim of success. A later revision during repair can produce a mismatch at verification. Implement a bounded re-reconciliation loop before final demo.
- Irreversible actions are not supported. Do not connect personal accounts. Add explicit preflight/approval boundaries and never claim an external effect was undone without evidence.

## Contest direction
Problem 02 (enterprise engineering) and prize Track 1 (Omega durability) are the proposed route. The differentiator to prove is revising intent while a workflow is interrupted, preserving valid work and human edits, and resuming under the new goal. Prior art includes Backa (https://backa.ai/), EvoUndo (https://github.com/evoundo/evoundo), Basis S3 compensator research (https://www.basis.ai/blog/undo-for-agents/), and Omega's own checkpoint recovery (https://docs.futureagi.com/docs/omega/guides/durability-rewind-hitl/). No claim of first-ever undo.

## Next milestones
1. Expose independently instrumented sandbox adapters and an inspectable dependency graph, with real receipts and conflict reporting.
2. Add an actual model-driven Omega agent to interpret unseen natural-language revisions into structured intent changes, validate scope and clarify ambiguity. Keep all mutations deterministic and guarded. Verify cost and provider availability.
3. Build held-out live scenarios: multiple interruption points, stale versions, same-field conflict, second revision, irreversible action gate, duplicate delivery, human edits. Compare against restart, blanket rollback and no-agent baselines, score correctness and preservation separately.
4. Show the before/after state, trace, actual interruption, recovery and verification in a compact demo. Prepare submission artifacts only after these pass.

## Alpha 0.2 update
See [INTEGRATION.md](INTEGRATION.md). Added a local web interface, preview/commit with stale-state rejection, multi-level goal undo including baseline, keyboard Ctrl+Z in the dashboard, an optional model-powered schema-constrained Omega intent planner (fixture-tested only), and a proposal-only stdio MCP server validated with a standard MCP client. Native Codex and Claude Code integration is supported in design via MCP but not yet verified using their installed clients. The platform remains a synthetic sandbox.

## Alpha 0.3: live crash drill
The dashboard now launches an isolated, freshly seeded demo workspace, starts a real Omega child process, waits for a committed tool step, saves its checkpoint information and kills that child with SIGKILL. The actual persisted state remains visible. Make a human edit and preview a revised goal, then confirm. The server takes the Omega resume path against the previous checkpoint, and the interface displays independently verified state plus the crash evidence. This is a deliberately injected interruption, not an arbitrary OS failure monitor. The CLI and browser tests still exercise real processes and actual persistent sandbox effects. See FILE-ADAPTER.md for the separately tested same-file selective undo proof; it is bundled, but native client hooks and desktop integration are not enabled.

## Local model test
See MODEL-TEST.md. A real local Qwen2.5-1.5B model through llama.cpp and Omega was tested. The first development benchmark passed only 4/12; improved prompt and conservative validation passed 12/12 development and 12/12 held-out cases (invalid dates safely rejected). A full actual browser interaction with live model, real interrupted process, new goal, human edit, and checkpoint resume passed. Model weights/binaries are intentionally not included. Actual Codex/Claude Code hosts and broad native tool integration remain unverified.
