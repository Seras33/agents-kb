/* ─── CLI Health ─── */

export interface CliHealthStatus {
  installed: boolean;
  authenticated: boolean;
  version?: string;
  error?: string;
}

/* ─── Account Info (from SDK initializationResult) ─── */

export interface AccountInfo {
  email?: string;
  organization?: string;
  subscriptionType?: string;
  tokenSource?: string;
  apiKeySource?: string;
}

/* ─── Settings ─── */

export type ThemeMode = "system" | "light" | "dark";
export type ThinkingMode = "sdkDefault" | "disabled";

/* ─── Model & Effort catalog (single source of truth) ─── */
// Uses CLI aliases so --model always resolves to the latest version.
// To add a new model, just add an entry here — UI and backend pick it up automatically.

export interface ModelOption {
  /** CLI alias passed to `--model` (or 'default' to omit the flag) */
  value: string;
  /** Display label in UI */
  label: string;
  /** Short badge text for cards */
  badge: string;
  /** Optional description from the SDK */
  description?: string;
  /** Whether this model supports effort/thinking levels */
  supportsEffort?: boolean;
  /** Available effort levels for this model (from SDK) */
  supportedEffortLevels?: string[];
  /** Whether this model supports adaptive thinking */
  supportsAdaptiveThinking?: boolean;
}

export interface EffortOption {
  /** Value passed to `--effort` */
  value: string;
  /** Display label in UI */
  label: string;
  /** Short badge text for cards (empty = hidden when default) */
  badge: string;
}

export interface ThinkingModeOption {
  value: ThinkingMode;
  label: string;
  badge: string;
  description: string;
}

/** Model info fetched dynamically from the Agent SDK */
export interface DynamicModelInfo {
  value: string;
  displayName: string;
  description: string;
  supportsEffort?: boolean;
  supportedEffortLevels?: string[];
  supportsAdaptiveThinking?: boolean;
}

export const STATIC_DEFAULT_MODEL: ModelChoice = "default";

/** Static fallback used until the SDK model catalog is fetched (or if fetch fails). */
export const CLAUDE_MODELS_FALLBACK: ModelOption[] = [
  {
    value: "default",
    label: "Default (recommended)",
    badge: "DEFAULT",
    supportsEffort: true,
    supportedEffortLevels: ["low", "medium", "high", "xhigh", "max"],
    supportsAdaptiveThinking: true,
  },
  {
    value: "opus[1m]",
    label: "Opus",
    badge: "OPUS",
    supportsEffort: true,
    supportedEffortLevels: ["low", "medium", "high", "xhigh", "max"],
    supportsAdaptiveThinking: true,
  },
  {
    value: "sonnet",
    label: "Sonnet",
    badge: "SONNET",
    supportsEffort: true,
    supportedEffortLevels: ["low", "medium", "high", "max"],
    supportsAdaptiveThinking: true,
  },
  {
    value: "haiku",
    label: "Haiku",
    badge: "HAIKU",
  },
];

/** Maps legacy persisted model aliases to current CLI slugs. */
const LEGACY_CLAUDE_MODEL_ALIASES: Record<string, string> = {
  opus: "default",
};

function resolveClaudeModelAlias(model: string | undefined): string | undefined {
  if (!model) return model;
  return LEGACY_CLAUDE_MODEL_ALIASES[model] ?? model;
}

export function getPreferredDefaultModel<T extends { value: string }>(
  models: readonly T[] | null | undefined,
  fallback: ModelChoice = STATIC_DEFAULT_MODEL,
): ModelChoice {
  return models?.[0]?.value ?? fallback;
}

export function normalizeModelChoice<T extends { value: string }>(
  model: ModelChoice | undefined,
  models: readonly T[] | null | undefined,
  fallback: ModelChoice = STATIC_DEFAULT_MODEL,
): ModelChoice {
  const resolved = resolveClaudeModelAlias(model);
  if (!models?.length) {
    return resolved ?? fallback;
  }
  if (resolved && models.some((entry) => entry.value === resolved)) {
    return resolved;
  }
  return getPreferredDefaultModel(models, fallback);
}

/** Label/badge lookup for effort levels — display only, available levels come from the model */
export const EFFORT_LABELS: Record<string, EffortOption> = {
  low: { value: "low", label: "Low", badge: "LOW" },
  medium: { value: "medium", label: "Medium", badge: "MED" },
  high: { value: "high", label: "High", badge: "HIGH" },
  xhigh: { value: "xhigh", label: "Extra High", badge: "XHIGH" },
  max: { value: "max", label: "Max", badge: "MAX" },
};

