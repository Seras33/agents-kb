# Job dependencies (sequential chains)

## Purpose

Create a job that **does not start** its agent session until another job in the same project reaches a configurable milestone. Dependencies form a **DAG** (one predecessor per job via `dependsOnJobId`), so you can chain **A → B → C** by setting B after A and C after B.

## Data model

| Field | Meaning |
|--------|---------|
| `dependsOnJobId` | Predecessor job id (same `projectId`). |
| `dependencyGate` | When to unblock: `completed` (default) or `plan-ready`. |
| `status: 'blocked'` | Job is saved but no CLI session has started yet. |
| `dependencySatisfiedAt` | Set when the job is released (predecessor satisfied or user cleared dependency). |

After unblock, `dependsOnJobId` and `dependencyGate` are cleared on the job record.

## Gates

- **`completed`**: Unblock when the predecessor has `status === 'completed'` (full flow finished, including development).
- **`plan-ready`**: Unblock when the predecessor is `plan-ready` or already `completed` (so follow-on work is not stuck if the predecessor was finished earlier).

## UI

- **New job**: Optional “Run after job” selector lists non-archived jobs in the selected project; radio buttons choose the gate.
- **Blocked job**: Detail panel explains the wait, links to the predecessor, and offers **Remove dependency and start** if the predecessor failed or you want to override.

## Edge cases

- **Predecessor error / rejected / cancelled**: Dependents stay `blocked` until you clear the dependency or delete the job.
- **Predecessor deleted**: Validation blocks new dependencies on missing jobs; existing blocked jobs show a warning and manual start.
- **Fan-out**: Multiple jobs may depend on the same predecessor; all unblock when the gate is satisfied (parallel starts). For strict serialization, chain dependencies only.
- **Same project only**: Cross-project dependencies are rejected.

## IPC

- `jobs:create` — trailing optional args: `dependsOnJobId`, `dependencyGate`.
- `jobs:clear-dependency` — `blocked` job only: drops dependency and starts the session immediately.
