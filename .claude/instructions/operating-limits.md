# Operating Limits

## Search & inspection

- Search before reading — use Grep/Glob to find the relevant file(s) before opening them; don't open files speculatively.
- Inspect only files relevant to the current task.
- Avoid repository-wide reads; scope grep/glob patterns narrowly.
- Exclude `node_modules`, `build`, `.dart_tool`, `.git`, `.tool-results` from searches by default, unless the task is specifically diagnosing something inside one of them.
- Don't re-inspect a file already read this session unless it changed.
- Don't read generated outputs (compiled `functions/lib/**`, `build/`, `.dart_tool/`) unless diagnosing a build/runtime generation problem specifically.
- Summarize large command output before returning it in chat — don't paste raw multi-hundred-line output.
- For logs, use exact/targeted grep patterns instead of reading a complete large log file.

## Subagents

- Default: no subagents for ordinary tasks.
- Maximum one subagent, and only when the task clearly spans independent layers (e.g. Flutter client + Functions backend) that genuinely benefit from parallel research.
- More than one subagent requires explicit human approval in the current turn.
- Never launch multiple agents to inspect the same repository areas.
- Report before launching any subagent — state why the task needs one before calling it.

## Model

- Sonnet is the default Cleanza development model.
- Opus is reserved for unresolved architectural/root-cause work Sonnet has genuinely stalled on.
- Do not switch to Opus automatically.
- Ask for approval before switching to a higher-usage model.

## Session

- One issue per session.
- Recommend `/clear` when moving to an unrelated issue.
- Use `/compact` when the current issue must continue but context has grown large.
- Do not carry full historical debugging narratives into a new task — summarize durable facts instead.
- Persist only durable facts (canonical owners, root causes, fixed bugs) into the concise project docs (`.claude/architecture/*.md`, `.claude/testing/*.md`) — not into chat history.
