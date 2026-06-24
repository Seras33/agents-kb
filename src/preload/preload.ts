import { contextBridge, ipcRenderer } from 'electron';
import type { ElectronAPI } from '../renderer/types/index';

const api: ElectronAPI = {
  // Projects
  projectsList: () => ipcRenderer.invoke('projects:list'),
  projectsRefreshGitStatus: (id) => ipcRenderer.invoke('projects:refresh-git-status', id),
  projectsAdd: () => ipcRenderer.invoke('projects:add'),
  projectsRename: (id, name) => ipcRenderer.invoke('projects:rename', id, name),
  projectsRemove: (id) => ipcRenderer.invoke('projects:remove', id),
  projectsReorder: (orderedIds) => ipcRenderer.invoke('projects:reorder', orderedIds),
  projectsSetDefaultBranch: (id, branch) => ipcRenderer.invoke('projects:set-default-branch', id, branch),
  projectsSetColor: (id, color) => ipcRenderer.invoke('projects:set-color', id, color),
  projectsSetPromptConfig: (id, promptId, config) => ipcRenderer.invoke('projects:set-prompt-config', id, promptId, config),
  projectsSetPermissionMode: (id, mode) => ipcRenderer.invoke('projects:set-permission-mode', id, mode),
  promptImportFile: () => ipcRenderer.invoke('prompt:import-file'),
  projectsOpenInEditor: (id, branch, worktreeId) => ipcRenderer.invoke('projects:open-in-editor', id, branch, worktreeId),
  projectsOpenFolder: (id, worktreeId) => ipcRenderer.invoke('projects:open-folder', id, worktreeId),

  // Git
  gitListBranches: (projectId, options) => ipcRenderer.invoke('git:list-branches', projectId, options),
  gitBranchesStatus: (projectId) => ipcRenderer.invoke('git:branches-status', projectId),
  gitCheckout: (projectId, branch) => ipcRenderer.invoke('git:checkout', projectId, branch),
  gitPush: (projectId, branch) => ipcRenderer.invoke('git:push', projectId, branch),
  gitDeleteBranch: (projectId, branch) => ipcRenderer.invoke('git:delete-branch', projectId, branch),
  gitCreateBranch: (projectId, newBranch, baseBranch) => ipcRenderer.invoke('git:create-branch', projectId, newBranch, baseBranch),
  gitCommit: (projectId, message, branch, files, worktreeId) => ipcRenderer.invoke('git:commit', projectId, message, branch, files, worktreeId),
  gitGenerateCommitMessage: (projectId, branch, worktreeId) => ipcRenderer.invoke('git:generate-commit-message', projectId, branch, worktreeId),
  gitLog: (projectId: string, page?: number, branch?: string) => ipcRenderer.invoke('git:log', projectId, page, branch),
  gitListChangedFiles: (projectId, worktreeId) => ipcRenderer.invoke('git:list-changed-files', projectId, worktreeId),
  gitDiffFile: (projectId, filePath, isUntracked, worktreeId) => ipcRenderer.invoke('git:diff-file', projectId, filePath, isUntracked, worktreeId),
  gitDiscardFile: (projectId, filePath, isUntracked, worktreeId) => ipcRenderer.invoke('git:discard-file', projectId, filePath, isUntracked, worktreeId),
  gitDiscardAll: (projectId, worktreeId) => ipcRenderer.invoke('git:discard-all', projectId, worktreeId),
  gitUnpushedCommits: (projectId, branch, worktreeId) => ipcRenderer.invoke('git:unpushed-commits', projectId, branch, worktreeId),

  // GitHub
  githubGetUsername: () => ipcRenderer.invoke('github:get-username'),
  githubGetRepoInfo: (projectId) => ipcRenderer.invoke('github:get-repo-info', projectId),
  githubListIssues: (owner, repo, options) => ipcRenderer.invoke('github:list-issues', owner, repo, options),
  githubGetIssue: (owner, repo, issueNumber) => ipcRenderer.invoke('github:get-issue', owner, repo, issueNumber),

  // Worktrees
  worktreeList: (projectId) => ipcRenderer.invoke('worktree:list', projectId),
  worktreeCreate: (projectId, branch, createNewBranch, baseBranch, reuseWorktreePath) => ipcRenderer.invoke('worktree:create', projectId, branch, createNewBranch, baseBranch, reuseWorktreePath),
  worktreeRemove: (projectId, worktreeId, deleteBranch, deleteFolder) => ipcRenderer.invoke('worktree:remove', projectId, worktreeId, deleteBranch, deleteFolder),
  worktreeMerge: (projectId, worktreeId, targetBranch, deleteAfterMerge) => ipcRenderer.invoke('worktree:merge', projectId, worktreeId, targetBranch, deleteAfterMerge),
  worktreeMergeAbort: (projectId) => ipcRenderer.invoke('worktree:merge-abort', projectId),
  worktreeSync: (projectId) => ipcRenderer.invoke('worktree:sync', projectId),
  worktreeListOrphans: (projectId) => ipcRenderer.invoke('worktree:list-orphans', projectId),

  // Jobs
  jobsList: () => ipcRenderer.invoke('jobs:list'),
  jobsCreate: (projectId, prompt, skipPlanning, images, branch, model, thinkingMode, effort, worktreeId, provider, cursorModel, codexModel, antigravityModel, dependsOnJobId, dependencyGate, sourceIssue) =>
    ipcRenderer.invoke('jobs:create', projectId, prompt, skipPlanning, images, branch, model, thinkingMode, effort, worktreeId, provider, cursorModel, codexModel, antigravityModel, dependsOnJobId, dependencyGate, sourceIssue),
  jobsClearDependency: (jobId) => ipcRenderer.invoke('jobs:clear-dependency', jobId),
  jobsCancel: (jobId) => ipcRenderer.invoke('jobs:cancel', jobId),
  jobsPause: (jobId) => ipcRenderer.invoke('jobs:pause', jobId),
  jobsResume: (jobId) => ipcRenderer.invoke('jobs:resume', jobId),
  jobsDelete: (jobId, options) => ipcRenderer.invoke('jobs:delete', jobId, options),
  jobsArchive: (jobId) => ipcRenderer.invoke('jobs:archive', jobId),
  jobsUnarchive: (jobId) => ipcRenderer.invoke('jobs:unarchive', jobId),
  jobsRetry: (jobId, message, images) => ipcRenderer.invoke('jobs:retry', jobId, message, images),
  jobsRespond: (jobId, response) => ipcRenderer.invoke('jobs:respond', jobId, response),
  jobsSteer: (jobId, message, images) => ipcRenderer.invoke('jobs:steer', jobId, message, images),
  jobsUpdateDrafts: (jobId, patch, version) => ipcRenderer.invoke('jobs:update-drafts', jobId, patch, version),
  jobsAcceptPlan: (jobId, overrides) => ipcRenderer.invoke('jobs:accept-plan', jobId, overrides),
  jobsEditPlan: (jobId, feedback, images) => ipcRenderer.invoke('jobs:edit-plan', jobId, feedback, images),
  jobsGetDiff: (jobId) => ipcRenderer.invoke('jobs:get-diff', jobId),
  jobsRejectJob: (jobId, snapshotIndex) => ipcRenderer.invoke('jobs:reject-job', jobId, snapshotIndex),
  jobsRestoreCheckpoint: (jobId, targetStepOrder) => ipcRenderer.invoke('jobs:restore-checkpoint', jobId, targetStepOrder),
  jobsRedoCheckpoint: (jobId, targetStepOrder) => ipcRenderer.invoke('jobs:redo-checkpoint', jobId, targetStepOrder),
  jobsFollowUp: (jobId, prompt, images) => ipcRenderer.invoke('jobs:follow-up', jobId, prompt, images),

  // File Rewind
  jobsRewindPreview: (jobId, userMessageId) => ipcRenderer.invoke('jobs:rewind-preview', jobId, userMessageId),
  jobsRewindFiles: (jobId, userMessageId) => ipcRenderer.invoke('jobs:rewind-files', jobId, userMessageId),
  jobsRewindMessages: (jobId) => ipcRenderer.invoke('jobs:rewind-messages', jobId),

  // Files
  filesList: (projectId, worktreeId) => ipcRenderer.invoke('files:list', projectId, worktreeId),
  filesOpenInEditor: (projectId, filePath) => ipcRenderer.invoke('files:open-in-editor', projectId, filePath),

  // CLI Health
  cliCheckHealth: () => ipcRenderer.invoke('cli:check-health'),
  cliStartLogin: () => ipcRenderer.invoke('cli:start-login'),
  cliLoginWrite: (data) => ipcRenderer.invoke('cli:login-write', data),
  cliLoginKill: () => ipcRenderer.invoke('cli:login-kill'),
  onCliLoginData: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: string) => callback(data);
    ipcRenderer.on('cli:login-data', handler);
    return () => ipcRenderer.removeListener('cli:login-data', handler);
  },
  onCliLoginExit: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, exitCode: number) => callback(exitCode);
    ipcRenderer.on('cli:login-exit', handler);
    return () => ipcRenderer.removeListener('cli:login-exit', handler);
  },
  antigravityStartLogin: () => ipcRenderer.invoke('antigravity:start-login'),
  antigravityLoginWrite: (data) => ipcRenderer.invoke('antigravity:login-write', data),
  antigravityLoginKill: () => ipcRenderer.invoke('antigravity:login-kill'),
  onAntigravityLoginData: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: string) => callback(data);
    ipcRenderer.on('antigravity:login-data', handler);
    return () => ipcRenderer.removeListener('antigravity:login-data', handler);
  },
  onAntigravityLoginExit: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, exitCode: number) => callback(exitCode);
    ipcRenderer.on('antigravity:login-exit', handler);
    return () => ipcRenderer.removeListener('antigravity:login-exit', handler);
  },

  // Shell
  shellOpenExternal: (url) => ipcRenderer.invoke('shell:open-external', url),

  // Editors
  editorsDetectInstalled: () => ipcRenderer.invoke('editors:detect-installed'),

  // Providers
  providersCheckHealth: () => ipcRenderer.invoke('providers:check-health'),
  cursorListModels: (opts) => ipcRenderer.invoke('cursor:list-models', opts),

  // Settings
  settingsGet: () => ipcRenderer.invoke('settings:get'),
  settingsUpdate: (partial) => ipcRenderer.invoke('settings:update', partial),

  // Settings Export/Import
  settingsExport: () => ipcRenderer.invoke('settings:export'),
  settingsImport: () => ipcRenderer.invoke('settings:import'),

  // Shortcuts Export/Import
  shortcutsExport: (shortcuts) => ipcRenderer.invoke('shortcuts:export', shortcuts),
  shortcutsImport: () => ipcRenderer.invoke('shortcuts:import'),
  shortcutRecordingSet: (active) => ipcRenderer.send('shortcut-recording:set', active),

  // Theme
  themeGetActual: () => ipcRenderer.invoke('theme:get-actual'),
  onThemeChanged: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, actual: 'light' | 'dark') => callback(actual);
    ipcRenderer.on('theme:changed', handler);
    return () => ipcRenderer.removeListener('theme:changed', handler);
  },

  // CLAUDE.md
  claudeMdRead: (projectId, worktreeId) => ipcRenderer.invoke('claudemd:read', projectId, worktreeId),
  claudeMdInit: (projectId, worktreeId) => ipcRenderer.invoke('claudemd:init', projectId, worktreeId),
  claudeMdWrite: (projectId, content, worktreeId) => ipcRenderer.invoke('claudemd:write', projectId, content, worktreeId),

  // Skills
  skillsList: (projectId?) => ipcRenderer.invoke('skills:list', projectId),

  // Models
  modelsList: () => ipcRenderer.invoke('models:list'),

  // Account
  accountInfo: () => ipcRenderer.invoke('account:info'),
  onAccountUpdated: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: Parameters<typeof callback>[0]) => callback(data);
    ipcRenderer.on('account:updated', handler);
    return () => ipcRenderer.removeListener('account:updated', handler);
  },
  onModelsUpdated: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: Parameters<typeof callback>[0]) => callback(data);
    ipcRenderer.on('models:updated', handler);
    return () => ipcRenderer.removeListener('models:updated', handler);
  },

  // Terminal
  terminalCreate: (projectId, terminalId, worktreeId) => ipcRenderer.invoke('terminal:create', { projectId, terminalId, worktreeId }),
  terminalWrite: (terminalId, data) => ipcRenderer.invoke('terminal:write', { terminalId, data }),
  terminalResize: (terminalId, cols, rows) => ipcRenderer.invoke('terminal:resize', { terminalId, cols, rows }),
  terminalKill: (terminalId) => ipcRenderer.invoke('terminal:kill', { terminalId }),
  terminalKillProject: (projectId) => ipcRenderer.invoke('terminal:kill-project', { projectId }),
  onTerminalData: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: { terminalId: string; data: string }) => callback(data);
    ipcRenderer.on('terminal:data', handler);
    return () => ipcRenderer.removeListener('terminal:data', handler);
  },
  onTerminalExit: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: { terminalId: string; exitCode: number }) => callback(data);
    ipcRenderer.on('terminal:exit', handler);
    return () => ipcRenderer.removeListener('terminal:exit', handler);
  },
  onSwitchTerminalTab: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, index: number) => callback(index);
    ipcRenderer.on('shortcut:switch-terminal-tab', handler);
    return () => ipcRenderer.removeListener('shortcut:switch-terminal-tab', handler);
  },

  // App
  appGetPlatform: () => process.platform,
  appGetVersion: () => ipcRenderer.invoke('app:get-version'),
  appIsDemoMode: () => ipcRenderer.invoke('app:is-demo-mode'),
  appGetLocale: () => ipcRenderer.invoke('app:get-locale'),

  // Release Notes
  releaseNotesCheck: () => ipcRenderer.invoke('release-notes:check'),

  // Updater
  updaterCheck: () => ipcRenderer.invoke('updater:check'),
  updaterDownload: () => ipcRenderer.invoke('updater:download'),
  updaterInstall: () => ipcRenderer.invoke('updater:install'),
  onUpdaterUpdateAvailable: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: { version: string; releaseNotes?: string }) => callback(data);
    ipcRenderer.on('updater:update-available', handler);
    return () => ipcRenderer.removeListener('updater:update-available', handler);
  },
  onUpdaterDownloadProgress: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: { percent: number }) => callback(data);
    ipcRenderer.on('updater:download-progress', handler);
    return () => ipcRenderer.removeListener('updater:download-progress', handler);
  },
  onUpdaterUpdateDownloaded: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('updater:update-downloaded', handler);
    return () => ipcRenderer.removeListener('updater:update-downloaded', handler);
  },
  onUpdaterUpToDate: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('updater:up-to-date', handler);
    return () => ipcRenderer.removeListener('updater:up-to-date', handler);
  },
  onUpdaterError: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, message: string) => callback(message);
    ipcRenderer.on('updater:error', handler);
    return () => ipcRenderer.removeListener('updater:error', handler);
  },

  // Events
  onJobStatusChanged: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: Parameters<typeof callback>[0]) => callback(data);
    ipcRenderer.on('job:status-changed', handler);
    return () => ipcRenderer.removeListener('job:status-changed', handler);
  },
  onJobOutputBatch: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: Parameters<typeof callback>[0]) => callback(data);
    ipcRenderer.on('job:output-batch', handler);
    return () => ipcRenderer.removeListener('job:output-batch', handler);
  },
  onJobRawMessageBatch: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: Parameters<typeof callback>[0]) => callback(data);
    ipcRenderer.on('job:raw-message-batch', handler);
    return () => ipcRenderer.removeListener('job:raw-message-batch', handler);
  },
  onJobStreamingBatch: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: Parameters<typeof callback>[0]) => callback(data);
    ipcRenderer.on('job:streaming-batch', handler);
    return () => ipcRenderer.removeListener('job:streaming-batch', handler);
  },
  onJobNeedsInput: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: Parameters<typeof callback>[0]) => callback(data);
    ipcRenderer.on('job:needs-input', handler);
    return () => ipcRenderer.removeListener('job:needs-input', handler);
  },
  onJobError: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: Parameters<typeof callback>[0]) => callback(data);
    ipcRenderer.on('job:error', handler);
    return () => ipcRenderer.removeListener('job:error', handler);
  },
  onJobComplete: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: Parameters<typeof callback>[0]) => callback(data);
    ipcRenderer.on('job:complete', handler);
    return () => ipcRenderer.removeListener('job:complete', handler);
  },
  onJobFocus: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: Parameters<typeof callback>[0]) => callback(data);
    ipcRenderer.on('job:focus', handler);
    return () => ipcRenderer.removeListener('job:focus', handler);
  },
  onJobsAutoArchived: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: Parameters<typeof callback>[0]) => callback(data);
    ipcRenderer.on('jobs:auto-archived', handler);
    return () => ipcRenderer.removeListener('jobs:auto-archived', handler);
  },
  onJobsAutoDeleted: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: Parameters<typeof callback>[0]) => callback(data);
    ipcRenderer.on('jobs:auto-deleted', handler);
    return () => ipcRenderer.removeListener('jobs:auto-deleted', handler);
  },
  runAutoCleanup: () => ipcRenderer.invoke('jobs:run-auto-cleanup'),

  // Menu actions (main → renderer)
  onMenuNewJob: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('menu:new-job', handler);
    return () => ipcRenderer.removeListener('menu:new-job', handler);
  },
  onMenuOpenSettings: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('menu:open-settings', handler);
    return () => ipcRenderer.removeListener('menu:open-settings', handler);
  },
  onMenuOpenAdvancedSettings: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('menu:open-advanced-settings', handler);
    return () => ipcRenderer.removeListener('menu:open-advanced-settings', handler);
  },
  onMenuToggleSidebar: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('menu:toggle-sidebar', handler);
    return () => ipcRenderer.removeListener('menu:toggle-sidebar', handler);
  },
  onMenuToggleTerminal: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('menu:toggle-terminal', handler);
    return () => ipcRenderer.removeListener('menu:toggle-terminal', handler);
  },
  onMenuOpenGitPanel: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('menu:open-git-panel', handler);
    return () => ipcRenderer.removeListener('menu:open-git-panel', handler);
  },
  onMenuSearch: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('menu:search', handler);
    return () => ipcRenderer.removeListener('menu:search', handler);
  },
  onMenuCheckForUpdates: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('menu:check-for-updates', handler);
    return () => ipcRenderer.removeListener('menu:check-for-updates', handler);
  },

  onProjectUpdated: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: Parameters<typeof callback>[0]) => callback(data);
    ipcRenderer.on('project:updated', handler);
    return () => ipcRenderer.removeListener('project:updated', handler);
  },
};

contextBridge.exposeInMainWorld('electronAPI', api);