/** Build an EffortOption[] from the model's supportedEffortLevels */
export function getEffortOptionsForModel(model: ModelOption | undefined): EffortOption[] {
  if (!model?.supportsEffort || !model.supportedEffortLevels?.length) return [];
  return model.supportedEffortLevels.map((level) => EFFORT_LABELS[level]).filter(Boolean);
}

export function getThinkingModeOptionsForModel(model: ModelOption | undefined): ThinkingModeOption[] {
  const adaptive = Boolean(model?.supportsAdaptiveThinking);
  return [
    {
      value: "sdkDefault",
      label: adaptive ? "Adaptive" : "Default",
      badge: adaptive ? "ADAPT" : "DEFAULT",
      description: adaptive ? "Adaptive thinking enabled — Claude decides when and how much to think" : "Adaptive thinking enabled with model defaults",
    },
    {
      value: "disabled",
      label: "Disabled",
      badge: "OFF",
      description: "No extended thinking",
    },
  ];
}

export function getEffortOptionsForThinking(
  model: ModelOption | undefined,
  thinkingMode: ThinkingMode | undefined,
): EffortOption[] {
  if (thinkingMode === "disabled") return [];
  return getEffortOptionsForModel(model);
}

export function normalizeEffortForThinking(
  model: ModelOption | undefined,
  thinkingMode: ThinkingMode | undefined,
  effort: EffortLevel | undefined,
): EffortLevel | undefined {
  if (thinkingMode === "disabled") return undefined;
  const options = getEffortOptionsForModel(model);
  if (options.length === 0) {
    return model ? undefined : effort;
  }
  if (effort && options.some((option) => option.value === effort)) {
    return effort;
  }
  return options[0]?.value;
}

export function getThinkingDisplay(
  model: ModelOption | undefined,
  thinkingMode: ThinkingMode | undefined,
  effort: EffortLevel | undefined,
): {
  modeLabel: string;
  modeBadge: string;
  effortLabel?: string;
  effortBadge?: string;
} {
  const resolvedMode = thinkingMode ?? "sdkDefault";
  const modeOption =
    getThinkingModeOptionsForModel(model).find((option) => option.value === resolvedMode) ??
    getThinkingModeOptionsForModel(model)[0];
  const normalizedEffort = normalizeEffortForThinking(model, resolvedMode, effort);
  const effortOption = normalizedEffort ? EFFORT_LABELS[normalizedEffort] : undefined;

  return {
    modeLabel: modeOption.label,
    modeBadge: modeOption.badge,
    ...(effortOption ? { effortLabel: effortOption.label, effortBadge: effortOption.badge } : {}),
  };
}

export type ModelChoice = string;
export type EffortLevel = string;

/* ─── Prompt Configs ─── */

export interface PromptConfig {
  id: string;
  label: string;
  prompt: string;
  suffix?: string;
  model: ModelChoice;
  effort?: EffortLevel;
}

export const PROMPT_IDS = { COMMIT: "commit", TITLE: "title", ROLLBACK: "rollback" } as const;
export type PromptId = (typeof PROMPT_IDS)[keyof typeof PROMPT_IDS];

export interface ShortcutBinding {
  id: string;
  label: string;
  keys: string;
  enabled: boolean;
}

export type Language = "system" | "en" | "it" | "es";
export type PreferredEditor = "auto" | "cursor" | "vscode";
export type UIDensity = "compact" | "normal" | "comfortable";
export type JobSortField = "completedAt" | "createdAt" | "title";
export type IssueSortField = "createdAt" | "updatedAt";
export type PermissionMode = "auto" | "bypassPermissions" | "acceptEdits" | "dontAsk" | "default";
export interface PermissionModeOption {
  value: PermissionMode;
  label: string;
  description: string;
}

export const PERMISSION_MODE_CATALOG: PermissionModeOption[] = [
  {
    value: "auto",
    label: "Auto",
    description: "A model classifier approves safe actions and prompts for risky ones",
  },
  {
    value: "acceptEdits",
    label: "Accept Edits",
    description: "Auto-approve file edit operations; prompt for other tools",
  },
  {
    value: "bypassPermissions",
    label: "Skip All",
    description: "All permission checks bypassed (--dangerously-skip-permissions)",
  },
  {
    value: "dontAsk",
    label: "Don't Ask",
    description: "Deny tools that are not pre-approved (no interactive prompts)",
  },
  { value: "default", label: "Default", description: "Claude will ask for permission when needed" },
];

