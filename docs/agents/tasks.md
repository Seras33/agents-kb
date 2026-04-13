# Task management

1. **Plan first**: Write the plan to `.analysis/tasks/todo.md` with checkable items.
2. **Verify plan**: Check in with the user before starting implementation when scope or trade-offs are unclear.
3. **Track progress**: Mark items complete as you go; keep the file the single source of truth for status.
4. **Explain changes**: Give a high-level summary at each meaningful step (what changed, why).
5. **Document results**: Add a short review section at the end of `.analysis/tasks/todo.md` (outcome, verification, follow-ups).
6. **Capture lessons**: After user corrections, update `.analysis/tasks/lessons.md` with the pattern and prevention rule.

---

## Template: `.analysis/tasks/todo.md`

```markdown
# Task: <short title>

## Goal
<one paragraph>

## Plan
- [ ] Step 1
- [ ] Step 2

## Review
<!-- Fill when done: verified how, links to PR/commit if any, open issues -->
```

## Template: `.analysis/tasks/lessons.md` (one entry)

```markdown
## YYYY-MM-DD — <topic>
- **What went wrong:** …
- **Fix:** …
- **Rule for next time:** …
```
