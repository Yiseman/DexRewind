# Interruption wait reliability - 2027-01-01

The 0.7 Windows video-production regression initially reported 35/36 project tests under concurrent rendering, followed by a clean 36/36 rerun. Its sanitized original log did not retain the failing line. An isolated reproduction deliberately delayed the real draft-media worker startup by 18 seconds: the original 300 x 50 ms polling loop failed at the readiness assertion (exit 1). This demonstrates a credible timing failure mechanism; it does not prove the exact cause of the original transient failure.

The replacement uses a 90-second monotonic deadline, checks for early worker exit/spawn errors, requires the completed marker and a parseable durable checkpoint, and awaits child termination before temporary fixture cleanup. File-content and independent acceptance assertions are unchanged. The same readiness check now serves the public demo, optional Gemini judge harness, and interruption tests. No model calls or hosted exports are needed for the validation.

Verification on Windows / Node 24.13.0:

- Same 18-second injected startup delay: targeted original test fails; patched test passes (real kill, resume, independent verification, exact rewind and unrelated caption preserved).
- Normal full suite: 39 project tests + 24 Omega tests, 63 passed, 0 failed.
- Three added guard tests: partial marker/missing checkpoint must wait, early exit/spawn error must fail, absent checkpoint must time out.
- Public judge demo: all nine independent cases pass; two verified writes, zero repeats, exact selective rewind.
- Scripted Gemini harness self-test: baseline exit 1, recovered exit 0, unrelated edit retained, zero repeats.
- The recorded 2:34 demo video records the earlier 60-test version; it remains valid historical evidence. This change adds tests without changing the workflow's functional behavior.

Omega continues to warn about its absent durable tool journal. The verified application checkpoint and idempotent file-capture logic are still responsible for avoiding duplicate writes; no claim of arbitrary recovery is made.
