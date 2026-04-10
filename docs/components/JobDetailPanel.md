# JobDetailPanel

## Purpose

Right-hand panel showing the selected job: timeline, plan, conversation actions, diff, and logs.

## Usage

Rendered when a job is selected on the board (`selectedJobId`). Closing clears the selection via `selectJob(null)`.

## Keyboard

- **Close Job Panel** (`closeJobDetail`, default `Escape`): closes the panel. Disabled while global overlays are open (new job, settings, conversation view, etc.). With the delete confirmation open, the first press dismisses the confirmation.

Configurable under **Settings → Shortcuts**.

## Dependencies

Kanban store (`selectedJobId`, job data), Electron IPC for job actions, shared shortcut system (`useShortcut` / `DEFAULT_SHORTCUTS`).
