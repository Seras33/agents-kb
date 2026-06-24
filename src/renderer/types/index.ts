export type { KanbanColumn, JobStatus, JobDependencyGate, CompletedJobAction, Project, Worktree, OutputEntry, RawMessage, PendingQuestion, SubQuestion, FollowUp, Job, JobImage, DraftImage, JobComposerDraft, PendingQuestionDraft, JobDetailDrafts, JobStepSnapshot, JobFileSnapshot, ShortcutBinding, AppSettings, ThemeMode, Language, UIDensity, ModelChoice, EffortLevel, ThinkingMode, ModelOption, EffortOption, ThinkingModeOption, PromptConfig, PromptId, PreferredEditor, PermissionMode, PermissionModeOption, ProjectColorId, CliHealthStatus, PhaseTokenUsage, Skill, DynamicModelInfo, RewindFilesResult, AccountInfo, GitCommit, GitRef, GitLogResult, ChangedFile, TerminalTab, TerminalSplit, CheckpointRestoreResult, GitHubIssue, GitHubLabel, GitHubRepoInfo, GitHubComment, GitHubIssueDetail, JobSortField, IssueSortField } from '../../shared/types';
export { DEFAULT_SETTINGS, DEFAULT_SHORTCUTS, DEFAULT_COMMIT_PROMPT, DEFAULT_PROMPT_CONFIGS, PROMPT_IDS, EFFORT_LABELS, CLAUDE_MODELS_FALLBACK, getEffortOptionsForModel, getEffortOptionsForThinking, getPreferredDefaultModel, getThinkingDisplay, getThinkingModeOptionsForModel, normalizeEffortForThinking, normalizeModelChoice, PROJECT_COLORS, getProjectColor, WORKTREE_COLORS, getWorktreeColor, getInitials, PERMISSION_MODE_CATALOG } from '../../shared/types';

export type { ProviderId, ProviderHealthStatus, ProviderDefinition, ProviderSettings } from '../../shared/providers';
export { PROVIDER_CATALOG } from '../../shared/providers';
export type { CursorModelInfo, CursorModelSelectOption, CursorModelListResult } from '../../shared/cursor-models';
export {
  CURSOR_MODELS_FALLBACK,
  CURSOR_MODELS_REFRESH_DEFAULT_MINUTES,
  CURSOR_MODELS_REFRESH_MIN_MINUTES,
  CURSOR_MODELS_REFRESH_MAX_MINUTES,
  toCursorModelOptions,
} from '../../shared/cursor-models';
export { CODEX_MODELS, toCodexModelOptions, resolveCodexCliModel } from '../../shared/codex-models';
export { ANTIGRAVITY_MODELS, toAntigravityModelOptions, resolveAntigravityCliModel } from '../../shared/antigravity-models';

import type { Project, Worktree, Job, JobImage, JobDetailDrafts, OutputEntry, RawMessage, PendingQuestion, AppSettings, ShortcutBinding, ModelChoice, EffortLevel, ThinkingMode, CliHealthStatus, Skill, AccountInfo, RewindFilesResult, CheckpointRestoreResult, ModelOption, GitCommit, GitLogResult, ChangedFile, GitHubIssue, GitHubRepoInfo, GitHubIssueDetail, JobDependencyGate } from '../../shared/types';
import type { ProviderId, ProviderHealthStatus } from '../../shared/providers';

// IPC API exposed via preload
export interface ElectronAPI {
  // CLI Health
  cliCheckHealth: () => Promise<CliHealthStatus>;
  cliStartLogin: () => Promise<void>;
  cliLoginWrite: (data: string) => Promise<void>;
  cliLoginKill: () => Promise<void>;
  onCliLoginData: (callback: (data: string) => void) => () => void;
  onCliLoginExit: (callback: (exitCode: number) => void) => () => void;
  antigravityStartLogin: () => Promise<void>;
  antigravityLoginWrite: (data: string) => Promise<void>;
  antigravityLoginKill: () => Promise<void>;
  onAntigravityLoginData: (callback: (data: string) => void) => () => void;
  onAntigravityLoginExit: (callback: (exitCode: number) => void) => () => void;

  // Shell
  shellOpenExternal: (url: string) => Promise<void>;

