> Historical archive. Describes an earlier release; see RESULTS.md for current verification.

# DexRewind 0.5 — Rewind AI. Keep your work.

Local hackathon MVP / experimental alpha. This is the **integrated** successor to the separate 0.3 goal sandbox and 0.4 file capture trial. The earlier archives remain unchanged. The two recovery modes are distinct: real local fixture files (verified pre/post receipts) and a simulated calendar/tasks/documents workspace (Future AGI Omega workflow). No services/accounts are connected. No hook is active on extraction.

## Quick start (Windows PowerShell or Linux/macOS shell)

Requirements: Node.js 24, Git on PATH, and a browser. From a fresh directory (not an existing repo; no sensitive data):

```sh
cd DexRewind-0.5
npm --prefix goal ci --ignore-scripts --no-audit --no-fund
npm test
npm start
```

Open **http://127.0.0.1:8765/**. The file panel starts with two explicitly allowed training files, `config.mjs` and `release.md`. The Goal Recovery panel starts Studio X's simulated launch at Jan 11, 2027, and can exercise the pinned Omega 1.17.0 engine with no model provider required. Apply only reviewed plans. The app uses a local temporary goal sandbox; it resets across server restarts. The file capture ledger persists in `private/`.

On Unix restrict the vault using `chmod 700 private` and keep the extraction folder private. On Windows create the extraction inside a directory with a current-user-only ACL (and SYSTEM/administrator as appropriate). Do not store shared projects or private material in the fixture. Neither zip nor base64 is encryption. The dashboard assumes a trusted local workstation; no OS-level user authentication. Do not expose or forward the port. Close other copies of DexRewind using port 8765 before launch.

## Connect Codex — review first

1. Keep the extracted `project` folder disposable. A fresh installation can choose 1–16 named existing safe files under `project` using `node setup.mjs config.mjs release.md`; this writes an explicit allowlist only. No directory scanning. Never use sensitive files or a real project for this alpha. Do not reuse a journal across scopes. The default fixture already has this allowlist.
2. Print the hook proposal: `node propose-hooks.mjs codex`. Inspect both commands; they pass only a native hook event from stdin to the local capture script. Verify that the intended absolute script path and Node executable are correct. **Do not enable hooks or trust a project without the owner's explicit approval.**
3. If approved, create `project/.codex/hooks.json` from the printed JSON in UTF-8. Approve the exact hooks via the installed Codex client's normal project trust/hook review flow. Reopen/start a new Codex thread in this project. The proposal generator does not register anything. Nothing changes in global settings. Remove the isolated hook file after testing.
4. Optional MCP integration: print `node propose-mcp.mjs`. After reviewing, create `project/.codex/config.toml` or merge that stanza into an existing project-scoped configuration in a disposable project. Do not replace unrelated config. The three MCP tools inspect status and propose goal revision/undo; the dashboard is where the user reviews and confirms. Goal data is synthetic.
5. Ask Codex to use its normal built-in patch editor to change Jan 11 to Jan 18 in **both** `config.mjs` and `release.md` in one turn. Keep other lines intact. Verify `node project/check.mjs` before/after. `apply_patch` pre/post hook payloads are accepted only if their event identity, allowlisted paths, old text, predicted bytes and actual bytes match. If capture is missing or unsupported, do not backfill it or assume it was observed. If successful, the dashboard lists the observed group.
6. Edit `owner` in `config.mjs` yourself, then press **Alt+Shift+R** in the file-recovery dashboard (or click Preview rewind). Confirm once after reviewing both files. Check the fixture: date should return to Jan 11, owner should remain yours. Repeat with a same-line human edit; the whole group must refuse without writing either file. The keyboard shortcut opens preview only, never applies; ordinary Ctrl+Z is untouched.

Claude: the parser supports a narrow `Edit`/existing-file `Write` event shape as **experimental fixture-level support**. Run `node propose-hooks.mjs claude` to review a proposal; do not claim live compatibility or enable Claude automatically. The Windows 0.4 native Codex trial previously tested two single-file edits; multi-file native delivery on Windows is not yet established. Hosted Codex tool selection for the 0.3 synthetic goal was separately verified on Windows. This 0.5 cloud suite uses native-shaped fixtures, actual filesystem operations, actual MCP SDK calls and actual Omega workflow runs; it does not consume the user's Codex limit or replay a hosted model turn.

## What is new?

- A single dashboard with two recovery modes, scope, chronological observed-turn timeline, explicit latest-group review and audit entries. Grouping uses the hashed session/turn ID for Codex; Claude groups by invocation until real turn identity is verified.
- Multiple existing allowlisted UTF-8 files in a patch and multiple observed patch invocations in a single turn. Each exact replacement block is independently predicted against actual pre-edit bytes. Repeated edits on the same file are combined only when the earlier saved after-state matches the later before-state. Missing, failed or unsupported observed tool events block the group. No scanning, no transcript reads, no shell interception or permission override. Unobserved tools are **not** covered; a turn entry represents observed supported edits, not a guarantee about every action the agent took.
- Whole-group preflight before any write, immutable single-use review ticket, five-minute expiry, conflict detection, byte-level verification after each write and final group verification. A raced or failed multi-file operation can be partial: the UI reports it clearly, lists files successfully applied/attempted in the response, refuses to claim success and makes no automatic retry or compensating overwrite. External writers can race individual renames and interrupted processes can leave a partial on-disk result. Never use this alpha on valuable material. Cross-file filesystem writes are not atomic.
- Retained audit history; only the latest eligible group has reversible payloads. See `app/store.mjs`. The ledger records synthetic file bytes, hashes and redacted IDs rather than raw hook inputs or chat history. Older payloads are cleared on supersession; deleting or securing the local vault is the operator's responsibility. `private/` is excluded from publication except the clean example scope file. No automatic global trust, shell writing, or capture of creates/deletes/renames, arbitrary edits or files larger than 256 KiB. Context-anchored or ambiguous patches may be refused.
- The original engine, MCP client, planner and Omega workflow live under `goal/` with pinned dependencies and original tests. UI gateway requires a browser-origin token to approve plans. Local trusted processes can still interact with the underlying loopback service; this is a review boundary, not a tamper-proof human-authentication boundary.

## Tests and evidence

`npm test` runs the grouped file tests and the existing goal tests plus the unified gateway test. The cloud run verifies file bytes, rollback conflicts, duplicate/failed/expired events, stale plans, grouped scope, separate-process hook envelope correlation, actual MCP SDK discovery/proposal and Omega trace/checkpoint output. The companion evidence archive includes live dashboard screenshots and a recorded-fixture demonstration (not an unedited recording of a hosted model). Windows native multi-file and Claude validation remain outstanding. Do not publish or submit without checking hackathon rules and user approval.