/* ─── Claude Tool Catalog ─── */
// All Claude CLI tools that can be toggled in --allowedTools.
// Read-only tools (Read, Glob, Grep) are always auto-allowed by the CLI.

export interface ClaudeToolOption {
  /** Tool name as passed to --allowedTools */
  name: string;
  /** Display label */
  label: string;
  /** Short description for the UI */
  description: string;
  /** Whether this tool is allowed by default */
  defaultAllowed: boolean;
}

export const CLAUDE_TOOL_CATALOG: ClaudeToolOption[] = [
  { name: "Edit", label: "Edit", description: "Modify existing files", defaultAllowed: true },
  { name: "Write", label: "Write", description: "Create new files", defaultAllowed: true },
  { name: "NotebookEdit", label: "NotebookEdit", description: "Edit Jupyter notebooks", defaultAllowed: true },
  { name: "Bash", label: "Bash", description: "Run shell commands", defaultAllowed: true },
  { name: "AskUserQuestion", label: "AskUserQuestion", description: "Ask questions to the user", defaultAllowed: true },
  { name: "Agent", label: "Agent", description: "Spawn subagents for parallel tasks", defaultAllowed: true },
  { name: "TodoWrite", label: "TodoWrite", description: "Internal task tracking", defaultAllowed: true },
  { name: "WebFetch", label: "WebFetch", description: "Fetch content from URLs", defaultAllowed: true },
  { name: "WebSearch", label: "WebSearch", description: "Search the web", defaultAllowed: true },
];

export const DEFAULT_ALLOWED_TOOLS: Record<string, boolean> = Object.fromEntries(
  CLAUDE_TOOL_CATALOG.map((t) => [t.name, t.defaultAllowed]),
);

export interface AppSettings {
  language: Language;
  theme: ThemeMode;
  showShortcutHints: boolean;
  shortcuts: ShortcutBinding[];
  /** @deprecated Use promptConfigs.commit instead */
  commitPrompt?: string;
  promptConfigs: Record<string, PromptConfig>;
  defaultModel: ModelChoice;
  defaultThinkingMode: ThinkingMode;
  defaultEffort?: EffortLevel;
  alwaysShowModelEffort: boolean;
  showTokenUsage: boolean;
  showContextUsage: boolean;
  showModelEffortInNewJob: boolean;
  preferredEditor: PreferredEditor;
  notificationsEnabled: boolean;
  /** @deprecated Use completedJobAction instead */
  deleteCompletedJobsOnCommit?: boolean;
  completedJobAction: CompletedJobAction;
  autoArchiveDays: number | null;
  autoDeleteDays: number | null;
  permissionMode: PermissionMode;
  cavemanMode: boolean;
  lastSeenVersion: string;
  uiDensity: UIDensity;
  switchToKanbanOnIssueJob: boolean;
  providerSettings: import('./providers').ProviderSettings;
}

export const DEFAULT_SHORTCUTS: ShortcutBinding[] = [
  { id: "newJob", label: "New Job", keys: "mod+n", enabled: true },
  { id: "submitForm", label: "Submit / Follow Up", keys: "mod+enter", enabled: true },
  { id: "openSettings", label: "Settings", keys: "mod+s", enabled: true },
  { id: "focusProject", label: "Focus Project (New Job & New Terminal)", keys: "mod+p", enabled: true },
  { id: "focusBranch", label: "Focus Branch (New Job)", keys: "mod+b", enabled: true },
  { id: "togglePlan", label: "Toggle Plan (New Job)", keys: "shift+tab", enabled: true },
  { id: "toggleTerminal", label: "Toggle Terminal", keys: "mod+`", enabled: true },
  { id: "newTerminal", label: "New Terminal", keys: "mod+shift+`", enabled: true },
  { id: "switchTerminalTab", label: "Switch Terminal Tab (1–9)", keys: "mod", enabled: true },
  { id: "openAdvancedSettings", label: "Advanced Settings", keys: "mod+,", enabled: true },
  { id: "toggleSidebar", label: "Toggle Project Explorer", keys: "mod+shift+b", enabled: true },
  { id: "closeJobDetail", label: "Close Job Panel", keys: "escape", enabled: true },
  { id: "searchJobs", label: "Search Jobs", keys: "mod+f", enabled: true },
  { id: "switchViewTab", label: "Switch View Tab (1=Kanban, 2=Issues)", keys: "ctrl", enabled: true },
  { id: "cycleViewTab", label: "Cycle View Tab", keys: "ctrl+tab", enabled: true },
  { id: "openGitPanel", label: "Commit / Push", keys: "mod+k", enabled: true },
];

