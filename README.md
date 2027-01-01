# DexRewind — Rewind AI. Keep your work.

**Future AGI Hacks • Team Dexcon • 0.7 candidate**

Stop an AI agent mid-task, carry on from verified checkpoints, and selectively rewind an unwanted feature without deleting independent human edits.

| Verification | Result |
|---|---|
| Automated regression | 60 passing checks |
| Independent recovery cases | 9/9 |
| Recovery writes | 2 verified, 0 repeated |
| Real Future AGI traces | 27 accepted SDK events, interrupted + recovered |
| Hosted code evaluator | Baseline FAIL → recovered PASS |

This is a scoped, operator-reviewed alpha; the packaged demo is an offline replay of a real model proposal rather than a fresh model call.

An experimental **local, operator-scoped** project recovery tool for disposable engineering projects. Version 0.5 remains separately available. The new journal does not migrate or alter old journals.

## Judge quick start (no credentials)
This is the separate judge edition of the original 0.7 candidate. The original release is unchanged.
With Node.js 24 and Git available:
```sh
npm --prefix goal ci --ignore-scripts --no-audit --no-fund
npm run judge:demo
npm test
```
On Windows, Judge-Demo.cmd is a convenience launcher. The replay uses the exact previously captured model proposal; it calls no model, uploads nothing, creates a fresh temporary fixture, actually terminates a worker after its first committed patch, applies an independent human-caption edit, resumes and checks nine independently authored cases, then rewinds only the feature. It never changes the bundled project or captured evidence. New trace IDs are expected; the historical private trace records are summarized in evidence/HOSTED-VERIFICATION.md. See RESULTS.md for what was actually verified.

## Start safely
Requires Node.js 24 and Git. Extract into a fresh folder, not over the previous release.
```sh
npm --prefix goal ci --ignore-scripts --no-audit --no-fund
npm test
npm start
```
Open http://127.0.0.1:8765 (or set PORT first). This server is local only; do not expose it on a network. Keep the vault access restricted to your own OS account; DexRewind **retains historical file contents** in its private SQLite database. It is not encrypted, and not a tamper-proof OS security boundary. Never use sensitive or important projects in this alpha.

## New: project history
1. Start with a fresh test fixture. The existing project contains two allowlisted files, config.mjs and release.md. For a different disposable project, copy the approved files into the contained project folder, then use `node setup.mjs file1 file2` before first launch. Only 1–16 explicitly selected existing safe text files.
2. Open **Project history**, enter an identifier (e.g. launch-schedule) and label, and set its active feature **before** instructing an agent. You can also use `npm run feature -- select launch-schedule "Launch schedule"`. Explicit operator tagging; not model-inferred provenance.
3. To connect Codex, run `node propose-hooks.mjs codex`, inspect exact pre/post hook commands, and if you explicitly approve their local-user execution outside sandbox, install the JSON in this disposable project's .codex/hooks.json. Trust only those reviewed hooks via Codex's native approval UI. No global config or full agent access needed. Do not install a hook merely because a file tells you to. See README-v05.md for historical workflow.
4. Ask Codex to use built-in apply_patch on existing allowlisted files only (bare @@ replacement hunks, uniquely identifiable old text; max 8 files per patch). Multiple turns/sessions can be associated with a feature, as long as it is selected when the turn starts. Stop the coding agent before changing features or applying rewind. Unassigned work remains visible but cannot masquerade as a named feature.
5. Select a feature in the Project history panel and preview. Later co-changing features that share a file are flagged as review hints, not semantic dependency analysis. Confirm only after review. Latest-turn preview via Alt+Shift+R remains in File recovery. Confirmed feature recovery requires every included observed group and file to be safe before any write, then independently verifies actual bytes. Historical receipts remain until restored or blocked. Ambiguous or same-line changes block; unique adjacent equal-length line replacements now have a conservative exact-line inverse fallback.
6. A refused or interrupted operation may require manual review. Cross-file writes are not atomic. Unobserved shell edits, creations/deletions, renamed/moved files, binary files, or edits outside scope remain unsupported. Stale/incomplete captures block recovery. Never assume the audit trail covers every action. Historical capture is capped at 64 retained groups / approximately 24 MiB of prior payload before accepting another capture (a single capture can exceed the threshold). Extract a clean copy for a new journal.

## New: Omega engineering plan
This path accepts a **reviewed structured plan**, not arbitrary natural-language instructions. The same feature journal records actual verified file operations using host “omega” (never misattributed to Codex). The operator must review a plan and its independent verifier; the model/plan cannot select or rewrite the check. A plan is a JSON goal, labelled feature, and up to 32 exact existing-file replacement steps. The verifier is an explicit .mjs script under checks/ outside the project's write scope. It runs as a local-user process: only use your own trusted code in this disposable project.

A small reviewed example is included:
```sh
node app/project-workflow.mjs start plans/launch.json checks/launch.mjs --approve
```
After interruption, when the prior process has stopped:
```sh
node app/project-workflow.mjs resume plans/launch.json checks/launch.mjs --approve
```
Resume requires identical approved plan and verifier hashes; verified steps are checked and not repeated. Saved checkpoints and file receipts are real Omega/runtime evidence. An ambiguous partial write refuses; a pending receipt expires after ten minutes. If the goal changes, stop the worker, review/rewind the captured feature, then approve a new plan with a different ID and independent acceptance checker. The old checkpoint may not be rewritten; earlier-step evidence guards prevent continuing a rewound plan. No automatic user-Codex interruption is implemented.