  // Projects
  projectsList: () => Promise<Project[]>;
  projectsRefreshGitStatus: (id: string) => Promise<Project | null>;
  projectsAdd: () => Promise<Project | null>;
  projectsRename: (id: string, name: string) => Promise<Project | undefined>;
  projectsRemove: (id: string) => Promise<void>;
  projectsReorder: (orderedIds: string[]) => Promise<Project[]>;
  projectsSetDefaultBranch: (id: string, branch: string | null) => Promise<Project | undefined>;
  projectsSetColor: (id: string, color: string | null) => Promise<Project | undefined>;
  projectsSetPromptConfig: (id: string, promptId: string, config: import('../../shared/types').PromptConfig | null) => Promise<Project | undefined>;
  projectsSetPermissionMode: (id: string, mode: import('../../shared/types').PermissionMode | null) => Promise<Project | undefined>;
  promptImportFile: () => Promise<string | null>;
  projectsOpenInEditor: (id: string, branch?: string, worktreeId?: string) => Promise<{ success: boolean; editor?: string; error?: string }>;
  projectsOpenFolder: (id: string, worktreeId?: string) => Promise<{ success: boolean; error?: string }>;

  // Git
  gitListBranches: (projectId: string, options?: { includeRemote?: boolean }) => Promise<{ branches: string[]; current: string; worktreeBranches: Record<string, string>; remoteBranches?: string[] } | null>;
  gitBranchesStatus: (projectId: string) => Promise<{ name: string; isCurrent: boolean; ahead: number; dirtyFiles: number; hasUpstream: boolean; worktreeId?: string }[] | null>;
  gitPush: (projectId: string, branch: string) => Promise<{ success: boolean; error?: string }>;
  gitDeleteBranch: (projectId: string, branch: string) => Promise<{ success: boolean; error?: string }>;
  gitCreateBranch: (projectId: string, newBranch: string, baseBranch: string) => Promise<{ success: boolean; error?: string }>;
  gitCommit: (
    projectId: string,
    message: string,
    branch?: string,
    files?: string[],
    worktreeId?: string,
  ) => Promise<{ success: boolean; sha?: string; error?: string; deletedJobIds?: string[]; archivedJobIds?: string[]; warning?: string }>;
  gitGenerateCommitMessage: (projectId: string, branch?: string, worktreeId?: string) => Promise<string>;
  gitLog: (projectId: string, page?: number, branch?: string) => Promise<GitLogResult | null>;
  gitListChangedFiles: (projectId: string, worktreeId?: string) => Promise<ChangedFile[]>;
  gitDiffFile: (projectId: string, filePath: string, isUntracked: boolean, worktreeId?: string) => Promise<string>;
  gitDiscardFile: (projectId: string, filePath: string, isUntracked: boolean, worktreeId?: string) => Promise<{ success: boolean; error?: string }>;
  gitDiscardAll: (projectId: string, worktreeId?: string) => Promise<{ success: boolean; error?: string }>;
  gitCheckout: (projectId: string, branch: string) => Promise<{ success: boolean; error?: string }>;
  gitUnpushedCommits: (projectId: string, branch: string, worktreeId?: string) => Promise<GitCommit[]>;

  // GitHub
  githubGetUsername: () => Promise<string | null>;
  githubGetRepoInfo: (projectId: string) => Promise<GitHubRepoInfo | null>;
  githubListIssues: (owner: string, repo: string, options?: { state?: string; page?: number; perPage?: number }) => Promise<GitHubIssue[]>;
  githubGetIssue: (owner: string, repo: string, issueNumber: number) => Promise<GitHubIssueDetail>;

  // Worktrees
  worktreeList: (projectId: string) => Promise<{ path: string; branch: string; head: string }[]>;
  worktreeCreate: (projectId: string, branch: string, createNewBranch?: boolean, baseBranch?: string, reuseWorktreePath?: string) => Promise<{ success: boolean; worktree?: Worktree; error?: string }>;
  worktreeRemove: (projectId: string, worktreeId: string, deleteBranch?: boolean, deleteFolder?: boolean) => Promise<{ success: boolean; error?: string }>;
  worktreeMerge: (projectId: string, worktreeId: string, targetBranch: string, deleteAfterMerge: boolean) => Promise<{ success: boolean; error?: string; hasConflicts?: boolean; conflictFiles?: string[] }>;
  worktreeMergeAbort: (projectId: string) => Promise<{ success: boolean; error?: string }>;
  worktreeSync: (projectId: string) => Promise<Worktree[]>;
  worktreeListOrphans: (projectId: string) => Promise<{ path: string; branch: string }[]>;