export const DEFAULT_COMMIT_PROMPT =
  "Generate a concise conventional commit message for the current uncommitted changes.";
export const COMMIT_PROMPT_SUFFIX = "";

export const DEFAULT_TITLE_PROMPT = "Generate a very short task title (3-8 words) for this task.";
export const DEFAULT_ROLLBACK_PROMPT =
  "Revert the requested Agents-KB job changes by restoring the listed files to the provided target contents. Preserve unrelated newer changes whenever possible. If you cannot do this safely, explain why and make no changes.";

export const DEFAULT_PROMPT_CONFIGS: Record<PromptId, PromptConfig> = {
  commit: {
    id: "commit",
    label: "Commit Message",
    prompt: DEFAULT_COMMIT_PROMPT,
    suffix: COMMIT_PROMPT_SUFFIX,
    model: "haiku",
    effort: "low",
  },
  title: { id: "title", label: "Job Title", prompt: DEFAULT_TITLE_PROMPT, model: "haiku" },
  rollback: { id: "rollback", label: "Rollback", prompt: DEFAULT_ROLLBACK_PROMPT, model: "sonnet", effort: "medium" },
};

export const DEFAULT_SETTINGS: AppSettings = {
  language: "system",
  theme: "system",
  showShortcutHints: false,
  shortcuts: [...DEFAULT_SHORTCUTS],
  promptConfigs: { ...DEFAULT_PROMPT_CONFIGS },
  defaultModel: STATIC_DEFAULT_MODEL,
  defaultThinkingMode: "sdkDefault",
  defaultEffort: "medium",
  alwaysShowModelEffort: false,
  showTokenUsage: false,
  showContextUsage: false,
  showModelEffortInNewJob: false,
  preferredEditor: "auto",
  notificationsEnabled: true,
  completedJobAction: "none",
  autoArchiveDays: null,
  autoDeleteDays: null,
  permissionMode: "auto",
  cavemanMode: false,
  uiDensity: "normal",
  switchToKanbanOnIssueJob: false,
  lastSeenVersion: "0.0.0",
  providerSettings: {},
};

/* ─── File Rewind ─── */

export interface RewindFilesResult {
  canRewind: boolean;
  error?: string;
  filesChanged?: string[];
  insertions?: number;
  deletions?: number;
}

/* ─── Token Usage ─── */

export interface PhaseTokenUsage {
  inputTokens: number;
  outputTokens: number;
  contextWindow?: number;
}

/** Session-level context window snapshot (latest values, not accumulated). */
export interface ContextUsage {
  /** Peak input tokens from the latest session run (≈ actual context fill). */
  used: number;
  /** Model context window limit. */
  limit: number;
}

/* ─── Skills ─── */

export interface Skill {
  name: string;
  description: string;
  source: "global" | "project";
  filePath: string;
}

/* ─── Terminal ─── */

export interface TerminalTab {
  id: string;
  projectId: string;
  name: string;
  createdAt: string;
  worktreeId?: string;
}

export interface TerminalSplit {
  leftTabIds: string[];
  rightTabIds: string[];
  activeLeftTabId: string;
  activeRightTabId: string;
  dividerRatio: number;
}

/* ─── Kanban ─── */

export type KanbanColumn = "planning" | "development" | "done";
export type JobStatus =
  | "running"
  | "waiting-input"
  | "plan-ready"
  | "completed"
  | "error"
  | "rejected"
  | "blocked"
  | "paused";

/** When to unblock a job that `dependsOnJobId` points to. */
export type JobDependencyGate = "completed" | "plan-ready";
export type CompletedJobAction = "none" | "archive" | "delete";

export type JobFileSnapshotKind = "text" | "binary" | "created" | "deleted";

export interface JobFileSnapshot {
  path: string;
  kind: JobFileSnapshotKind;
  beforeExists: boolean;
  afterExists: boolean;
  beforeIsBinary: boolean;
  afterIsBinary: boolean;
  beforeContent?: string;
  afterContent?: string;
  beforeHash?: string;
  afterHash?: string;
}

