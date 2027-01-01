# Verified results — 0.7 judge edition

## Current candidate (Jan 1, 2027)
- One real Gemini proposal request from Windows: 799 total tokens. Captured exact review. This was not arbitrary autonomous project execution.
- Independent cloud replay of that same proposal: nine independently authored behavior cases across two files; baseline FAIL (exit 1), actual Omega worker SIGKILL after one committed change; simulated independent human caption edit; resumed PASS (exit 0). Exactly two verified writes, zero repeats, exact final source comparison, selective feature rewind preserved caption.
- 27 original metadata-only events accepted by Future AGI (HTTP 200), both trace groups visible: 6 partial, 21 recovered OK (455 ms, trace cost display $0).
- Deterministic hosted evaluator working copy: FAIL before, PASS after. Not an official judge evaluation. See evidence/HOSTED-VERIFICATION.md.
- Cloud Connect AI UI test: exact command preview, explicit consent, project-local config install, trust reminder, Claude preview and cancel. Existing settings preserved and backups checked; stale, malformed, expired, disabled or symlinked config refused; same install idempotent. No native 0.7 Codex or Claude Code session certification.
- New judge demo replays captured proposal without new model calls, independently verifies exact source, performs SIGKILL+resume+rewind, leaves no persistent fixture. It does not claim to generate a new solution.

## Historical native Codex proof — separate releases
- 0.5: genuine Windows Codex change to seven of 15 booking-project files. 25 feature tests passed; after rewind all 15 matched baseline apart from authorized independent contact edit and all 20 baseline tests passed.
- 0.6: native Windows three-session capture, 47 automated tests, 33 recorded file hashes verified; targeted feature rewind preserved later unrelated feature and human edit; overlap refused. These provide native adapter evidence, not a 0.7 native certification.

## Scope & limitations
- 1–16 operator-selected existing disposable text files; supported observed replacement hunks only, max eight per patch. Shell writes, creates/deletes, binaries and unobserved actions excluded.
- Explicit feature labels; shared-file co-change warning is not semantic dependency reasoning. No global undo or external Codex process auto-interruption.
- Reviewed plan only; no arbitrary unseen-goal success guarantee. The application’s checkpoint prevents repeated verified writes in these tests; not a claim of universal transactional execution or native Omega durable tool journal.
- Local-only dashboard and unencrypted SQLite historical file contents; not a hardened sandbox or production-grade recovery system. Never test on sensitive work.
- Dependency acquisition needs npm registry or local cache. Windows convenience launcher is new and unverified natively; live proposal launcher was used on Windows separately. No official hackathon rank or score is claimed.

## Fresh extraction regression
Executed January 1, 2027 under Node.js 24.24.0:
- `npm test`: 36 local tests and 24 Omega/goal tests, 60 passed, zero failed.
- `npm run judge:demo`: PASS, two new traces with 27 events, baseline exit 1, resumed exit 0, nine independent cases, two verified writes, 0 repeats, human edit and rewind verified.
- Fresh dependency download could not complete in the restricted environment. Verification reused the original release's installed dependencies, with identical package-lock SHA-256. Dependencies are not distributed; a fresh machine needs registry/cache access.
- Omega emits a warning when no durable SDK tool journal is configured; this demo's application-owned checkpoint and exact file assertions independently verify zero repeated writes in this run.
- Actual dashboard entry point `npm start` maps to `node app/dashboard.mjs`; direct test on a fresh loopback port returned the DexRewind HTML successfully (server then stopped). No new browser test or native Windows launch in this packaging pass.