  // Jobs
  jobsList: () => Promise<Job[]>;
  jobsCreate: (
    projectId: string,
    prompt: string,
    skipPlanning?: boolean,
    images?: JobImage[],
    branch?: string,
    model?: ModelChoice,
    thinkingMode?: ThinkingMode,
    effort?: EffortLevel,
    worktreeId?: string,
    provider?: ProviderId,
    cursorModel?: string,
    codexModel?: string,
    antigravityModel?: string,
    dependsOnJobId?: string,
    dependencyGate?: JobDependencyGate,
    sourceIssue?: { owner: string; repo: string; number: number },
  ) => Promise<Job>;
  jobsClearDependency: (jobId: string) => Promise<Job>;
  jobsCancel: (jobId: string) => Promise<void>;
  jobsPause: (jobId: string) => Promise<Job>;
  jobsResume: (jobId: string) => Promise<Job>;
  jobsDelete: (jobId: string, options?: { rollback?: boolean }) => Promise<void>;
  jobsArchive: (jobId: string) => Promise<Job>;
  jobsUnarchive: (jobId: string) => Promise<Job>;
  jobsRetry: (jobId: string, message?: string, images?: JobImage[]) => Promise<Job>;
  jobsRespond: (jobId: string, answers: Record<string, string>) => Promise<void>;
  jobsSteer: (jobId: string, message: string, images?: JobImage[]) => Promise<void>;
  jobsUpdateDrafts: (jobId: string, patch: Partial<JobDetailDrafts>, version: number) => Promise<Job | undefined>;
  jobsAcceptPlan: (jobId: string, overrides?: { model?: ModelChoice; thinkingMode?: ThinkingMode; effort?: EffortLevel; provider?: ProviderId; cursorModel?: string; codexModel?: string; antigravityModel?: string }) => Promise<Job>;
  jobsEditPlan: (jobId: string, feedback: string, images?: JobImage[]) => Promise<Job>;
  jobsGetDiff: (jobId: string) => Promise<string | null>;
  jobsRejectJob: (jobId: string, snapshotIndex?: number) => Promise<void>;
  jobsRestoreCheckpoint: (jobId: string, targetStepOrder: number) => Promise<CheckpointRestoreResult>;
  jobsRedoCheckpoint: (jobId: string, targetStepOrder: number) => Promise<CheckpointRestoreResult>;
  jobsFollowUp: (jobId: string, prompt: string, images?: JobImage[]) => Promise<Job>;

  // File Rewind
  jobsRewindPreview: (jobId: string, userMessageId?: string) => Promise<RewindFilesResult>;
  jobsRewindFiles: (jobId: string, userMessageId?: string) => Promise<RewindFilesResult>;
  jobsRewindMessages: (jobId: string) => Promise<string[]>;

  // Files
  filesList: (projectId: string, worktreeId?: string) => Promise<string[]>;
  filesOpenInEditor: (projectId: string, filePath: string) => Promise<{ success: boolean; editor?: string; error?: string }>;

  // Editors
  editorsDetectInstalled: () => Promise<Record<string, boolean>>;

  // Providers
  providersCheckHealth: () => Promise<Record<ProviderId, ProviderHealthStatus>>;
  cursorListModels: (opts?: { force?: boolean }) => Promise<import('../../shared/cursor-models').CursorModelListResult>;

  // Settings
  settingsGet: () => Promise<AppSettings>;
  settingsUpdate: (partial: Partial<AppSettings>) => Promise<AppSettings>;

  // Settings Export/Import
  settingsExport: () => Promise<boolean>;
  settingsImport: () => Promise<AppSettings | null>;

  // Shortcuts Export/Import
  shortcutsExport: (shortcuts: ShortcutBinding[]) => Promise<boolean>;
  shortcutsImport: () => Promise<ShortcutBinding[] | null>;
  shortcutRecordingSet: (active: boolean) => void;

