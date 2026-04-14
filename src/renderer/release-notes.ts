/**
 * Hardcoded release notes for the current version.
 * Used as fallback when GitHub release notes are unavailable.
 */
export const RELEASE_NOTES_VERSION = '0.20';

export const RELEASE_NOTES = `## Linux support

**Agents-KB** is available on **Linux** alongside macOS and Windows. Packaged builds use a safer PATH setup so CLIs like \`claude\`, \`agent\`, and \`codex\` are easier to find when you launch the app from your desktop environment.

## Multi-provider support

Run jobs with **Claude Code**, **Cursor AI**, or **OpenAI Codex** (Codex is still maturing). Configure providers, API keys, and models from **Settings > Providers**.

Each provider shows **install and sign-in status** at a glance, so you know what is ready before you start a job.

For **Cursor** runs, **tool names** in the streamed conversation are easier to read.

## Resizable layout

Drag the **splitters** to resize the **project sidebar** and **job detail panel**. Your preferred widths are **remembered** across sessions.

## Board header: context, branch, and sorting

Switch **projects** and **worktrees** from the **toolbar** under the title bar without hunting in the sidebar. A **branch chip** shows the current branch, **uncommitted changes**, and how many commits you are **ahead** of the default branch—**click** it to open the **Git** panel. Sort jobs by **completion time**, **created time**, or **title**, and toggle **ascending / descending** from the bar.

## Claude permission mode (global + per project)

Configure how Claude handles **permissions** in **Settings > Claude**, and optionally **override** that behavior **per project** from project details when one repository needs a different default.

## GitHub Issues

Browse, filter, and search your repository's issues directly in the app. When you are signed in to GitHub, the list can **pre-focus on issues assigned to you** when that filter makes sense.

Use **Create Job** from an issue to open a **streamlined** new-job flow: issue number and title in the header, **prompt** and **advanced** Git/worktree options in expandable sections, and **source issue** metadata stored on the job for traceability.

## Git Worktrees

Create and manage git worktrees per project. Each worktree gets its own terminal context, branch, and job filtering. Orphan worktree folders (present on disk but untracked) are now detected and can be reused when creating a new worktree. Removal offers soft mode (untrack only) or hard mode (delete folder and optionally the branch).

When you switch projects, the app **remembers the last worktree** you used for that project and restores it when possible.

## Checkpoint, Restore & Redo

Every job step creates a file checkpoint. Revert any step to undo file changes, or redo a previously reverted step from the conversation history.

## Branch Management & Auto-Merge

Enhanced branch status with remote tracking and unpublished branch detection. Merge worktree branches with automatic conflict detection.

**Auto-merge is in BETA** and may produce unexpected results in complex conflict scenarios. Manual resolution may be required.

## Internationalization

Full localization: English, Italian, and Spanish. Set your language in Settings > Appearance, or let the app match your system locale. Choose **Compact** UI density there if you want a tighter layout on smaller displays.

## Archive All

Bulk-archive completed jobs from the Done column. Configure auto-archive behavior in settings.

## Redesigned Settings

Modular settings with global search, organized into dedicated sections: Providers, Appearance, Git, Claude, Cursor, Shortcuts, and more.

## Expanded Job Panel

Toggle between compact and full-width detail view. New conversation history with iteration tracking, tool call counts, and inline streaming logs.
`;