export interface JobStepSnapshot {
  id: string;
  label: string;
  order: number;
  startedAt: string;
  completedAt: string;
  appliedSeq: number;
  files: JobFileSnapshot[];
  rejectedAt?: string;
}

export const PROJECT_COLORS = [
  { id: "slate", hex: "#64748b" },
  { id: "red", hex: "#ef4444" },
  { id: "orange", hex: "#f97316" },
  { id: "amber", hex: "#f59e0b" },
  { id: "lime", hex: "#84cc16" },
  { id: "emerald", hex: "#10b981" },
  { id: "teal", hex: "#14b8a6" },
  { id: "cyan", hex: "#06b6d4" },
  { id: "blue", hex: "#3b82f6" },
  { id: "indigo", hex: "#6366f1" },
  { id: "violet", hex: "#8b5cf6" },
  { id: "pink", hex: "#ec4899" },
  { id: "rose", hex: "#f43f5e" },
] as const;

export type ProjectColorId = (typeof PROJECT_COLORS)[number]["id"];

export function getProjectColor(colorId?: string): string {
  const found = PROJECT_COLORS.find((c) => c.id === colorId);
  return found ? found.hex : PROJECT_COLORS[0].hex;
}

export const WORKTREE_COLORS = [
  "#f97316", // orange
  "#8b5cf6", // violet
  "#06b6d4", // cyan
  "#ec4899", // pink
  "#84cc16", // lime
  "#f59e0b", // amber
  "#3b82f6", // blue
  "#10b981", // emerald
  "#f43f5e", // rose
  "#14b8a6", // teal
] as const;

export function getWorktreeColor(index: number): string {
  return WORKTREE_COLORS[index % WORKTREE_COLORS.length];
}

