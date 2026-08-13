---
description: Check current Claude plan usage and recommend NORMAL / CONSERVE / WAIT_FOR_RESET before starting the next task
---

Do not call a subagent. Do not scan the repository. This is a usage check only.

1. Run `/usage` (invoke it directly if this session can; otherwise ask the user to run it and paste the result). Do not fabricate numbers if it isn't available — say so explicitly instead.
2. Read the current 5-hour window usage and the weekly usage from its output.
3. Classify:
   - **NORMAL** — both the 5-hour and weekly figures are comfortably under their limit (roughly <70%).
   - **CONSERVE** — either figure is in the 70–90% range, or already close to a reset boundary. Recommend: prefer Sonnet over Opus, avoid subagents, keep the next task narrowly scoped, use `/compact` instead of continuing to grow context.
   - **WAIT_FOR_RESET** — either figure is at or above ~90%, or usage is already blocked. Recommend waiting for the next reset window before starting new work, unless the task is urgent.
4. If `/usage` isn't available in this session, report that plainly and default the recommendation to **CONSERVE** rather than guessing NORMAL.

Report:

```
FIVE_HOUR_USAGE:
WEEKLY_USAGE:
RECOMMENDATION: NORMAL / CONSERVE / WAIT_FOR_RESET
```
