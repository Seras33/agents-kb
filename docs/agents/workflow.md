# Workflow orchestration

## 1. Plan node default

- Enter plan mode for any non-trivial task (3+ steps or architectural decisions).
- If something goes sideways, stop and re-plan immediately; do not keep pushing the wrong approach.
- Use planning for verification steps, not only for building.
- Write detailed specs upfront to reduce ambiguity.

## 2. Subagent strategy

- Use subagents liberally to keep the main context window clean.
- Offload research, exploration, and parallel analysis to subagents.
- For complex problems, use more subagents (parallel compute).
- One clear objective per subagent for focused execution.

## 3. Self-improvement loop

- After any correction from the user: update `.analysis/tasks/lessons.md` with the pattern.
- Write rules for yourself that prevent the same mistake.
- Iterate on these lessons until the mistake rate drops.
- Review lessons at session start when working on this project.

## 4. Verification before done

- Never mark a task complete without proving it works.
- Diff behavior between main and your changes when relevant.
- Ask: “Would a staff engineer approve this?”
- Run tests, check logs, demonstrate correctness.

## 5. Demand elegance (balanced)

- For non-trivial changes: pause and ask whether there is a more elegant way.
- If a fix feels hacky: with full context, implement the elegant solution instead.
- Skip this for simple, obvious fixes; do not over-engineer.
- Challenge your own work before presenting it.

## 6. Autonomous bug fixing

- When given a bug report: fix it; avoid unnecessary hand-holding questions.
- Use logs, errors, and failing tests as ground truth; resolve them.
- Minimize context switching required from the user.
