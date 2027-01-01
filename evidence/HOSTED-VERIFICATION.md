# Hosted verification summary

Verified January 1, 2027 in the team's Future AGI workspace. Both metadata-only Omega trace records were accepted and independently inspected in Observe. The original interrupted workflow had six events and appeared partial (UNSET); the recovered workflow had 21 events and appeared OK (455 ms, displayed cost $0). The one live Gemini proposal preceded and was separate from this replay.

A deterministic hosted code evaluator was tested twice using independently measured outputs:

| Condition | Before | After |
|---|---|---|
| Goal reached | false | true |
| Independent edit preserved | true | true |
| Unintended writes | 0 | 0 |
| Repeated writes | 0 | 0 |
| Verdict | FAIL | PASS |

The baseline evaluator rejected the goal condition; the recovered result matched all four conditions. These are working-copy hosted evaluation results, not an official hackathon score and not automated evaluation of the attached traces. Private workspace links and original raw trace IDs are retained for authorized judging, not published in the repository. Reproduce the functional experiment without credentials with `npm run judge:demo`. The demo creates fresh local trace IDs and never uploads automatically.
