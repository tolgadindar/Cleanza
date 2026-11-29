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

## Subagents — team-based orchestration (2026-11-25)

- Default for an ordinary single-file/single-flow task: still no subagents — do the work directly.
- For a task that genuinely decomposes into independent, non-overlapping sub-parts (e.g. Flutter client + Functions backend + web-landing, or N independent categories/files), the orchestrator (this session) may dispatch a **team of up to 5 subagents in one message** (parallel `Agent` tool calls) instead of needing per-use human approval for going beyond one. Team size must match real decomposition — don't split a task into 5 just to fill the number.
- Before dispatching a team, state: team size, each member's exact scope (files/area/question), and why the work genuinely splits this way. This disclosure replaces the old blocking-approval gate — it's a report, not a request.
- Never assign two concurrently-running subagents overlapping scope (same files/same repository area) — split by area, not by redundant double-checking.
- Any subagent that edits files while siblings are also editing concurrently must use `isolation: "worktree"`, so parallel edits can't clobber each other; the orchestrator reconciles/merges results itself once every member reports back.
- Cross-agent dialogue ("each agent asks its neighbor questions" from the team methodology): subagents don't share a live channel with each other in this tool surface. Simulate it as the orchestrator — after the first round of reports, forward each member's relevant findings to the others as a second, targeted round of follow-up (max 2 rounds total), then synthesize yourself. Never claim subagents "talked to each other" in a report — say the orchestrator relayed between them.
- Self-development (sub-teams): a team member that finds a genuinely separable sub-problem inside its own scope may itself spawn up to 2 of its own subagents for that sub-problem (one extra nesting level only), and must say so in its own report so the orchestrator can account for the added cost.
- Every non-negotiable rule in this project (Git Safety, Architecture Preservation, Deployment Control, Firebase & Data Security, Reporting Format) binds every team member exactly as it binds the orchestrator — delegating a task never delegates away these rules. Brief each subagent with the specific rule(s) its scope touches.
- Cost awareness: a team multiplies token/usage cost roughly by its size. Reserve teams for work that is actually parallelizable; a task that's really sequential (step 2 needs step 1's output) stays single-agent even if it has multiple steps.

## Model

- Orchestrator role (this session, when running a subagent team): Opus, medium effort — plans, decomposes, dispatches, synthesizes, and verifies; does not do the hands-on implementation itself once a team is dispatched (small glue/merge work between members' outputs is fine). Switching this session's own model/effort is a user-facing setting (`/model`, or the app's session controls) — state the recommendation, don't flip it yourself without the user doing it or explicitly telling you to.
- Worker subagents in a team: Sonnet by default (unchanged) — same as single-agent work.
- Opus (for the orchestrator or a worker) is otherwise still reserved for unresolved architectural/root-cause work Sonnet has genuinely stalled on, or for orchestrating a team as above.
- Do not switch to Opus automatically outside those two cases.
- Ask for approval before switching to a higher-usage model outside those two cases.

## Session

- One issue per session.
- Recommend `/clear` when moving to an unrelated issue.
- Use `/compact` when the current issue must continue but context has grown large.
- Do not carry full historical debugging narratives into a new task — summarize durable facts instead.
- Persist only durable facts (canonical owners, root causes, fixed bugs) into the concise project docs (`.claude/architecture/*.md`, `.claude/testing/*.md`) — not into chat history.