export function getInitials(name: string): string {
  const words = name.trim().split(/\s+/);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

export interface Worktree {
  id: string;
  projectId: string;
  path: string;
  branch: string;
  createdAt: string;
  label?: string;
}

export interface Project {
  id: string;
  name: string;
  path: string;
  addedAt: string;
  defaultBranch?: string;
  isGitRepo?: boolean;
  color?: ProjectColorId;
  worktrees?: Worktree[];
  /** Project-level prompt config overrides. Falls back to global settings when absent. */
  promptConfigs?: Partial<Record<string, PromptConfig>>;
  /** Project-level permission mode override. Falls back to global settings when absent. */
  permissionMode?: PermissionMode;
}

export interface OutputEntry {
  timestamp: string;
  type: "text" | "thinking" | "tool-use" | "tool-result" | "system" | "error" | "plan" | "rate-limit" | "progress";
  content: string;
  toolName?: string;
  /** Follow-up prompt suggestions from the SDK */
  suggestions?: string[];
  /** SDK block ID for this tool_use (used to match sub-agent children) */
  toolUseId?: string;
  /** Parent Agent tool_use block ID — set on entries originating inside a sub-agent */
  parentToolUseId?: string;
}

export interface QuestionOption {
  label: string;
  description?: string;
}

export interface SubQuestion {
  question: string; // question text, also the key in answers record
  header?: string;
  options?: QuestionOption[];
  multiSelect?: boolean;
}

export interface PendingQuestion {
  questionId: string;
  text: string;
  header?: string;
  options?: QuestionOption[];
  multiSelect?: boolean;
  timestamp: string;
  /** When true, this prompt was triggered by a CLI permission denial */
  isPermissionRequest?: boolean;
  /** Tool names that were denied (e.g. ['Bash']) */
  deniedTools?: string[];
  /** All questions (1-4) from the SDK AskUserQuestion tool */
  subQuestions?: SubQuestion[];
}

export interface RawMessage {
  timestamp: string;
  json: Record<string, unknown>;
}

export interface FollowUp {
  prompt: string;
  timestamp: string;
  title?: string;
  rolledBack?: boolean;
  summaryText?: string;
}

export interface DraftImage {
  name: string;
  mediaType: "image/png" | "image/jpeg" | "image/gif" | "image/webp";
  base64: string;
}

export interface JobComposerDraft {
  text: string;
  images: DraftImage[];
}

export interface PendingQuestionDraft {
  questionId: string;
  currentStep: number;
  responseText: string;
  selectedOptions: string[];
  questionAnswers: Record<string, string>;
  questionSelections: Record<string, string[]>;
}

export interface JobDetailDrafts {
  steer?: JobComposerDraft;
  planEdit?: JobComposerDraft;
  followUp?: JobComposerDraft;
  retry?: JobComposerDraft;
  pendingQuestion?: PendingQuestionDraft;
}

/** Image attachment metadata. base64 is transient (not persisted to electron-store). */
export interface JobImage {
  name: string;
  mediaType: "image/png" | "image/jpeg" | "image/gif" | "image/webp";
  base64?: string;
}

export interface Job {
  id: string;
  projectId: string;
  prompt: string;
  title?: string;
  followUps?: FollowUp[];
  column: KanbanColumn;
  status: JobStatus;
  sessionId?: string;
  createdAt: string;
  planningStartedAt?: string;
  planningEndedAt?: string;
  developmentStartedAt?: string;
  completedAt?: string;
  outputLog: OutputEntry[];
  rawMessages: RawMessage[];
  pendingQuestion?: PendingQuestion;
  planText?: string;
  summaryText?: string;
  originalSummaryText?: string;
  error?: string;
  erroredAt?: string;
  branch?: string;
  images?: JobImage[];
  skipPlanning?: boolean;
  waitingStartedAt?: string;
  totalPausedMs?: number;
  planningElapsedMs?: number;
  planningPausedMs?: number;
  developmentElapsedMs?: number;
  planningTokens?: PhaseTokenUsage;
  developmentTokens?: PhaseTokenUsage;
  contextUsage?: ContextUsage;
  userMessageUuids?: string[];
  stepSnapshots?: JobStepSnapshot[];
  diffText?: string;
  rejectedAt?: string;
  committedSha?: string;
  editedFiles?: string[];
  provider?: import('./providers').ProviderId;
  model?: ModelChoice;
  thinkingMode?: ThinkingMode;
  effort?: EffortLevel;
  /** Cursor model override (only when provider is 'cursor') */
  cursorModel?: string;
  /** Codex model slug (e.g. gpt-5.4). Omit or 'auto' for CLI default. */
  codexModel?: string;
  /** Antigravity model preference. Omit or 'auto' for CLI default. */
  antigravityModel?: string;
  jobDetailDrafts?: JobDetailDrafts;
  jobDetailDraftVersion?: number;
  archivedAt?: string;
  worktreeId?: string;
  /** When set with `status: 'blocked'`, session starts only after the predecessor satisfies `dependencyGate`. */
  dependsOnJobId?: string;
  dependencyGate?: JobDependencyGate;
  /** Set when the job was released from a dependency (manual clear or predecessor satisfied). */
  dependencySatisfiedAt?: string;
  /** Populated when the job was created from a GitHub issue. */
  sourceIssue?: { owner: string; repo: string; number: number };
  /** Set when the job is manually paused (e.g. token window exhausted). */
  pausedAt?: string;
}

/* --- Checkpoint Restore --- */

export interface CheckpointRestoreResult {
  success: boolean;
  error?: string;
  filesChanged?: string[];
}

/* --- Git Changed Files --- */

export interface ChangedFile {
  path: string;
  status: "modified" | "added" | "deleted" | "renamed" | "untracked";
  oldPath?: string;
  additions?: number;
  deletions?: number;
}

/* --- Git History --- */

export interface GitCommit {
  hash: string;
  fullHash: string;
  parents: string[];
  authorName: string;
  authorEmail: string;
  date: string;
  message: string;
  refs: GitRef[];
}

export interface GitRef {
  name: string;
  type: "branch" | "tag" | "remote" | "head";
}

export interface GitLogResult {
  commits: GitCommit[];
  hasMore: boolean;
  totalCount: number;
}

/* --- GitHub Issues --- */

export interface GitHubLabel {
  name: string;
  color: string;
}

export interface GitHubIssue {
  number: number;
  title: string;
  state: 'open' | 'closed';
  labels: GitHubLabel[];
  assignees: string[];
  milestone: string | null;
  author: string;
  createdAt: string;
  updatedAt: string;
  htmlUrl: string;
  body?: string;
}

export interface GitHubComment {
  id: number;
  author: string;
  body: string;
  createdAt: string;
  htmlUrl: string;
}

export interface GitHubIssueDetail {
  issue: GitHubIssue;
  comments: GitHubComment[];
}

export interface GitHubRepoInfo {
  owner: string;
  repo: string;
}
