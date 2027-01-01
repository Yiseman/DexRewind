> Historical archive. Describes an earlier release; see RESULTS.md for current verification.

# DexRewind 0.4 alpha | Isolated Windows trial

**Windows alpha validated on 30 December 2026.** Two ordinary Codex file changes were captured through project hooks. The user confirmed one selective undo. The other preview blocked an overlap. The temporary hook file was removed after testing. No hook is installed by extracting this package.

## Project layout

- project/launch.txt is the only allowed file. Use synthetic text only. Do not put private information in it.
- app/ contains the Node 24 capture handlers, a loopback dashboard and the unchanged v0.3 file adapter. Git is required for three-way merging. The capture dashboard has no npm dependencies.
- private/ is outside the disposable project. The Windows installation restricts this directory to the current user and SYSTEM. Do not share it. Recreate it with a user-only ACL before use in a new location.
- propose-hooks.mjs prints a proposed definition for the folder where it runs. It never installs hooks. The separate Claude definition is experimental and has had no live test.
- The separate evidence archive contains the hosted MCP trial and an inert config example. The file capture package runs independently of the v0.3 sandbox.

Run from the alpha root with Node 24 and Git on PATH.

    node --test tests/capture.test.mjs tests/boundary.test.mjs
    node app/dashboard.mjs

Open http://127.0.0.1:8784/ on this computer. A fresh dashboard waits for a verified edit. It checks the local event journal, never scans files for changes. Preview undo computes an inverse and presents both versions on the page. Cancel, expiry, a changed hash or an overlapping edit prevent confirmation. A valid confirmation is single-use. The adapter rechecks the candidate and the resulting bytes. It cannot exclude a simultaneous external write between the last comparison and rename. This alpha assumes a single operator and a trusted local machine.

## Repeating the native trial

Extract the alpha in a new, local user-only directory. Use the supplied clean seed, never a real workspace. The extracted private/ folder must exist before launch. Do not reuse the trial ledger. Stop any older instance on port 8784 before running a fresh one. The two test suites operate on temporary fixtures only.

    node propose-hooks.mjs codex

Review the two synchronous commands printed to the console. If the path to Node contains spaces the proposal uses node on PATH, so check the executable visible to Codex. The original Windows run used the local short path to node.exe. Paths must be regenerated and reviewed after relocation. Never restore a trust hash or command from an older test. This alpha does not automate project trust or client authentication.


After explicit approval only, save the reviewed JSON in UTF-8 without BOM at project/.codex/hooks.json inside this disposable package. Use the installed client's hook review and project trust controls, limited to this isolated project. Check hooks/list and verify the exact matcher and commands. Do not use a global hook, disable trust checks, or ask the editing model to call capture functions. An earlier Codex thread will not automatically pick up new project configuration.

1. Use a normal Codex patch on the date in launch.txt. Require a paired capture receipt. If the hook does not fire or the response shape is unsupported, report an uncaptured edit. Do not backfill it.
2. Let the user independently change the owner line in that same file. Keep the encoding and line endings intact. Preview once and stop for the user's own dashboard confirmation.
3. Byte-compare the result to the original plus only the user's edit. Preserve a hash record without storing a conversation.
4. On a fresh captured date edit, have the user change that same date. Require a conflict, no confirmable ticket and identical before/after file hashes.
5. Retain the evidence for the supported file and the local review screen only. Keep recordings free of other windows. Remove the project registration when the trial is over.

## Design and privacy

Only the single allowed existing file can be captured. The Codex parser supports one exact replacement hunk without fuzzy context. The Claude adapter handles a unique Edit or an existing-file Write. It is separate, inactive and unverified with the live client. Raw stdin, session IDs, transcript paths, tool responses and chat messages are not written by the hooks. The separate test harness records only test identifiers, scripted prompts and selected test events. A hashed invocation key and file-content digest correlate events. The SQLite ledger stores reversible file bytes for the pending or current verified capture. This material is sensitive even though it is base64 encoded. Successful undo or supersession clears the payload. Pending entries expire on the first journal access after ten minutes. The dashboard polls that journal while open. No global shortcut, shell interception, directory watcher or permission override is included.

The input and postcondition checks are conservative. Unsupported or unverifiable events create no new receipt. The hook does not deny the underlying edit. A missing post is treated as an incomplete capture, without assuming cancellation. Ordinary unsupported tools never trigger the patch matcher. The journal is an experiment, not a tamper-proof audit log. The dashboard is loopback-only with a browser origin check and a page token. It does not authenticate the OS user.

[Codex lifecycle and hook review](https://learn.chatgpt.com/docs/hooks) Â· [Claude Code hook reference](https://code.claude.com/docs/en/hooks) Â· [Claude Code local settings](https://code.claude.com/docs/en/settings)