  // Theme
  themeGetActual: () => Promise<'light' | 'dark'>;
  onThemeChanged: (callback: (actual: 'light' | 'dark') => void) => () => void;

  // CLAUDE.md
  claudeMdRead: (projectId: string, worktreeId?: string) => Promise<{ exists: boolean; content: string }>;
  claudeMdInit: (projectId: string, worktreeId?: string) => Promise<{ exists: boolean; content: string }>;
  claudeMdWrite: (projectId: string, content: string, worktreeId?: string) => Promise<{ success: boolean }>;

  // Skills
  skillsList: (projectId?: string) => Promise<Skill[]>;

  // Models
  modelsList: () => Promise<ModelOption[]>;
  onModelsUpdated: (callback: (models: ModelOption[]) => void) => () => void;

  // Account
  accountInfo: () => Promise<AccountInfo | null>;
  onAccountUpdated: (callback: (info: AccountInfo) => void) => () => void;

  // Terminal
  terminalCreate: (projectId: string | null, terminalId: string, worktreeId?: string) => Promise<void>;
  terminalWrite: (terminalId: string, data: string) => Promise<void>;
  terminalResize: (terminalId: string, cols: number, rows: number) => Promise<void>;
  terminalKill: (terminalId: string) => Promise<void>;
  terminalKillProject: (projectId: string) => Promise<void>;
  onTerminalData: (callback: (data: { terminalId: string; data: string }) => void) => () => void;
  onTerminalExit: (callback: (data: { terminalId: string; exitCode: number }) => void) => () => void;
  onSwitchTerminalTab: (callback: (index: number) => void) => () => void;

  // App
  appGetPlatform: () => NodeJS.Platform;
  appGetVersion: () => Promise<string>;
  appIsDemoMode: () => Promise<boolean>;
  appGetLocale: () => Promise<string>;

  // Release Notes
  releaseNotesCheck: () => Promise<{ show: boolean; version: string; content: string }>;

  // Updater
  updaterCheck: () => Promise<void>;
  updaterDownload: () => Promise<void>;
  updaterInstall: () => Promise<void>;
  onUpdaterUpdateAvailable: (callback: (data: { version: string; releaseNotes?: string }) => void) => () => void;
  onUpdaterDownloadProgress: (callback: (data: { percent: number }) => void) => () => void;
  onUpdaterUpdateDownloaded: (callback: () => void) => () => void;
  onUpdaterUpToDate: (callback: () => void) => () => void;
  onUpdaterError: (callback: (message: string) => void) => () => void;

  // Events (renderer listens)
  onJobStatusChanged: (callback: (job: Job) => void) => () => void;
  onJobOutputBatch: (callback: (data: { jobId: string; entries: OutputEntry[] }) => void) => () => void;
  onJobRawMessageBatch: (callback: (data: { jobId: string; messages: RawMessage[] }) => void) => () => void;
  onJobStreamingBatch: (callback: (data: { jobId: string; entries: OutputEntry[]; messages: RawMessage[] }) => void) => () => void;
  onJobNeedsInput: (callback: (data: { jobId: string; question: PendingQuestion }) => void) => () => void;
  onJobError: (callback: (data: { jobId: string; error: string }) => void) => () => void;
  onJobComplete: (callback: (data: { jobId: string }) => void) => () => void;
  onJobFocus: (callback: (data: { jobId: string }) => void) => () => void;
  onJobsAutoArchived: (callback: (jobIds: string[]) => void) => () => void;
  onJobsAutoDeleted: (callback: (jobIds: string[]) => void) => () => void;
  runAutoCleanup: () => Promise<{ archived: number; deleted: number }>;
  onProjectUpdated: (callback: (project: Project) => void) => () => void;

  // Menu actions (main → renderer)
  onMenuNewJob: (callback: () => void) => () => void;
  onMenuOpenSettings: (callback: () => void) => () => void;
  onMenuOpenAdvancedSettings: (callback: () => void) => () => void;
  onMenuToggleSidebar: (callback: () => void) => () => void;
  onMenuToggleTerminal: (callback: () => void) => () => void;
  onMenuOpenGitPanel: (callback: () => void) => () => void;
  onMenuSearch: (callback: () => void) => () => void;
  onMenuCheckForUpdates: (callback: () => void) => () => void;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