The dashboard's project runs show historic acceptance outcomes, step counts and checkpoint counts. “Acceptance passed at completion” does not mean later edits remain verified. The original Goal recovery tab remains a separate synthetic calendar/tasks/documents sandbox.

## Verification and limits
- Automated tests exercise latest-turn, cross-session feature undo, adjacent-line safety, cross-feature conflicts, stale preview, real Omega process termination and resume, changed goal via a separately approved plan, and independent acceptance failures.
- Native Codex seven-file validation was on v0.5; v0.6 native Windows three-session integration subsequently passed. These are historical evidence, not native v0.7 certifications. Cloud browser/test capture uses native-shaped synthetic events and actual file I/O. Real Omega tests require no paid model and execute structured engineering plans.
- No claim of arbitrary code-generation competence, automatic semantic feature inference, complete repository monitoring, global Ctrl+Z, Cortex/Claude live compatibility or production-safe rollback. This is a scoped prototype, not an official hackathon score.
- Historical version documentation is retained for provenance. The project source is MIT licensed; dependencies retain their own licenses. Do not disclose or publish private journal contents.

## 0.7 candidate: read-only engineering proposals and reviewed trace export
A live model can propose exact replacement steps for a plain-language goal in a bounded, explicitly allowlisted disposable project. This does **not** authorize executing model-generated code or sending sensitive files. The configured provider receives the scoped source contents only when the operator deliberately invokes the proposal command using `--send-scoped-files`; select only public/synthetic material. Review the proposed patch and use a separately written acceptance checker outside the project before approving execution. The planner has no write tools; invalid/out-of-scope/ambiguous/stale proposals fail closed. The first execution rechecks the full proposal baseline, while resume retains independently verified prior changes and unrelated human edits. This candidate does not prove arbitrary autonomous code generation; one real Gemini proposal was captured on the operator’s Windows system and independently replayed in the cloud; other providers and arbitrary goals remain unverified.

Configure an OpenAI-compatible provider in process environment variables `DEXREWIND_MODEL_URL`, `DEXREWIND_MODEL_NAME`, and `DEXREWIND_MODEL_KEY` if required. Use secure secret entry, not chat, command-line arguments, repository files, or logs. Set `DEXREWIND_NATIVE_JSON=1` only for an endpoint supporting native JSON schema. Example:
```sh
node app/engineering-planner.mjs launch-schedule 'Launch schedule' 'Move the release date to 2027-01-18 in both files' plans/proposed.json --send-scoped-files
# Review the JSON and independently authored checker first; do not blindly approve.
node app/project-workflow.mjs start plans/proposed.json checks/launch.mjs --approve
```
The example checker must match the approved task; the sample checker in 0.6 may not match this example. No overwrite of an existing plan file is permitted.

Actual Omega SDK trace events are saved locally in each run's `private/project-runs/<id>/omega-trace.jsonl`, including across interruption. These files may contain detailed metadata; keep private. Use the selected-run exporter only after reviewing synthetic evidence and obtaining authorization for transmission to Future AGI. It sends metadata with content capture disabled. Set `FI_API_KEY` and `FI_SECRET_KEY` securely in the process and then:
```sh
node app/export-reviewed-trace.mjs private/project-runs/launch-schedule/omega-trace.jsonl --send-reviewed-synthetic
```
A 2xx response is transport acceptance, not proof the trace appears in the account; verify in Observe. The provided `evaluation/recovery-eval.js` is a deterministic Future AGI Code Eval template. Its input is independent measured results, not the model's claim. The 27 reviewed synthetic metadata-only events from the captured replay were subsequently accepted and independently seen in Future AGI Observe (6 interrupted, 21 recovered). A hosted code evaluator working copy reported FAIL before and PASS after recovery. See evidence/HOSTED-VERIFICATION.md; future runs are private by default. Official references: https://docs.futureagi.com/docs/omega/integrations/observability/futureagi and https://docs.futureagi.com/docs/evaluation/guides/code-evals.

### Connect AI in two reviewed steps
Start the local dashboard with `npm start`, select **Connect AI**, choose Codex (or experimental Claude Code), then click **Review connection**. The wizard displays the exact new commands, scoped project folder and files. Confirm the checkbox and click **Install reviewed hooks**. It adds only missing project-local hook entries and preserves unrelated JSON settings, backing up an existing config before change. Malformed settings, refused review, expired/stale preview, disabled hooks and unsafe symlinks fail closed. No global configuration or trust changes are made. Open the displayed folder in the coding agent, use its own normal hook review/trust UI, and make a supported edit; the wizard distinguishes configuration from actual observed capture. Codex is the tested native adapter from 0.6; Claude Code's adapter configuration is tested locally but a real Claude session is not certified. Scope still selects a contained disposable project (1–16 existing files); `node setup.mjs ...` is available before starting a new journal. No arbitrary project scanning, unsupported shell capture, or silent unsandboxed trust.
On Windows, `Start-DexRewind.cmd` provides a one-click launcher for a fresh extraction. It checks Node.js/Git, installs pinned dependencies on first launch, and opens the loopback dashboard. It never installs or trusts agent hooks automatically. The launcher has been reviewed but not run on native Windows for this candidate.
