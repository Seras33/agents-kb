import { app, ipcMain, dialog, BrowserWindow, nativeTheme, shell, net } from 'electron';
import { query as sdkQuery, fetchSupportedModels, withProjectScopedClaudeCodeOptions } from './sdk';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import fs from 'fs';
import os from 'os';
import {
  getProjects,
  updateProjects,
  addProject,
  removeProject,
  renameProject,
  reorderProjects,
  setProjectDefaultBranch,
  setProjectColor,
  setProjectPermissionMode,
  setProjectPromptConfig,
  getJobs,
  getJob,
  saveJob,
  updateJob,
  deleteJob,
  archiveJob,
  unarchiveJob,
  appendOutput,
  appendRawMessage,
  getOutputLog,
  getSettings,
  getStoredSettings,
  updateSettings,
} from './store';
import { sessionManager } from './session-manager';
import { createSession } from './session-factory';
import { notifyInputNeeded, notifyJobComplete, notifyJobError, notifyPlanReady } from './notifications';
import { checkCliHealth, spawnLogin, fetchAccountInfo } from './cli-health';
import { spawnAntigravityLogin } from './antigravity-health';
import { getDiscoveredCliPath, resolveProviderCliPath, invalidateCursorCliDiscovery } from './discover-cli-path';
import { checkAllProviderHealth } from './provider-health';
import { listCursorModels, invalidateCursorModelsCache } from './cursor-models';
import { isDemoMode, getDemoProjects, getDemoJobs, getDemoSettings, getDemoBranchStatuses } from './demo-loader';
import { getDemoTerminalWelcome } from '../shared/demo-terminals';
import { isGitRepoRoot, listBranches, checkoutBranch, createBranch, gitStageAll, gitStageFiles, gitCommit, getBranchesStatus, gitPush, gitDeleteBranch, gitMergeBranch, getUnpushedCommits, listChangedFilesDetailed, getFileDiff, gitDiscardFile, gitDiscardAllChanges, listWorktrees, addWorktree, removeWorktree, pruneWorktrees, checkoutBranchInWorktree, getRemoteUrl } from './git-snapshot';
import type { GitHubRepoInfo, GitHubIssueDetail } from '../shared/types';
import { addWorktreeToProject, removeWorktreeFromProject } from './store';
import { setSkillsCache, registerSkillsIpc } from './skills/index';
import { registerGitHistoryIpc } from './git-history/index';
import { registerTerminalIpc, terminalManager as terminalManagerInstance } from './terminal/index';
import { listProjectFiles } from './file-list';
import { TitleGenerationQueue } from './title-generation';
import type { Job, JobImage, JobDetailDrafts, JobComposerDraft, PendingQuestionDraft, OutputEntry, RawMessage, PendingQuestion, AppSettings, ShortcutBinding, Project, Worktree, ModelChoice, EffortLevel, PromptConfig, PermissionMode, DynamicModelInfo, ModelOption, Skill, AccountInfo, ThinkingMode, FollowUp, JobStepSnapshot, CheckpointRestoreResult, JobDependencyGate } from '../shared/types';
import { CLAUDE_MODELS_FALLBACK, DEFAULT_PROMPT_CONFIGS, normalizeEffortForThinking, normalizeModelChoice, PROJECT_COLORS } from '../shared/types';
import { CAVEMAN_SKILL_FILE_CONTENT } from '../shared/caveman';
import { PROVIDER_CATALOG } from '../shared/providers';
import type { ProviderId } from '../shared/providers';
import {
  JobStepHistoryTracker,
  buildRollbackTargets,
  buildStoredDiff,
  computeRevertTargetStates,
  computeRedoTargetStates,
  directRestoreFiles,
  getLatestProjectAppliedSeq,
  getNextProjectAppliedSeq,
  normalizeToolPath,
  readCurrentStates,
  serializeRollbackContext,
  validateRollbackTargets,
} from './job-step-history';
import type { RollbackFileTarget } from './job-step-history';

/* ─── Supported Editors ─── */

const EDITORS: { key: string; cli: string; appBin: string; appName: string }[] = [
  {
    key: 'cursor',
    cli: 'cursor',
    appBin: '/Applications/Cursor.app/Contents/Resources/app/bin/cursor',
    appName: 'Cursor',
  },
  {
    key: 'vscode',
    cli: 'code',
    appBin: '/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code',
    appName: 'Visual Studio Code',
  },
];

/* ─── Shared editor-launch helpers ─── */

const launchDetached = (command: string, args: string[]): Promise<boolean> =>
  new Promise((resolve) => {
    try {
      const { spawn: spawnProc } = require('child_process');
      const child = spawnProc(command, args, {
        detached: true,
        stdio: 'ignore',
      });

      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };

      child.once('error', () => finish(false));
      child.once('spawn', () => {
        child.unref();
        finish(true);
      });
    } catch {
      resolve(false);
    }
  });

const activateApp = async (appName: string): Promise<void> => {
  if (process.platform !== 'darwin') return;
  await launchDetached('osascript', ['-e', `tell application "${appName}" to activate`]);
};

type WindowGetter = () => BrowserWindow | null;

const stepHistoryTracker = new JobStepHistoryTracker();
const titleGenerationQueue = new TitleGenerationQueue();

// --- Dynamic model catalog from SDK ---
let cachedDynamicModels: DynamicModelInfo[] | null = null;
let modelsLoadPromise: Promise<ModelOption[]> | null = null;

// --- Account info from SDK ---
let cachedAccountInfo: AccountInfo | null = null;

/** Convert SDK ModelInfo[] to ModelOption[] for the renderer. */
function buildModelCatalog(models: DynamicModelInfo[]): ModelOption[] {
  return models.map((m) => ({
    value: m.value,
    label: m.displayName,
    badge: m.displayName.toUpperCase(),
    ...(m.description ? { description: m.description } : {}),
    ...(m.supportsEffort != null ? { supportsEffort: m.supportsEffort } : {}),
    ...(m.supportedEffortLevels?.length ? { supportedEffortLevels: m.supportedEffortLevels } : {}),
    ...(m.supportsAdaptiveThinking != null ? { supportsAdaptiveThinking: m.supportsAdaptiveThinking } : {}),
  }));
}

function getModelCatalogEntry(model: string): ModelOption | undefined {
  if (!cachedDynamicModels?.length) return undefined;
  const found = cachedDynamicModels.find((entry) => entry.value === model);
  if (!found) return undefined;
  return buildModelCatalog([found])[0];
}

function resolveRuntimeThinking(job: Job, settings: AppSettings): {
  model: ModelChoice;
  thinkingMode: ThinkingMode;
  effort?: EffortLevel;
} {
  const model = job.model || settings.defaultModel;
  const thinkingMode = job.thinkingMode || settings.defaultThinkingMode;
  const effort = normalizeEffortForThinking(
    getModelCatalogEntry(model),
    thinkingMode,
    job.effort || settings.defaultEffort,
  );

  return { model, thinkingMode, ...(effort ? { effort } : {}) };
}

/** Resolve the working directory for a job — returns worktree path if set, else project.path */
function resolveJobPath(job: Job, project: Project): string {
  if (job.worktreeId) {
    const wt = project.worktrees?.find(w => w.id === job.worktreeId);
    if (wt) return wt.path;
  }
  return project.path;
}

/** Resolve working directory given an optional worktreeId */
function resolveWorktreePath(project: Project, worktreeId?: string): string {
  if (worktreeId) {
    const wt = project.worktrees?.find(w => w.id === worktreeId);
    if (wt) return wt.path;
  }
  return project.path;
}

// --- Caveman Skill Management ---

const CAVEMAN_SKILL_DIR = path.join(os.homedir(), '.claude', 'skills', 'caveman');
const CAVEMAN_SKILL_PATH = path.join(CAVEMAN_SKILL_DIR, 'SKILL.md');

function syncCavemanSkill(enabled: boolean): void {
  try {
    if (enabled) {
      fs.mkdirSync(CAVEMAN_SKILL_DIR, { recursive: true });
      fs.writeFileSync(CAVEMAN_SKILL_PATH, CAVEMAN_SKILL_FILE_CONTENT, 'utf-8');
      console.log('[caveman] Skill installed at', CAVEMAN_SKILL_PATH);
    } else {
      if (fs.existsSync(CAVEMAN_SKILL_PATH)) {
        fs.unlinkSync(CAVEMAN_SKILL_PATH);
        // Remove directory if empty
        try { fs.rmdirSync(CAVEMAN_SKILL_DIR); } catch { /* not empty or already gone */ }
        console.log('[caveman] Skill uninstalled');
      }
    }
  } catch (err) {
    console.error('[caveman] Failed to sync skill:', err);
  }
}

function getEffectiveSettings(): AppSettings {
  const settings = getSettings();
  const storedSettings = getStoredSettings();
  const hasStoredDefaultModel =
    typeof storedSettings?.defaultModel === 'string' && storedSettings.defaultModel.trim().length > 0;
  const defaultModel = normalizeModelChoice(
    hasStoredDefaultModel ? settings.defaultModel : undefined,
    cachedDynamicModels,
    settings.defaultModel,
  );

  return defaultModel === settings.defaultModel
    ? settings
    : { ...settings, defaultModel };
}

function modelOptionToDynamicInfo(model: ModelOption): DynamicModelInfo {
  return {
    value: model.value,
    displayName: model.label,
    description: model.description ?? '',
    ...(model.supportsEffort != null ? { supportsEffort: model.supportsEffort } : {}),
    ...(model.supportedEffortLevels?.length ? { supportedEffortLevels: model.supportedEffortLevels } : {}),
    ...(model.supportsAdaptiveThinking != null ? { supportsAdaptiveThinking: model.supportsAdaptiveThinking } : {}),
  };
}

function applyModelCatalog(models: DynamicModelInfo[], getWindow: WindowGetter): ModelOption[] {
  cachedDynamicModels = models;
  const catalog = buildModelCatalog(models);
  sendToRenderer(getWindow, 'models:updated', catalog);
  return catalog;
}

function applyFallbackCatalog(getWindow: WindowGetter): ModelOption[] {
  return applyModelCatalog(CLAUDE_MODELS_FALLBACK.map(modelOptionToDynamicInfo), getWindow);
}

function loadModelCatalog(getWindow: WindowGetter): Promise<ModelOption[]> {
  if (cachedDynamicModels) {
    return Promise.resolve(buildModelCatalog(cachedDynamicModels));
  }
  if (!modelsLoadPromise) {
    modelsLoadPromise = (async () => {
      if (isDemoMode()) {
        return applyFallbackCatalog(getWindow);
      }
      try {
        const models = await fetchSupportedModels();
        if (models?.length) {
          return applyModelCatalog(models as DynamicModelInfo[], getWindow);
        }
      } catch (err) {
        console.warn('[init-models] Failed to fetch models from SDK:', err);
      }
      console.warn('[init-models] Using static Claude model fallback catalog');
      return applyFallbackCatalog(getWindow);
    })().finally(() => {
      // Allow retry after a failed load without wedging every future models:list call.
      if (!cachedDynamicModels) {
        modelsLoadPromise = null;
      }
    });
  }
  return modelsLoadPromise;
}

/** Non-blocking catalog for IPC — returns fallback immediately while SDK fetch runs. */
function getModelCatalogSnapshot(): ModelOption[] {
  if (cachedDynamicModels) {
    return buildModelCatalog(cachedDynamicModels);
  }
  return CLAUDE_MODELS_FALLBACK;
}

/**
 * Fetch models from the SDK at app startup and populate the cache.
 * Call this once from main.ts after the window is created.
 */
export async function initModels(getWindow: WindowGetter): Promise<void> {
  // Defer so the BrowserWindow can paint before the SDK spawn.
  await new Promise<void>((resolve) => setImmediate(resolve));
  await loadModelCatalog(getWindow);
}

/** Extract file paths touched by Write/Edit tools from the output log */
function extractEditedFilePaths(entries: OutputEntry[], projectPath: string): string[] {
  const FILE_TOOLS = new Set(['Write', 'Edit', 'NotebookEdit', 'write', 'edit', 'create', 'notebookEdit']);
  const seen = new Set<string>();
  let currentTool = '';
  let toolBuffer = '';

  const flush = () => {
    if (FILE_TOOLS.has(currentTool) && toolBuffer) {
      try {
        const parsed = JSON.parse(toolBuffer);
        const filePath = (parsed.file_path || parsed.notebook_path) as string | undefined;
        if (filePath) seen.add(normalizeToolPath(projectPath, filePath));
      } catch { /* incomplete JSON */ }
    }
    currentTool = '';
    toolBuffer = '';
  };

  for (const entry of entries) {
    if (entry.type === 'tool-use') {
      if (entry.toolName && entry.content === '') {
        flush();
        currentTool = entry.toolName;
      } else if (entry.toolName && entry.content) {
        flush();
        currentTool = entry.toolName;
        toolBuffer = entry.content;
        flush();
      } else {
        toolBuffer += entry.content;
      }
    } else {
      flush();
    }
  }
  flush();

  return Array.from(seen);
}

function projectIsGitRepo(p: Project): boolean {
  return p.isGitRepo !== false;
}

function sendToRenderer(getWindow: WindowGetter, channel: string, data: unknown) {
  const win = getWindow();
  if (win && !win.isDestroyed()) {
    win.webContents.send(channel, data);
  }
}

function getStepLabel(order: number): string {
  return order === 0 ? 'Initial development' : `Follow-up #${order}`;
}

function normalizeComposerDraft(draft?: JobComposerDraft): JobComposerDraft | undefined {
  if (!draft) return undefined;
  const text = draft.text || '';
  const images = draft.images || [];
  if (!text.trim() && images.length === 0) return undefined;
  return { text, images };
}

function normalizePendingQuestionDraft(draft?: PendingQuestionDraft): PendingQuestionDraft | undefined {
  if (!draft) return undefined;

  const responseText = draft.responseText || '';
  const selectedOptions = draft.selectedOptions || [];
  const questionAnswers = Object.fromEntries(
    Object.entries(draft.questionAnswers || {}).filter(([, value]) => !!value?.trim()),
  );
  const questionSelections = Object.fromEntries(
    Object.entries(draft.questionSelections || {}).filter(([, value]) => Array.isArray(value) && value.length > 0),
  );
  const hasContent =
    !!responseText.trim() ||
    selectedOptions.length > 0 ||
    Object.keys(questionAnswers).length > 0 ||
    Object.keys(questionSelections).length > 0 ||
    draft.currentStep > 0;

  if (!hasContent) return undefined;

  return {
    questionId: draft.questionId,
    currentStep: draft.currentStep,
    responseText,
    selectedOptions,
    questionAnswers,
    questionSelections,
  };
}

function normalizeJobDetailDrafts(drafts?: JobDetailDrafts): JobDetailDrafts | undefined {
  if (!drafts) return undefined;

  const normalized: JobDetailDrafts = {
    steer: normalizeComposerDraft(drafts.steer),
    planEdit: normalizeComposerDraft(drafts.planEdit),
    followUp: normalizeComposerDraft(drafts.followUp),
    retry: normalizeComposerDraft(drafts.retry),
    pendingQuestion: normalizePendingQuestionDraft(drafts.pendingQuestion),
  };

  return Object.values(normalized).some(Boolean) ? normalized : undefined;
}

function mergeJobDetailDrafts(existing: JobDetailDrafts | undefined, patch: Partial<JobDetailDrafts>): JobDetailDrafts | undefined {
  return normalizeJobDetailDrafts({
    ...(existing || {}),
    ...patch,
  });
}

function nextJobDraftVersion(job: Job, candidate?: number): number {
  const current = job.jobDetailDraftVersion || 0;
  if (typeof candidate === 'number') {
    return Math.max(current + 1, candidate);
  }
  return current + 1;
}

async function startDevelopmentPhase(
  jobId: string,
  getWindow: WindowGetter,
  batchedSender: BatchedSender,
  sessionId?: string,
  updates: Partial<Job> = {},
) {
  const job = getJob(jobId);
  if (!job) throw new Error('Job not found');

  const now = new Date().toISOString();
  appendOutput(jobId, {
    timestamp: now,
    type: 'system',
    content: '--- Planning complete. Starting development phase ---',
  });

  const updated = updateJob(jobId, {
    ...updates,
    column: 'development',
    status: 'running',
    pendingQuestion: undefined,
    waitingStartedAt: undefined,
    planningEndedAt: updates.planningEndedAt || now,
    developmentStartedAt: updates.developmentStartedAt || now,
  });

  if (updated) {
    stepHistoryTracker.startStep(
      jobId,
      getStepLabel((job.stepSnapshots || []).length),
      (job.stepSnapshots || []).length,
    );
    sendToRenderer(getWindow, 'job:status-changed', updated);
    await startClaudeSession(updated, getWindow, batchedSender, 'dev', sessionId || job.sessionId);
  }

  return updated;
}

async function markPlanReady(
  jobId: string,
  getWindow: WindowGetter,
  updates: Partial<Job> = {},
) {
  const job = getJob(jobId);
  if (!job) throw new Error('Job not found');

  const now = new Date().toISOString();
  const project = getProjects().find(p => p.id === job.projectId);
  appendOutput(jobId, {
    timestamp: now,
    type: 'system',
    content: '--- Planning complete. Waiting for plan approval ---',
  });

  const updated = updateJob(jobId, {
    ...updates,
    status: 'plan-ready',
    pendingQuestion: undefined,
    waitingStartedAt: now,
  });

  if (updated) {
    sendToRenderer(getWindow, 'job:status-changed', updated);
    if (project) {
      notifyPlanReady(job.id, project.name, job.title || job.prompt, getWindow);
    }
  }

  return updated;
}

async function cleanupCompletedJobsForBranch(project: Project, branch: string): Promise<string[]> {
  const completedJobs = getJobs().filter(
    (job) => job.projectId === project.id && job.branch === branch && (job.status === 'completed' || job.status === 'rejected'),
  );

  for (const job of completedJobs) {
    stepHistoryTracker.discardStep(job.id);
    deleteJob(job.id);
  }

  return completedJobs.map((job) => job.id);
}

function archiveCompletedJobsForBranch(project: Project, branch: string): string[] {
  const completedJobs = getJobs().filter(
    (job) => job.projectId === project.id && job.branch === branch &&
      (job.status === 'completed' || job.status === 'rejected') && !job.archivedAt,
  );

  for (const job of completedJobs) {
    archiveJob(job.id);
  }

  return completedJobs.map((job) => job.id);
}

function runAutoArchive(getWindow: WindowGetter): number {
  const settings = getSettings();
  if (settings.autoArchiveDays == null) return 0;

  const thresholdMs = settings.autoArchiveDays * 24 * 60 * 60 * 1000;
  const now = Date.now();
  const archivedIds: string[] = [];

  for (const job of getJobs()) {
    if (job.archivedAt) continue;
    if (job.status !== 'completed' && job.status !== 'rejected') continue;

    const doneAt = job.completedAt || job.rejectedAt;
    if (!doneAt) continue;

    if (now - new Date(doneAt).getTime() >= thresholdMs) {
      archiveJob(job.id);
      archivedIds.push(job.id);
    }
  }

  if (archivedIds.length > 0) {
    getWindow()?.webContents.send('jobs:auto-archived', archivedIds);
  }
  return archivedIds.length;
}

function runAutoDelete(getWindow: WindowGetter): number {
  const settings = getSettings();
  if (settings.autoDeleteDays == null) return 0;

  const thresholdMs = settings.autoDeleteDays * 24 * 60 * 60 * 1000;
  const now = Date.now();
  const deletedIds: string[] = [];

  for (const job of getJobs()) {
    if (job.status !== 'completed' && job.status !== 'rejected') continue;

    const doneAt = job.completedAt || job.rejectedAt;
    if (!doneAt) continue;

    if (now - new Date(doneAt).getTime() >= thresholdMs) {
      deleteJob(job.id);
      deletedIds.push(job.id);
    }
  }

  if (deletedIds.length > 0) {
    getWindow()?.webContents.send('jobs:auto-deleted', deletedIds);
  }
  return deletedIds.length;
}

function deleteJobsByWorktree(worktreeId: string, getWindow: WindowGetter): void {
  const deletedIds: string[] = [];
  for (const job of getJobs()) {
    if (job.worktreeId === worktreeId) {
      deleteJob(job.id);
      deletedIds.push(job.id);
    }
  }
  if (deletedIds.length > 0) {
    getWindow()?.webContents.send('jobs:auto-deleted', deletedIds);
  }
}

// --- Batched IPC sender for high-frequency events ---
class BatchedSender {
  private outputBatches = new Map<string, OutputEntry[]>();
  private rawMessageBatches = new Map<string, RawMessage[]>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private getWindow: WindowGetter;
  private flushCallbacks: Array<(jobId: string, entries: OutputEntry[], messages: RawMessage[]) => void> = [];

  constructor(getWindow: WindowGetter) {
    this.getWindow = getWindow;
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.flush(), 100);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.flush();
  }

  pushOutput(jobId: string, entry: OutputEntry): void {
    let batch = this.outputBatches.get(jobId);
    if (!batch) {
      batch = [];
      this.outputBatches.set(jobId, batch);
    }

    if (batch.length > 0) {
      const last = batch[batch.length - 1];
      const sameParent = entry.parentToolUseId === last.parentToolUseId;
      if (
        sameParent &&
        ((entry.type === 'text' && last.type === 'text') ||
          (entry.type === 'thinking' && last.type === 'thinking'))
      ) {
        last.content += entry.content;
        last.timestamp = entry.timestamp;
        return;
      }
      if (sameParent && entry.type === 'tool-use' && last.type === 'tool-use' && !entry.toolName) {
        last.content += entry.content;
        last.timestamp = entry.timestamp;
        return;
      }
    }
    batch.push(entry);
  }

  pushRawMessage(jobId: string, raw: RawMessage): void {
    let batch = this.rawMessageBatches.get(jobId);
    if (!batch) {
      batch = [];
      this.rawMessageBatches.set(jobId, batch);
    }
    batch.push(raw);
  }

  onFlush(cb: (jobId: string, entries: OutputEntry[], messages: RawMessage[]) => void): () => void {
    this.flushCallbacks.push(cb);
    return () => {
      const idx = this.flushCallbacks.indexOf(cb);
      if (idx >= 0) this.flushCallbacks.splice(idx, 1);
    };
  }

  private flush(): void {
    // Collect all job IDs from both maps
    const jobIds = new Set<string>([
      ...this.outputBatches.keys(),
      ...this.rawMessageBatches.keys(),
    ]);

    for (const jobId of jobIds) {
      const entries = this.outputBatches.get(jobId);
      const messages = this.rawMessageBatches.get(jobId);
      if (entries?.length || messages?.length) {
        // Fire persistence callbacks before sending IPC
        for (const cb of this.flushCallbacks) {
          cb(jobId, entries || [], messages || []);
        }
        sendToRenderer(this.getWindow, 'job:streaming-batch', {
          jobId,
          entries: entries || [],
          messages: messages || [],
        });
      }
    }
    this.outputBatches.clear();
    this.rawMessageBatches.clear();
  }
}

function dependencyGateSatisfied(pred: Job, gate: JobDependencyGate): boolean {
  switch (gate) {
    case 'completed':
      return pred.status === 'completed';
    case 'plan-ready':
      return pred.status === 'plan-ready' || pred.status === 'completed';
    default: {
      const _exhaustive: never = gate;
      return _exhaustive;
    }
  }
}

/**
 * Validates `dependsOnJobId` for a new job (not yet saved) with id `newJobId`.
 */
function assertValidJobDependency(newJobId: string, dependsOnJobId: string, projectId: string): Job {
  const pred = getJob(dependsOnJobId);
  if (!pred) {
    throw new Error('Predecessor job not found');
  }
  if (pred.projectId !== projectId) {
    throw new Error('Predecessor job must belong to the same project');
  }
  if (pred.archivedAt) {
    throw new Error('Cannot depend on an archived job');
  }

  const visited = new Set<string>();
  let current: Job | undefined = pred;
  while (current) {
    if (visited.has(current.id)) {
      throw new Error('Predecessor job has an invalid dependency chain');
    }
    visited.add(current.id);
    const nextId = current.dependsOnJobId;
    if (!nextId) {
      break;
    }
    if (nextId === newJobId) {
      throw new Error('Cannot create a circular job dependency');
    }
    current = getJob(nextId);
  }

  return pred;
}

async function unblockDependentJob(
  jobId: string,
  getWindow: WindowGetter,
  batchedSender: BatchedSender,
  options?: { manual?: boolean },
): Promise<Job | undefined> {
  const dep = getJob(jobId);
  if (!dep || dep.status !== 'blocked') {
    return undefined;
  }

  const now = new Date().toISOString();
  const skipPlanning = !!dep.skipPlanning;
  const updated = updateJob(jobId, {
    status: 'running',
    dependencySatisfiedAt: now,
    dependsOnJobId: undefined,
    dependencyGate: undefined,
    ...(skipPlanning
      ? { developmentStartedAt: now, skipPlanning: true }
      : { planningStartedAt: now }),
  });
  if (!updated) {
    return undefined;
  }

  sendToRenderer(getWindow, 'job:status-changed', updated);
  const msg = options?.manual
    ? '--- Dependency cleared manually. Starting job ---'
    : '--- Dependency satisfied. Starting job ---';
  appendOutput(jobId, {
    timestamp: now,
    type: 'system',
    content: msg,
  });

  if (skipPlanning) {
    stepHistoryTracker.startStep(jobId, getStepLabel(0), 0);
  }
  await startClaudeSession(updated, getWindow, batchedSender, skipPlanning ? 'dev' : 'plan');
  return getJob(jobId);
}

async function tryUnblockDependentJobs(
  predecessorId: string,
  getWindow: WindowGetter,
  batchedSender: BatchedSender,
): Promise<void> {
  const pred = getJob(predecessorId);
  if (!pred) {
    return;
  }
  const dependents = getJobs().filter(
    (j) => j.dependsOnJobId === predecessorId && j.status === 'blocked',
  );
  for (const dep of dependents) {
    const gate: JobDependencyGate = dep.dependencyGate ?? 'completed';
    if (!dependencyGateSatisfied(pred, gate)) {
      continue;
    }
    await unblockDependentJob(dep.id, getWindow, batchedSender);
  }
}

async function resolveCommitBranch(project: Project, branch?: string): Promise<string | null> {
  if (branch) return branch;
  const branches = await listBranches(project.path);
  return branches?.current || null;
}

async function buildStableJobDiff(projectPath: string, job: Job, stepSnapshots?: Job['stepSnapshots']): Promise<string> {
  if ((stepSnapshots?.length ?? 0) > 0) {
    const stored = await buildStoredDiff(stepSnapshots);
    if (stored.trim()) return stored;
  }

  if (job.diffText?.trim()) return job.diffText.trim();

  return '';
}

async function startClaudeSession(
  job: Job,
  getWindow: WindowGetter,
  batchedSender: BatchedSender,
  phase: 'plan' | 'dev',
  sessionId?: string,
  promptOverride?: string,
  overrides?: { model?: string; effort?: string },
) {
  const project = getProjects().find(p => p.id === job.projectId);
  if (!project) throw new Error('Project not found');

  const workingPath = resolveJobPath(job, project);
  const isWorktreeJob = !!job.worktreeId;

  // Check out the target branch if specified (git repos only)
  // Skip for worktree jobs — worktrees have a fixed branch
  if (!isWorktreeJob && job.branch && projectIsGitRepo(project)) {
    const branchInfo = await listBranches(project.path);
    if (branchInfo && branchInfo.current !== job.branch) {
      await checkoutBranch(project.path, job.branch);
    }
  }

  // For follow-ups, use the latest follow-up prompt (session is resumed so context is preserved)
  const latestFollowUp = job.followUps?.length ? job.followUps[job.followUps.length - 1].prompt : null;

  let prompt: string;
  if (promptOverride) {
    prompt = promptOverride;
  } else if (latestFollowUp && phase === 'dev') {
    prompt = latestFollowUp;
  } else if (phase === 'dev') {
    if (job.skipPlanning) {
      prompt = job.prompt;
    } else if (job.planText) {
      prompt = `The planning phase produced this implementation plan. Carry it out now.\n\n--- IMPLEMENTATION PLAN ---\n${job.planText}\n--- END PLAN ---`;
    } else {
      prompt = 'Continue from planning and implement the requested changes.';
    }
  } else {
    prompt = job.prompt;
  }

  // Resolve effective model/thinking settings: job overrides > settings defaults
  const settings = getEffectiveSettings();
  const effectiveThinking = resolveRuntimeThinking(job, settings);

  // Pull transient image data from cache (if any), then clear to free memory
  const images = pendingImages.get(job.id);
  pendingImages.delete(job.id);

  // Determine the effective provider (default to 'claude')
  const provider: ProviderId = job.provider || settings.providerSettings?.defaultProvider || 'claude';
  const isClaudeProvider = provider === 'claude';

  const session = createSession({
    jobId: job.id,
    projectPath: workingPath,
    prompt,
    phase,
    provider,
    providerSettings: settings.providerSettings,
    cavemanMode: settings.cavemanMode,
    // Claude-specific options
    sessionId: isClaudeProvider ? sessionId : undefined,
    images: isClaudeProvider ? images : undefined,
    model: isClaudeProvider ? (overrides?.model || effectiveThinking.model) : undefined,
    thinkingMode: isClaudeProvider ? effectiveThinking.thinkingMode : undefined,
    effort: isClaudeProvider ? (overrides?.effort || effectiveThinking.effort) : undefined,
    permissionMode: project.permissionMode ?? settings.permissionMode,
    // Cursor-specific
    cursorModel: provider === 'cursor' ? (job.cursorModel ?? settings.providerSettings?.cursorModel) : undefined,
    // Codex-specific
    codexModel: provider === 'codex' ? (job.codexModel ?? settings.providerSettings?.codexModel) : undefined,
    // Antigravity-specific
    antigravityModel: provider === 'antigravity' ? (job.antigravityModel ?? settings.providerSettings?.antigravityModel) : undefined,
  });
  sessionManager.register(session);

  // --- Universal event listeners (all providers) ---

  session.on('output', (entry: OutputEntry) => {
    batchedSender.pushOutput(job.id, entry);
  });

  // Defer persistence to the batch flush cycle — aligns disk writes with IPC interval
  const unsubFlush = batchedSender.onFlush((flushedJobId, entries, messages) => {
    if (flushedJobId !== job.id) return;
    for (const entry of entries) appendOutput(job.id, entry);
    for (const raw of messages) appendRawMessage(job.id, raw);
  });

  // Capture file "before" state from pre-tool-call — fires BEFORE the tool
  // executes, so the file hasn't been modified yet. Works for all providers:
  // Claude emits this from the SDK canUseTool hook, Cursor from stream-json parsing.
  session.on('pre-tool-call', (payload: { name: string; input: Record<string, unknown> }) => {
    void stepHistoryTracker.recordToolCall(job.id, workingPath, payload);
  });

  // --- Claude-specific event listeners ---

  if (isClaudeProvider) {
    session.on('session-id', (sid: string) => {
      updateJob(job.id, { sessionId: sid });
    });

    session.on('raw-message', (raw: RawMessage) => {
      batchedSender.pushRawMessage(job.id, raw);
    });

    // Live context usage updates — throttle to at most once per second
    let lastContextPush = 0;
    session.on('context-update', (ctx: { inputTokens: number; contextWindow: number }) => {
      const now = Date.now();
      if (now - lastContextPush < 1000) return;
      lastContextPush = now;
      const contextUsage = { used: ctx.inputTokens, limit: ctx.contextWindow };
      const updated = updateJob(job.id, { contextUsage });
      if (updated) sendToRenderer(getWindow, 'job:status-changed', updated);
    });

    session.on('user-message-uuid', (uuid: string) => {
      const current = getJob(job.id);
      if (current) {
        const uuids = [...(current.userMessageUuids || []), uuid];
        updateJob(job.id, { userMessageUuids: uuids });
      }
    });

    session.on('supported-models', (models: DynamicModelInfo[]) => {
      if (models?.length && !cachedDynamicModels) {
        cachedDynamicModels = models;
        sendToRenderer(getWindow, 'models:updated', buildModelCatalog(models));
      }
    });

    session.on('skills', (skills: Skill[]) => {
      if (skills.length > 0) {
        setSkillsCache(workingPath, skills);
      }
    });

    session.on('account-info', (info: AccountInfo) => {
      if (info && !cachedAccountInfo) {
        cachedAccountInfo = info;
        sendToRenderer(getWindow, 'account:updated', info);
      }
    });
  }

  session.on('needs-input', (question: PendingQuestion) => {
    const current = getJob(job.id);
    const shouldPreservePendingDraft = current?.jobDetailDrafts?.pendingQuestion?.questionId === question.questionId;
    const jobDetailDrafts = shouldPreservePendingDraft
      ? current.jobDetailDrafts
      : mergeJobDetailDrafts(current?.jobDetailDrafts, { pendingQuestion: undefined });
    const updated = updateJob(job.id, {
      status: 'waiting-input',
      pendingQuestion: question,
      waitingStartedAt: new Date().toISOString(),
      jobDetailDrafts,
      ...(current ? { jobDetailDraftVersion: shouldPreservePendingDraft ? current.jobDetailDraftVersion : nextJobDraftVersion(current) } : {}),
    });
    if (updated) {
      sendToRenderer(getWindow, 'job:status-changed', updated);
      sendToRenderer(getWindow, 'job:needs-input', { jobId: job.id, question });
      notifyInputNeeded(job.id, project.name, job.title || job.prompt, question.text, getWindow);
    }
  });

  // AskUserQuestion and permission prompts are now handled inline by the SDK's
  // canUseTool callback. The session emits 'needs-input' and blocks until
  // sendResponse() is called — no need to kill/restart the session.

  session.on('plan-text', (text: string) => {
    const updated = updateJob(job.id, { planText: text });
    if (updated) {
      sendToRenderer(getWindow, 'job:status-changed', updated);
    }
  });

  session.on('summary-text', (text: string) => {
    const current = getJob(job.id);
    const updates: Partial<Job> = { summaryText: text };

    // Also store the summary on the latest follow-up (if any)
    if (current?.followUps?.length) {
      const updatedFollowUps = [...current.followUps];
      updatedFollowUps[updatedFollowUps.length - 1] = {
        ...updatedFollowUps[updatedFollowUps.length - 1],
        summaryText: text,
      };
      updates.followUps = updatedFollowUps;
    }

    const updated = updateJob(job.id, updates);
    if (updated) {
      sendToRenderer(getWindow, 'job:status-changed', updated);
    }
  });

  let planReadyPromise: Promise<Job | undefined> | null = null;

  session.on('plan-complete', () => {
    if (phase === 'plan') {
      const current = getJob(job.id);
      if (current?.column === 'planning' && current.status === 'running') {
        planReadyPromise = markPlanReady(job.id, getWindow);
      }
    }
  });

  session.on('close', async (code: number) => {
    unsubFlush();
    const current = getJob(job.id);
    if (!current) return;

    // If session was killed while waiting for user input (permission or question), preserve that state
    if (current.pendingQuestion && current.status === 'waiting-input') {
      return;
    }

    // Compute merged token usage
    const tokens = session.tokenUsage;
    const tokenField = phase === 'plan' ? 'planningTokens' : 'developmentTokens';
    const existing = current?.[tokenField] || { inputTokens: 0, outputTokens: 0 };
    const mergedTokens = {
      inputTokens: existing.inputTokens + tokens.inputTokens,
      outputTokens: existing.outputTokens + tokens.outputTokens,
      ...(tokens.contextWindow > 0 ? { contextWindow: tokens.contextWindow } : {}),
    };
    // Session-level context snapshot: latest peak input vs context window (not accumulated)
    const contextUsage = tokens.contextWindow > 0 && tokens.inputTokens > 0
      ? { used: tokens.inputTokens, limit: tokens.contextWindow }
      : current.contextUsage;

    if (code !== 0 || current.status === 'error') {
      const rollbackCtx = pendingRollbacks.get(job.id);
      pendingRollbacks.delete(job.id);
      stepHistoryTracker.discardStep(job.id);
      if (current.status !== 'error') {
        // Rollback sessions: move back to done with error instead of staying in development
        const errorMsg = rollbackCtx
          ? `Rollback failed: process exited with code ${code}`
          : `${PROVIDER_CATALOG.find(p => p.id === provider)?.name ?? 'Agent'} process exited with code ${code}`;
        const updated = updateJob(job.id, {
          ...(rollbackCtx ? { column: 'done' as const } : {}),
          status: 'error',
          error: errorMsg,
          erroredAt: new Date().toISOString(),
          ...(rollbackCtx?.originalSessionId ? { sessionId: rollbackCtx.originalSessionId } : {}),
          [tokenField]: mergedTokens,
          contextUsage,
        });
        if (updated) {
          sendToRenderer(getWindow, 'job:status-changed', updated);
          sendToRenderer(getWindow, 'job:error', { jobId: job.id, error: updated.error! });
          notifyJobError(job.id, project.name, job.title || job.prompt, updated.error!, getWindow);
        }
      }
      return;
    }

    if (phase === 'dev') {
      // Check if this was a rollback session
      const rollbackCtx = pendingRollbacks.get(job.id);
      if (rollbackCtx) {
        pendingRollbacks.delete(job.id);

        const valid = await validateRollbackTargets(workingPath, rollbackCtx.targets);
        if (!valid) {
          const updated = updateJob(job.id, {
            column: 'done',
            status: 'error',
            error: 'Rollback output did not match the requested target state',
            erroredAt: new Date().toISOString(),
            ...(rollbackCtx.originalSessionId ? { sessionId: rollbackCtx.originalSessionId } : {}),
            [tokenField]: mergedTokens,
            contextUsage,
          });
          if (updated) {
            sendToRenderer(getWindow, 'job:status-changed', updated);
            sendToRenderer(getWindow, 'job:error', { jobId: job.id, error: updated.error! });
          }
          return;
        }

        if (rollbackCtx.isFullRejection) {
          const updated = updateJob(job.id, {
            column: 'done',
            status: 'rejected',
            rejectedAt: new Date().toISOString(),
            [tokenField]: mergedTokens,
            contextUsage,
          });
          if (updated) {
            sendToRenderer(getWindow, 'job:status-changed', updated);
          }
        } else {
          // Partial rollback: mark rolled-back steps and follow-ups
          const now = new Date().toISOString();
          const updatedStepSnapshots = rollbackCtx.stepSnapshots.map(s =>
            s.order >= rollbackCtx.targetIndex ? { ...s, rejectedAt: now } : s
          );
          const updatedFollowUps = (rollbackCtx.followUps || []).map((f, i) => {
            const stepOrder = i + 1;
            return stepOrder >= rollbackCtx.targetIndex ? { ...f, rolledBack: true } : f;
          });
          const updated = updateJob(job.id, {
            column: 'done',
            status: 'completed',
            stepSnapshots: updatedStepSnapshots,
            followUps: updatedFollowUps,
            ...(rollbackCtx.originalSessionId ? { sessionId: rollbackCtx.originalSessionId } : {}),
            [tokenField]: mergedTokens,
            contextUsage,
          });
          if (updated) {
            sendToRenderer(getWindow, 'job:status-changed', updated);
            await tryUnblockDependentJobs(job.id, getWindow, batchedSender);
          }
        }
        return;
      }

      // Normal dev completion
      // Extract edited files from output log before completion
      const outputLog = getOutputLog(job.id);
      const editedFiles = extractEditedFilePaths(outputLog, workingPath);
      const nextAppliedSeq = getNextProjectAppliedSeq(getJobs(), job.projectId);
      const completedStep = await stepHistoryTracker.finalizeStep(job.id, workingPath, nextAppliedSeq);
      const nextStepSnapshots = completedStep
        ? [...(current.stepSnapshots || []), completedStep]
        : current.stepSnapshots;
      const diffText = await buildStableJobDiff(workingPath, current, nextStepSnapshots);

      const updated = updateJob(job.id, {
        column: 'done',
        status: 'completed',
        pendingQuestion: undefined,
        completedAt: new Date().toISOString(),
        diffText: diffText || undefined,
        editedFiles: editedFiles.length > 0 ? editedFiles : undefined,
        stepSnapshots: nextStepSnapshots,
        [tokenField]: mergedTokens,
        contextUsage,
      });
      if (updated) {
        sendToRenderer(getWindow, 'job:status-changed', updated);
        sendToRenderer(getWindow, 'job:complete', { jobId: job.id });
        notifyJobComplete(job.id, project.name, job.title || job.prompt, getWindow);
        await tryUnblockDependentJobs(job.id, getWindow, batchedSender);
      }
    } else {
      if (planReadyPromise) {
        // plan-complete already triggered markPlanReady — await it, then persist tokens
        await planReadyPromise;
        const updated = updateJob(job.id, { [tokenField]: mergedTokens, contextUsage });
        if (updated) {
          sendToRenderer(getWindow, 'job:status-changed', updated);
        }
      } else if (current.column === 'planning' && current.status === 'running') {
        // plan-complete hasn't fired yet — mark ready now with tokens
        await markPlanReady(job.id, getWindow, { [tokenField]: mergedTokens, contextUsage });
      } else {
        // Already handled (e.g. status changed externally) — persist tokens only
        const updated = updateJob(job.id, { [tokenField]: mergedTokens, contextUsage });
        if (updated) {
          sendToRenderer(getWindow, 'job:status-changed', updated);
        }
      }
      await tryUnblockDependentJobs(job.id, getWindow, batchedSender);
    }
  });

  session.on('error', (errorMsg: string) => {
    unsubFlush();
    stepHistoryTracker.discardStep(job.id);
    const updated = updateJob(job.id, {
      status: 'error',
      error: errorMsg,
      erroredAt: new Date().toISOString(),
    });
    if (updated) {
      sendToRenderer(getWindow, 'job:status-changed', updated);
      sendToRenderer(getWindow, 'job:error', { jobId: job.id, error: errorMsg });
      notifyJobError(job.id, project.name, job.title || job.prompt, errorMsg, getWindow);
    }
  });

  session.start();
  return session;
}

function getPromptConfig(promptId: string, projectId?: string): PromptConfig {
  if (projectId) {
    const project = getProjects().find(p => p.id === projectId);
    const projectConfig = project?.promptConfigs?.[promptId];
    if (projectConfig) return projectConfig;
  }
  const settings = getSettings();
  return settings.promptConfigs[promptId] ?? DEFAULT_PROMPT_CONFIGS[promptId as keyof typeof DEFAULT_PROMPT_CONFIGS];
}

function buildPromptText(config: PromptConfig, extra?: string): string {
  return config.prompt + (config.suffix || '') + (extra || '');
}

/**
 * Run a one-shot SDK query with structured JSON output.
 * Returns the parsed structured_output from the result message.
 */
async function runClaudeStructured<T>(
  projectPath: string,
  prompt: string,
  schema: Record<string, unknown>,
  options?: { model?: string; effort?: string },
): Promise<T | null> {
  const env = { ...process.env };
  delete env.CLAUDECODE;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sdkOptions: Record<string, any> = withProjectScopedClaudeCodeOptions({
    cwd: projectPath,
    env,
    permissionMode: 'plan',
    settingSources: ['user', 'project'],
    outputFormat: { type: 'json_schema', schema },
  });


  sdkOptions.model = options?.model || 'haiku';
  sdkOptions.effort = options?.effort || 'low';

  for await (const msg of sdkQuery({ prompt, options: sdkOptions })) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const m = msg as any;
    if (m.type === 'result') {
      if (m.subtype === 'success') {
        if (m.structured_output != null) {
          return m.structured_output as T;
        }
        // Fallback: try parsing the text result as JSON
        const text = (m.result as string)?.trim();
        if (text) {
          try { return JSON.parse(text) as T; } catch { /* not JSON */ }
        }
        return null;
      } else if (m.subtype?.startsWith('error')) {
        throw new Error(`Claude query failed: ${m.result || m.subtype}`);
      }
    }
  }
  return null;
}

// --- Structured output schemas ---

const COMMIT_MESSAGE_SCHEMA = {
  type: 'object',
  properties: {
    message: { type: 'string', description: 'The generated commit message following the rules from the prompt' },
  },
  required: ['message'],
  additionalProperties: false,
} as const;

async function runClaudeEditTask(
  projectPath: string,
  prompt: string,
  options?: {
    model?: string;
    effort?: string;
    permissionMode?: PermissionMode;
  },
): Promise<string> {
  const env = { ...process.env };
  delete env.CLAUDECODE;

  const mode: PermissionMode = options?.permissionMode ?? 'auto';
  const bypassPermissions = mode === 'bypassPermissions';
  const sdkMode =
    bypassPermissions
      ? 'bypassPermissions'
      : mode === 'acceptEdits'
        ? 'acceptEdits'
        : mode === 'dontAsk'
          ? 'dontAsk'
          : mode === 'auto'
            ? 'auto'
            : 'default';

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sdkOptions: Record<string, any> = withProjectScopedClaudeCodeOptions({
    cwd: projectPath,
    env,
    permissionMode: sdkMode,
    allowDangerouslySkipPermissions: bypassPermissions,
    settingSources: ['user', 'project'],
  });


  if (options?.model) {
    sdkOptions.model = options.model;
  }
  if (options?.effort) {
    sdkOptions.effort = options.effort;
  }

  let result = '';
  for await (const msg of sdkQuery({ prompt, options: sdkOptions })) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const m = msg as any;
    if (m.type === 'result' && m.subtype === 'success') {
      result = (m.result as string) || '';
    } else if (m.type === 'result' && m.subtype?.startsWith('error')) {
      throw new Error(`Claude query failed: ${m.result || m.subtype}`);
    }
  }
  return result.trim();
}

/**
 * Synchronous rollback used by jobs:delete with rollback.
 * Uses model-assisted rollback via step snapshots.
 * For the visible (monitored) rollback flow, see jobs:reject-job handler.
 */
async function rollbackJobToSnapshot(
  job: Job,
  project: Project,
  targetIndex: number,
  allJobs: Job[],
): Promise<void> {
  const stepSnapshots = job.stepSnapshots || [];

  if (stepSnapshots.length === 0) {
    return; // nothing to roll back
  }

  // Guard: refuse if another job on the same project is currently running
  const runningOnSameProject = allJobs.some(
    j => j.id !== job.id && j.projectId === job.projectId && (j.status === 'running' || j.status === 'waiting-input')
  );
  if (runningOnSameProject) {
    throw new Error('Cannot roll back while another job on this project is running');
  }

  const targetLabel = targetIndex === 0 ? 'Original' : getStepLabel(targetIndex);
  const rollbackPath = resolveJobPath(job, project);
  await rollbackWithModel(job, rollbackPath, targetIndex, targetLabel);
}

async function rollbackWithModel(job: Job, projectPath: string, targetIndex: number, targetLabel: string): Promise<void> {
  const rollbackPlan = buildRollbackTargets(
    job,
    targetIndex,
    await readCurrentStates(
      projectPath,
      Array.from(
        new Set(
          (job.stepSnapshots || [])
            .filter((step) => step.order >= targetIndex)
            .flatMap((step) => step.files.map((file) => file.path)),
        ),
      ),
    ),
  );

  if (!rollbackPlan) {
    throw new Error('No stored step snapshots are available for rollback');
  }
  if (rollbackPlan.unsupportedBinary.length > 0) {
    throw new Error(
      `Rollback requires manual handling for binary files: ${rollbackPlan.unsupportedBinary.join(', ')}`,
    );
  }
  if (rollbackPlan.targets.length === 0) {
    return;
  }

  const config = getPromptConfig('rollback');
  const prompt = buildPromptText(config, `\n\n${serializeRollbackContext(rollbackPlan.targets, targetLabel)}`);

  const settings = getSettings();
  const project = getProjects().find(p => p.id === job.projectId);
  await runClaudeEditTask(projectPath, prompt, {
    model: config.model,
    effort: config.effort,
    permissionMode: project?.permissionMode ?? settings.permissionMode,
  });
  const valid = await validateRollbackTargets(projectPath, rollbackPlan.targets);
  if (!valid) {
    throw new Error('Rollback output did not match the requested target state');
  }
}

function enqueueTitleGeneration(
  jobId: string,
  prompt: string,
  getWindow: WindowGetter,
  followUpIndex?: number,
  context?: string
) {
  const config = getPromptConfig('title');
  let titlePrompt = buildPromptText(config, '\n\n');
  if (context) {
    titlePrompt += `Context: ${context}\n\n`;
  }
  titlePrompt += `Task: ${prompt}`;

  titleGenerationQueue.enqueue({
    jobId,
    followUpIndex,
    prompt: titlePrompt,
    model: config.model,
    effort: config.effort,
    onSuccess: async (title) => {
      const current = getJob(jobId);
      if (!current) return;

      if (followUpIndex !== undefined) {
        const followUps = [...(current.followUps || [])];
        if (!followUps[followUpIndex]) return;
        followUps[followUpIndex] = { ...followUps[followUpIndex], title };
        const updated = updateJob(jobId, { followUps });
        if (updated) sendToRenderer(getWindow, 'job:status-changed', updated);
        return;
      }

      const updated = updateJob(jobId, { title });
      if (updated) sendToRenderer(getWindow, 'job:status-changed', updated);
    },
    onError: async (err) => {
      console.error('[enqueueTitleGeneration] Failed:', err);
    },
  });
}

function registerDemoHandlers(getWindow: WindowGetter): void {
  // Data handlers
  ipcMain.handle('cli:check-health', () => ({ installed: true, authenticated: true, version: '1.0.0 (demo)' }));
  ipcMain.handle('providers:check-health', () => ({
    claude: { installed: true, authenticated: true, version: '1.0.0 (demo)' },
    cursor: { installed: true, authenticated: null, version: '0.50.0' },
    codex: { installed: false, authenticated: false },
    antigravity: { installed: true, authenticated: true, version: '1.0.0 (demo)' },
  }));
  ipcMain.handle('projects:list', () => getDemoProjects());
  ipcMain.handle('jobs:list', () => getDemoJobs());
  ipcMain.handle('settings:get', () => getDemoSettings());
  ipcMain.handle('theme:get-actual', () => (nativeTheme.shouldUseDarkColors ? 'dark' : 'light'));
  ipcMain.handle('git:branches-status', (_event, projectId: string) => getDemoBranchStatuses(projectId));

  // Fake PTY: canned welcome after create, echo input so typing is visible (no real shell)
  ipcMain.handle(
    'terminal:create',
    (_event, { terminalId }: { projectId: string | null; terminalId: string }) => {
      const welcome = getDemoTerminalWelcome(terminalId);
      setImmediate(() => {
        sendToRenderer(getWindow, 'terminal:data', { terminalId, data: welcome });
      });
    },
  );
  ipcMain.handle(
    'terminal:write',
    (_event, { terminalId, data }: { terminalId: string; data: string }) => {
      sendToRenderer(getWindow, 'terminal:data', { terminalId, data });
    },
  );
  ipcMain.handle('terminal:resize', () => null);
  ipcMain.handle('terminal:kill', () => null);
  ipcMain.handle('terminal:kill-project', () => null);

  ipcMain.handle('models:list', () => CLAUDE_MODELS_FALLBACK);

  // Mutation channels — all no-ops
  const noOpChannels = [
    'projects:add', 'projects:rename', 'projects:remove', 'projects:reorder',
    'projects:set-default-branch', 'projects:set-color', 'projects:set-prompt-config', 'projects:set-permission-mode', 'projects:open-folder', 'projects:open-in-editor',
    'prompt:import-file',
    'git:list-branches', 'git:push', 'git:delete-branch', 'git:create-branch', 'git:commit', 'git:generate-commit-message', 'git:log',
    'git:list-changed-files', 'git:diff-file', 'git:discard-file', 'git:discard-all', 'git:unpushed-commits',
    'files:list',
    'jobs:create', 'jobs:clear-dependency', 'jobs:cancel', 'jobs:delete', 'jobs:archive', 'jobs:unarchive', 'jobs:pause', 'jobs:resume', 'jobs:retry', 'jobs:respond', 'jobs:steer',
    'jobs:accept-plan', 'jobs:edit-plan', 'jobs:follow-up', 'jobs:get-diff', 'jobs:reject-job',
    'jobs:rewind-preview', 'jobs:rewind-files', 'jobs:rewind-messages',
    'images:save',
    'claudemd:read', 'claudemd:init', 'claudemd:write',
    'cli:start-login', 'cli:login-write', 'cli:login-kill',
    'shell:open-external',
    'settings:update',
    'skills:list',
    'account:info',
  ];
  for (const channel of noOpChannels) {
    ipcMain.handle(channel, () => null);
  }

  console.log('[Demo Mode] Registered demo IPC handlers — mutations are no-ops except fake terminals');
}

/**
 * Transient in-memory cache for image base64 data.
 * Images are stored here on job creation / follow-up / steer / etc.,
 * then consumed by startClaudeSession and cleared to free memory.
 */
const pendingImages = new Map<string, JobImage[]>();

/**
 * Tracks in-flight model-assisted rollback sessions.
 * Stored when a rollback session is started, consumed by the session close handler.
 */
interface PendingRollback {
  targetIndex: number;
  targets: RollbackFileTarget[];
  isFullRejection: boolean;
  stepSnapshots: JobStepSnapshot[];
  followUps?: FollowUp[];
  originalSessionId?: string;
}
const pendingRollbacks = new Map<string, PendingRollback>();

export function registerIpcHandlers(getWindow: WindowGetter): void {
  // Auto-archive & auto-delete: run once on startup, then every 60 minutes
  runAutoArchive(getWindow);
  runAutoDelete(getWindow);
  setInterval(() => { runAutoArchive(getWindow); runAutoDelete(getWindow); }, 60 * 60 * 1000);

  // Manual sync trigger from settings UI
  ipcMain.handle('jobs:run-auto-cleanup', () => {
    const archived = runAutoArchive(getWindow);
    const deleted = runAutoDelete(getWindow);
    return { archived, deleted };
  });

  // Caveman mode disabled — always uninstall the skill on startup.
  syncCavemanSkill(false);

  // App version — always available
  ipcMain.handle('app:get-version', () => app.getVersion());
  ipcMain.handle('app:is-demo-mode', () => isDemoMode());
  ipcMain.handle('app:get-locale', () => app.getLocale());

  // Release notes — check if version changed and fetch from GitHub
  ipcMain.handle('release-notes:check', async () => {
    const version = app.getVersion();
    const demo = isDemoMode();

    if (!demo) {
      const settings = getSettings();
      const lastSeen = settings.lastSeenVersion ?? '0.0.0';

      if (lastSeen === version) {
        return { show: false, version, content: '' };
      }

      // First install — silently update without showing
      if (lastSeen === '0.0.0') {
        updateSettings({ lastSeenVersion: version });
        return { show: false, version, content: '' };
      }
    }

    // Fetch release notes from GitHub (demo: latest release, normal: current version tag)
    try {
      const url = demo
        ? 'https://api.github.com/repos/SignorCrypto/agents-kb/releases/latest'
        : `https://api.github.com/repos/SignorCrypto/agents-kb/releases/tags/v${version}`;
      const res = await net.fetch(url, {
        headers: { Accept: 'application/vnd.github.v3+json', 'User-Agent': 'Agents-KB' },
      });
      if (!res.ok) throw new Error(`GitHub API ${res.status}`);
      const data = (await res.json()) as { tag_name?: string; body?: string };
      const releaseVersion = demo ? (data.tag_name?.replace(/^v/, '') ?? version) : version;
      if (!demo) updateSettings({ lastSeenVersion: version });
      return { show: true, version: releaseVersion, content: data.body ?? '' };
    } catch {
      // Network error — still show with empty content (renderer has fallback)
      if (!demo) updateSettings({ lastSeenVersion: version });
      return { show: true, version, content: '' };
    }
  });

  // --- Demo mode: register lightweight canned-data handlers and skip real registration ---
  if (isDemoMode()) {
    registerDemoHandlers(getWindow);
    return;
  }

  const batchedSender = new BatchedSender(getWindow);
  batchedSender.start();

  // === Projects ===
  ipcMain.handle('projects:list', async () => {
    const projects = getProjects();
    let changed = false;
    for (const project of projects) {
      const currentIsGit = await isGitRepoRoot(project.path);
      if (project.isGitRepo !== currentIsGit) {
        project.isGitRepo = currentIsGit;
        changed = true;
      }

      // Sync worktrees: prune missing ones, discover new ones
      if (currentIsGit && project.worktrees?.length) {
        await pruneWorktrees(project.path);
        const gitWts = await listWorktrees(project.path);
        const gitPaths = new Set(gitWts.map(g => g.path));
        const before = project.worktrees.length;
        project.worktrees = project.worktrees.filter(w => gitPaths.has(w.path));
        if (project.worktrees.length === 0) delete project.worktrees;
        if ((project.worktrees?.length ?? 0) !== before) changed = true;
      }
    }
    if (changed) {
      updateProjects(projects);
    }
    return projects;
  });

  ipcMain.handle('projects:refresh-git-status', async (_event, projectId: string) => {
    const projects = getProjects();
    const project = projects.find(p => p.id === projectId);
    if (!project) return null;
    const currentIsGit = await isGitRepoRoot(project.path);
    if (project.isGitRepo !== currentIsGit) {
      project.isGitRepo = currentIsGit;
      updateProjects(projects);
    }
    return project;
  });

  ipcMain.handle('projects:add', async () => {
    const win = getWindow();
    if (!win) return null;

    const result = await dialog.showOpenDialog(win, {
      properties: ['openDirectory'],
      title: 'Select Project Folder',
    });

    if (result.canceled || result.filePaths.length === 0) return null;

    const folderPath = result.filePaths[0];
    const isGitRepo = await isGitRepoRoot(folderPath);
    const usedColors = new Set(getProjects().map(p => p.color).filter(Boolean));
    const nextColor = PROJECT_COLORS.slice(1).find(c => !usedColors.has(c.id)); // skip slate (index 0)
    const project: Project = {
      id: uuidv4(),
      name: path.basename(folderPath),
      path: folderPath,
      addedAt: new Date().toISOString(),
      isGitRepo,
      ...(nextColor ? { color: nextColor.id } : {}),
    };

    addProject(project);
    return project;
  });

  ipcMain.handle('projects:rename', (_event, id: string, name: string) => {
    return renameProject(id, name);
  });

  ipcMain.handle('projects:remove', async (_event, id: string) => {
    const project = getProjects().find(p => p.id === id);
    const jobs = getJobs().filter(j => j.projectId === id);
    for (const job of jobs) {
      sessionManager.kill(job.id);
    }
    terminalManagerInstance.killByProject(id);

    // Remove all worktrees from disk before removing the project
    if (project?.worktrees?.length) {
      for (const wt of project.worktrees) {
        await removeWorktree(project.path, wt.path).catch(() => { });
      }
    }

    removeProject(id);
  });

  ipcMain.handle('projects:reorder', (_event, orderedIds: string[]) => {
    return reorderProjects(orderedIds);
  });

  ipcMain.handle('projects:set-default-branch', (_event, id: string, branch: string | null) => {
    return setProjectDefaultBranch(id, branch);
  });

  ipcMain.handle('projects:set-color', (_event, id: string, color: string | null) => {
    return setProjectColor(id, color);
  });

  ipcMain.handle('projects:set-prompt-config', (_event, id: string, promptId: string, config: PromptConfig | null) => {
    return setProjectPromptConfig(id, promptId, config);
  });

  ipcMain.handle('projects:set-permission-mode', (_event, id: string, mode: PermissionMode | null) => {
    return setProjectPermissionMode(id, mode);
  });

  ipcMain.handle('prompt:import-file', async () => {
    const win = BrowserWindow.getFocusedWindow();
    if (!win) return null;
    const result = await dialog.showOpenDialog(win, {
      title: 'Import Prompt File',
      filters: [
        { name: 'Text Files', extensions: ['md', 'txt', 'text'] },
        { name: 'All Files', extensions: ['*'] },
      ],
      properties: ['openFile'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const content = fs.readFileSync(result.filePaths[0], 'utf-8');
    if (content.length > 100 * 1024) return content.slice(0, 100 * 1024);
    return content;
  });

  ipcMain.handle('projects:open-folder', async (_event, projectId: string, worktreeId?: string) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) return { success: false, error: 'Project not found' };
    const folderPath = resolveWorktreePath(project, worktreeId);
    const error = await shell.openPath(folderPath);
    return error ? { success: false, error } : { success: true };
  });

  ipcMain.handle('projects:open-in-editor', async (_event, projectId: string, branch?: string, worktreeId?: string) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) return { success: false, error: 'Project not found' };
    const editorPath = resolveWorktreePath(project, worktreeId);
    let skippedBranchCheckout = false;

    const openFolder = async () => {
      const error = await shell.openPath(editorPath);
      return error
        ? { success: false, error }
        : { success: true, editor: 'finder' };
    };

    // Check git status — isGitRepo may be undefined for older projects
    const isGit = project.isGitRepo ?? await isGitRepoRoot(project.path);

    // Non-git projects: open folder in file manager
    if (!isGit) {
      return openFolder();
    }

    // Checkout branch if specified (skip for worktree — already on the right branch)
    if (branch && !worktreeId) {
      try {
        await checkoutBranch(project.path, branch);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to checkout branch';
        if (message.includes('Working tree is dirty')) {
          skippedBranchCheckout = true;
        } else {
          return { success: false, error: message };
        }
      }
    }

    // Git repos: open in preferred editor
    const settings = getSettings();
    const preferred = settings.preferredEditor ?? 'auto';
    const { existsSync } = await import('fs');

    const tryEditor = async (editor: typeof EDITORS[number]): Promise<boolean> => {
      // 1) Prefer the editor CLI from PATH for cross-platform installs.
      if (await launchDetached(editor.cli, [editorPath])) {
        await activateApp(editor.appName);
        return true;
      }

      // 2) macOS: use the bundled CLI script inside the .app when available.
      if (process.platform === 'darwin' && existsSync(editor.appBin)) {
        if (await launchDetached(editor.appBin, [editorPath])) {
          await activateApp(editor.appName);
          return true;
        }
      }

      // 3) macOS fallback: ask Launch Services to open the folder in the app.
      if (process.platform === 'darwin') {
        if (await launchDetached('open', ['-a', editor.appName, editorPath])) {
          await activateApp(editor.appName);
          return true;
        }
      }

      return false;
    };

    const order: typeof EDITORS[number][] =
      preferred === 'cursor' ? [EDITORS[0]] :
        preferred === 'vscode' ? [EDITORS[1]] :
          EDITORS; // auto: try cursor first, then vscode

    for (const editor of order) {
      if (await tryEditor(editor)) {
        if (skippedBranchCheckout) {
          console.warn(`[open-in-editor] Opened ${editorPath} without switching to branch "${branch}" because the working tree is dirty.`);
        }
        return { success: true, editor: editor.key };
      }
    }

    // No editor found — open folder
    const result = await openFolder();
    if (result.success && skippedBranchCheckout) {
      console.warn(`[open-in-editor] Opened folder ${editorPath} without switching to branch "${branch}" because the working tree is dirty.`);
    }
    return result;
  });

  /* ─── Detect Installed Editors ─── */

  ipcMain.handle('editors:detect-installed', async () => {
    const { execFile } = await import('child_process');
    const { promisify } = await import('util');
    const { existsSync } = await import('fs');
    const execFileAsync = promisify(execFile);

    const whichCmd = process.platform === 'win32' ? 'where' : 'which';

    const isInstalled = async (editor: typeof EDITORS[number]): Promise<boolean> => {
      // 1) Check CLI on PATH
      try {
        await execFileAsync(whichCmd, [editor.cli], { timeout: 5_000 });
        return true;
      } catch { /* not on PATH */ }

      // 2) macOS: check app bundle binary
      if (process.platform === 'darwin' && existsSync(editor.appBin)) {
        return true;
      }

      // 3) macOS: check .app exists via mdfind (Spotlight)
      if (process.platform === 'darwin') {
        try {
          const { stdout } = await execFileAsync('mdfind', [
            `kMDItemFSName == "${editor.appName}.app" && kMDItemContentType == "com.apple.application-bundle"`,
          ], { timeout: 5_000 });
          if (stdout.trim().length > 0) return true;
        } catch { /* mdfind failed */ }
      }

      return false;
    };

    const results = await Promise.all(EDITORS.map(async (e) => [e.key, await isInstalled(e)] as const));
    return Object.fromEntries(results) as Record<string, boolean>;
  });

  /* ─── Open a specific file in the preferred editor ─── */

  ipcMain.handle('files:open-in-editor', async (_event, projectId: string, filePath: string) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) return { success: false, error: 'Project not found' };

    const { existsSync } = await import('fs');

    // Resolve the full file path (handle relative paths)
    const fullFilePath = path.isAbsolute(filePath)
      ? filePath
      : path.join(project.path, filePath);

    const settings = getSettings();
    const preferred = settings.preferredEditor ?? 'auto';

    const tryEditorWithFile = async (editor: typeof EDITORS[number]): Promise<boolean> => {
      // Editor CLIs accept: <cli> <project-folder> <file-path>
      // This opens the project and focuses the specific file tab
      const args = [project.path, fullFilePath];

      // 1) CLI on PATH
      if (await launchDetached(editor.cli, args)) {
        await activateApp(editor.appName);
        return true;
      }

      // 2) macOS: bundled CLI inside .app
      if (process.platform === 'darwin' && existsSync(editor.appBin)) {
        if (await launchDetached(editor.appBin, args)) {
          await activateApp(editor.appName);
          return true;
        }
      }

      // 3) macOS fallback: Launch Services (can only open folder, not specific file)
      if (process.platform === 'darwin') {
        if (await launchDetached('open', ['-a', editor.appName, fullFilePath])) {
          await activateApp(editor.appName);
          return true;
        }
      }

      return false;
    };

    const order: typeof EDITORS[number][] =
      preferred === 'cursor' ? [EDITORS[0]] :
        preferred === 'vscode' ? [EDITORS[1]] :
          EDITORS; // auto: try cursor first, then vscode

    for (const editor of order) {
      if (await tryEditorWithFile(editor)) {
        return { success: true, editor: editor.key };
      }
    }

    // No editor found — open with OS default
    const error = await shell.openPath(fullFilePath);
    return error
      ? { success: false, error }
      : { success: true, editor: 'default' };
  });

  ipcMain.handle('git:list-branches', async (_event, projectId: string, options?: { includeRemote?: boolean }) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) return null;
    const result = await listBranches(project.path, options);
    if (!result) return null;
    // Annotate branches that have an existing worktree
    const worktreeMap = new Map<string, string>();
    if (project.worktrees?.length) {
      for (const wt of project.worktrees) {
        worktreeMap.set(wt.branch, wt.id);
      }
    }
    return {
      ...result,
      worktreeBranches: Object.fromEntries(worktreeMap),
    };
  });

  ipcMain.handle('git:checkout', async (_event, projectId: string, branch: string) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) return { success: false, error: 'Project not found' };
    try {
      await checkoutBranch(project.path, branch);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Checkout failed' };
    }
  });

  ipcMain.handle('git:branches-status', async (_event, projectId: string) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) return null;
    const mainStatus = await getBranchesStatus(project.path);
    // Also get status for each worktree
    if (project.worktrees?.length && mainStatus) {
      for (const wt of project.worktrees) {
        const wtStatus = await getBranchesStatus(wt.path);
        if (wtStatus) {
          // Add worktree statuses tagged with worktreeId
          for (const bs of wtStatus) {
            if (bs.isCurrent) {
              mainStatus.push({ ...bs, worktreeId: wt.id } as any);
            }
          }
        }
      }
    }
    return mainStatus;
  });

  ipcMain.handle('git:push', (_event, projectId: string, branch: string) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) return { success: false, error: 'Project not found' };
    return gitPush(project.path, branch);
  });

  ipcMain.handle('git:delete-branch', (_event, projectId: string, branch: string) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) return { success: false, error: 'Project not found' };
    return gitDeleteBranch(project.path, branch);
  });

  ipcMain.handle('git:create-branch', (_event, projectId: string, newBranch: string, baseBranch: string) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) return { success: false, error: 'Project not found' };
    return createBranch(project.path, newBranch, baseBranch);
  });

  ipcMain.handle('git:commit', async (_event, projectId: string, message: string, branch?: string, files?: string[], worktreeId?: string) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) return { success: false, error: 'Project not found' };
    const commitPath = resolveWorktreePath(project, worktreeId);
    try {
      const targetBranch = await resolveCommitBranch(project, branch);
      if (files && files.length > 0) {
        await gitStageFiles(commitPath, files);
      } else {
        await gitStageAll(commitPath);
      }
      const sha = await gitCommit(commitPath, message);
      const settings = getSettings();
      let deletedJobIds: string[] = [];
      let archivedJobIds: string[] = [];
      let warning: string | undefined;

      if (targetBranch && settings.completedJobAction === 'delete') {
        try {
          deletedJobIds = await cleanupCompletedJobsForBranch(project, targetBranch);
        } catch (cleanupError: unknown) {
          warning = cleanupError instanceof Error
            ? cleanupError.message
            : 'Completed jobs were not cleared after commit.';
        }
      } else if (targetBranch && settings.completedJobAction === 'archive') {
        try {
          archivedJobIds = archiveCompletedJobsForBranch(project, targetBranch);
        } catch (cleanupError: unknown) {
          warning = cleanupError instanceof Error
            ? cleanupError.message
            : 'Completed jobs were not archived after commit.';
        }
      }

      return { success: true, sha, deletedJobIds, archivedJobIds, warning };
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('git:generate-commit-message', async (_event, projectId: string, _branch?: string, worktreeId?: string) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) throw new Error('Project not found');
    const msgPath = resolveWorktreePath(project, worktreeId);
    const config = getPromptConfig('commit', projectId);
    const prompt = buildPromptText(config);
    const result = await runClaudeStructured<{ message: string }>(
      msgPath, prompt, COMMIT_MESSAGE_SCHEMA,
      { model: config.model, effort: config.effort },
    );
    return result?.message?.trim() || 'chore: update project';
  });

  ipcMain.handle('git:list-changed-files', async (_event, projectId: string, worktreeId?: string) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) return [];
    return listChangedFilesDetailed(resolveWorktreePath(project, worktreeId));
  });

  ipcMain.handle('git:diff-file', async (_event, projectId: string, filePath: string, isUntracked: boolean, worktreeId?: string) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) return '';
    return getFileDiff(resolveWorktreePath(project, worktreeId), filePath, isUntracked);
  });

  ipcMain.handle('git:discard-file', async (_event, projectId: string, filePath: string, isUntracked: boolean, worktreeId?: string) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) return { success: false, error: 'Project not found' };
    return gitDiscardFile(resolveWorktreePath(project, worktreeId), filePath, isUntracked);
  });

  ipcMain.handle('git:discard-all', async (_event, projectId: string, worktreeId?: string) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) return { success: false, error: 'Project not found' };
    return gitDiscardAllChanges(resolveWorktreePath(project, worktreeId));
  });

  ipcMain.handle('git:unpushed-commits', async (_event, projectId: string, branch: string, worktreeId?: string) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) return [];
    return getUnpushedCommits(resolveWorktreePath(project, worktreeId), branch);
  });

  // === Worktrees ===

  ipcMain.handle('worktree:list', async (_event, projectId: string) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) return [];
    return listWorktrees(project.path);
  });

  ipcMain.handle('worktree:create', async (_event, projectId: string, branch: string, createNewBranch?: boolean, baseBranch?: string, reuseWorktreePath?: string) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) return { success: false, error: 'Project not found' };

    // If requested, create the branch first
    if (createNewBranch && baseBranch) {
      const branchResult = await createBranch(project.path, branch, baseBranch);
      if (!branchResult.success) {
        return { success: false, error: branchResult.error || 'Failed to create branch' };
      }
    }

    let worktreePath: string;

    if (reuseWorktreePath) {
      // Reuse an existing orphan worktree folder: checkout the desired branch in it
      worktreePath = reuseWorktreePath;
      const coResult = await checkoutBranchInWorktree(worktreePath, branch);
      if (!coResult.success) {
        return { success: false, error: coResult.error };
      }
    } else {
      // Compute worktree path: <parent>/<project-name>-worktrees/<sanitized-branch>/
      const sanitizedBranch = branch.replace(/\//g, '-').replace(/[^a-zA-Z0-9_.-]/g, '_');
      const worktreesDir = path.join(path.dirname(project.path), `${path.basename(project.path)}-worktrees`);
      worktreePath = path.join(worktreesDir, sanitizedBranch);

      const result = await addWorktree(project.path, worktreePath, branch);
      if (!result.success) {
        return { success: false, error: result.error };
      }
    }

    const worktree: Worktree = {
      id: uuidv4(),
      projectId,
      path: worktreePath,
      branch,
      createdAt: new Date().toISOString(),
    };

    const updated = addWorktreeToProject(projectId, worktree);
    if (updated) {
      sendToRenderer(getWindow, 'project:updated', updated);
    }

    return { success: true, worktree };
  });

  ipcMain.handle('worktree:remove', async (_event, projectId: string, worktreeId: string, deleteBranch?: boolean, deleteFolder?: boolean) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) return { success: false, error: 'Project not found' };

    const wt = project.worktrees?.find(w => w.id === worktreeId);
    if (!wt) return { success: false, error: 'Worktree not found' };

    if (deleteFolder) {
      // Hard remove: delete the folder on disk via git worktree remove --force
      const result = await removeWorktree(project.path, wt.path);

      if (!result.success) {
        await pruneWorktrees(project.path);
        const gitWorktrees = await listWorktrees(project.path);
        if (gitWorktrees.some(g => g.path === wt.path)) {
          return { success: false, error: result.error };
        }
      }

      if (deleteBranch) {
        await gitDeleteBranch(project.path, wt.branch).catch(() => { });
      }
    }
    // Soft remove (deleteFolder=false): keep the folder and git worktree on disk,
    // just remove from app tracking. The folder can be reused later.

    const updated = removeWorktreeFromProject(projectId, worktreeId);
    if (updated) {
      sendToRenderer(getWindow, 'project:updated', updated);
    }

    // Delete orphan jobs associated with this worktree
    deleteJobsByWorktree(worktreeId, getWindow);

    return { success: true };
  });

  ipcMain.handle('worktree:sync', async (_event, projectId: string) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) return [];

    await pruneWorktrees(project.path);
    const gitWorktrees = await listWorktrees(project.path);
    const existing = project.worktrees || [];
    const existingPaths = new Set(existing.map(w => w.path));

    const synced: Worktree[] = [...existing];

    // Add newly discovered worktrees (skip the main worktree which is project.path)
    for (const gw of gitWorktrees) {
      if (gw.path === project.path || gw.bare) continue;
      if (!existingPaths.has(gw.path)) {
        synced.push({
          id: uuidv4(),
          projectId,
          path: gw.path,
          branch: gw.branch,
          createdAt: new Date().toISOString(),
        });
      }
    }

    // Remove worktrees that no longer exist in git
    const gitPaths = new Set(gitWorktrees.map(g => g.path));
    const filtered = synced.filter(w => gitPaths.has(w.path));

    // Persist
    const projects = getProjects();
    const p = projects.find(pp => pp.id === projectId);
    if (p) {
      p.worktrees = filtered.length > 0 ? filtered : undefined;
      updateProjects(projects);
      sendToRenderer(getWindow, 'project:updated', p);
    }

    return filtered;
  });

  ipcMain.handle('worktree:list-orphans', async (_event, projectId: string) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) return [];

    await pruneWorktrees(project.path);
    const gitWorktrees = await listWorktrees(project.path);
    const trackedPaths = new Set((project.worktrees || []).map(w => w.path));

    // Orphans = git worktrees on disk but not tracked by the app
    return gitWorktrees
      .filter(gw => gw.path !== project.path && !gw.bare && !trackedPaths.has(gw.path))
      .map(gw => ({ path: gw.path, branch: gw.branch }));
  });

  ipcMain.handle('worktree:merge', async (_event, projectId: string, worktreeId: string, targetBranch: string, deleteAfterMerge: boolean) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) return { success: false, error: 'Project not found' };

    const wt = project.worktrees?.find(w => w.id === worktreeId);
    if (!wt) return { success: false, error: 'Worktree not found' };

    // Check if worktree has dirty files
    try {
      const files = await listChangedFilesDetailed(wt.path);
      if (files.length > 0) {
        return { success: false, error: 'Worktree has uncommitted changes. Commit or discard them first.' };
      }
    } catch {
      // ignore — proceed with merge attempt
    }

    // Merge the worktree branch into target
    const mergeResult = await gitMergeBranch(project.path, wt.branch, targetBranch);
    if (!mergeResult.success) {
      return { success: false, error: mergeResult.error };
    }

    if (deleteAfterMerge) {
      // Remove the worktree
      await removeWorktree(project.path, wt.path).catch(() => { });

      // Delete the branch (it's been merged)
      await gitDeleteBranch(project.path, wt.branch).catch(() => { });

      // Update store
      const updated = removeWorktreeFromProject(projectId, worktreeId);
      if (updated) {
        sendToRenderer(getWindow, 'project:updated', updated);
      }

      // Delete orphan jobs associated with this worktree
      deleteJobsByWorktree(worktreeId, getWindow);
    }

    return { success: true };
  });

  // === Files ===
  const fileCache = new Map<string, { files: string[]; timestamp: number }>();
  const FILE_CACHE_TTL = 30_000;

  ipcMain.handle('files:list', async (_event, projectId: string, worktreeId?: string) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) return [];

    const cacheKey = worktreeId ? `${projectId}:${worktreeId}` : projectId;
    const cached = fileCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < FILE_CACHE_TTL) {
      return cached.files;
    }

    const filesPath = resolveWorktreePath(project, worktreeId);
    const files = await listProjectFiles(filesPath, project.isGitRepo !== false);
    fileCache.set(cacheKey, { files, timestamp: Date.now() });
    return files;
  });

  // === Jobs ===
  ipcMain.handle('jobs:list', () => {
    return getJobs();
  });

  ipcMain.handle('jobs:update-drafts', (_event, jobId: string, patch: Partial<JobDetailDrafts>, version: number) => {
    const job = getJob(jobId);
    if (!job) return undefined;
    const currentVersion = job.jobDetailDraftVersion || 0;

    if (version < currentVersion) {
      return job;
    }

    const updated = updateJob(jobId, {
      jobDetailDrafts: mergeJobDetailDrafts(job.jobDetailDrafts, patch),
      jobDetailDraftVersion: version,
    });

    if (updated) {
      sendToRenderer(getWindow, 'job:status-changed', updated);
    }

    return updated;
  });

  ipcMain.handle(
    'jobs:create',
    async (
      _event,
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
    ) => {
      const now = new Date().toISOString();

      // Strip base64 data for persistence — keep only metadata
      const persistImages = images?.length
        ? images.map(({ name, mediaType }) => ({ name, mediaType }))
        : undefined;

      const jobId = uuidv4();
      const gate: JobDependencyGate = dependencyGate ?? 'completed';
      const hasDependency = Boolean(dependsOnJobId?.trim());

      if (hasDependency) {
        assertValidJobDependency(jobId, dependsOnJobId!, projectId);
      }

      const job: Job = {
        id: jobId,
        projectId,
        prompt,
        column: skipPlanning ? 'development' : 'planning',
        status: hasDependency ? 'blocked' : 'running',
        createdAt: now,
        ...(!hasDependency && skipPlanning
          ? { developmentStartedAt: now, skipPlanning: true }
          : !hasDependency
            ? { planningStartedAt: now }
            : skipPlanning
              ? { skipPlanning: true }
              : {}),
        ...(hasDependency
          ? { dependsOnJobId: dependsOnJobId!, dependencyGate: gate }
          : {}),
        ...(persistImages ? { images: persistImages } : {}),
        ...(branch ? { branch } : {}),
        ...(provider ? { provider } : {}),
        ...(model ? { model } : {}),
        ...(thinkingMode ? { thinkingMode } : {}),
        ...(effort ? { effort } : {}),
        ...(cursorModel ? { cursorModel } : {}),
        ...(codexModel ? { codexModel } : {}),
        ...(antigravityModel ? { antigravityModel } : {}),
        ...(worktreeId ? { worktreeId } : {}),
        ...(sourceIssue ? { sourceIssue } : {}),
        outputLog: [],
        rawMessages: [],
      };

      // Cache full image data (with base64) for the session
      if (images?.length) {
        pendingImages.set(job.id, images);
      }

      if (!hasDependency && skipPlanning) {
        stepHistoryTracker.startStep(job.id, getStepLabel(0), 0);
      }

      saveJob(job);

      // Generate title (non-blocking)
      const titleProject = getProjects().find(p => p.id === projectId);
      if (titleProject) {
        enqueueTitleGeneration(job.id, prompt, getWindow);
      }

      if (hasDependency) {
        const pred = getJob(dependsOnJobId!);
        const predLabel = (pred?.title || pred?.prompt || dependsOnJobId!).slice(0, 120);
        appendOutput(job.id, {
          timestamp: now,
          type: 'system',
          content: `--- Waiting for predecessor job (${gate}): ${predLabel} ---`,
        });
        await tryUnblockDependentJobs(dependsOnJobId!, getWindow, batchedSender);
      } else {
        await startClaudeSession(job, getWindow, batchedSender, skipPlanning ? 'dev' : 'plan');
      }

      return getJob(job.id) || job;
    },
  );

  ipcMain.handle('jobs:clear-dependency', async (_event, jobId: string) => {
    const job = getJob(jobId);
    if (!job) {
      throw new Error('Job not found');
    }
    if (job.status !== 'blocked' || !job.dependsOnJobId) {
      throw new Error('Job is not waiting on a dependency');
    }
    const updated = await unblockDependentJob(jobId, getWindow, batchedSender, { manual: true });
    if (!updated) {
      throw new Error('Failed to start job');
    }
    return updated;
  });


  ipcMain.handle('jobs:cancel', (_event, jobId: string) => {
    sessionManager.kill(jobId);
    stepHistoryTracker.discardStep(jobId);
    const rollbackCtx = pendingRollbacks.get(jobId);
    pendingRollbacks.delete(jobId);
    const updated = updateJob(jobId, {
      // Rollback sessions: move back to done instead of staying in development
      ...(rollbackCtx ? { column: 'done' as const } : {}),
      ...(rollbackCtx?.originalSessionId ? { sessionId: rollbackCtx.originalSessionId } : {}),
      status: 'error',
      error: 'Cancelled by user',
      erroredAt: new Date().toISOString(),
    });
    if (updated) {
      sendToRenderer(getWindow, 'job:status-changed', updated);
    }
  });

  ipcMain.handle('jobs:delete', async (_event, jobId: string, options?: { rollback?: boolean }) => {
    sessionManager.kill(jobId);
    stepHistoryTracker.discardStep(jobId);
    titleGenerationQueue.cancel(jobId);
    pendingRollbacks.delete(jobId);
    const job = getJob(jobId);

    if (options?.rollback && job) {
      // Roll back changes using SDK rewind, with model-assisted fallback
      const project = getProjects().find(p => p.id === job.projectId);
      if (!project) throw new Error('Project not found');
      const allJobs = getJobs();
      await rollbackJobToSnapshot(job, project, 0, allJobs);
    }

    deleteJob(jobId);
  });

  ipcMain.handle('jobs:archive', (_event, jobId: string) => {
    const updated = archiveJob(jobId);
    if (!updated) throw new Error('Job not found');
    return updated;
  });

  ipcMain.handle('jobs:unarchive', (_event, jobId: string) => {
    const updated = unarchiveJob(jobId);
    if (!updated) throw new Error('Job not found');
    return updated;
  });

  ipcMain.handle('jobs:pause', (_event, jobId: string) => {
    const job = getJob(jobId);
    if (!job) throw new Error('Job not found');
    if (job.status !== 'blocked') throw new Error('Only blocked jobs can be paused');
    const now = new Date().toISOString();
    const updated = updateJob(jobId, { status: 'paused', pausedAt: now });
    if (updated) {
      sendToRenderer(getWindow, 'job:status-changed', updated);
      appendOutput(jobId, { timestamp: now, type: 'system', content: '--- Job paused by user ---' });
    }
    return updated;
  });

  ipcMain.handle('jobs:resume', async (_event, jobId: string) => {
    const job = getJob(jobId);
    if (!job) throw new Error('Job not found');
    if (job.status !== 'paused') throw new Error('Only paused jobs can be resumed');
    const now = new Date().toISOString();

    // Check if the dependency is already satisfied — if so, start immediately
    if (job.dependsOnJobId) {
      const pred = getJob(job.dependsOnJobId);
      const gate: JobDependencyGate = job.dependencyGate ?? 'completed';
      if (pred && dependencyGateSatisfied(pred, gate)) {
        // Dependency met while paused — start the job
        const skipPlanning = !!job.skipPlanning;
        const updated = updateJob(jobId, {
          status: 'running',
          pausedAt: undefined,
          dependencySatisfiedAt: now,
          dependsOnJobId: undefined,
          dependencyGate: undefined,
          ...(skipPlanning
            ? { developmentStartedAt: now, skipPlanning: true }
            : { planningStartedAt: now }),
        });
        if (updated) {
          sendToRenderer(getWindow, 'job:status-changed', updated);
          appendOutput(jobId, { timestamp: now, type: 'system', content: '--- Job resumed — dependency already satisfied, starting ---' });
          if (skipPlanning) {
            stepHistoryTracker.startStep(jobId, getStepLabel(0), 0);
          }
          await startClaudeSession(updated, getWindow, batchedSender, skipPlanning ? 'dev' : 'plan');
        }
        return getJob(jobId);
      }
    }

    // Dependency not yet met (or no dependency) — go back to blocked
    const updated = updateJob(jobId, { status: 'blocked', pausedAt: undefined });
    if (updated) {
      sendToRenderer(getWindow, 'job:status-changed', updated);
      appendOutput(jobId, { timestamp: now, type: 'system', content: '--- Job resumed — waiting for dependency ---' });
    }
    return updated;
  });

  ipcMain.handle('jobs:retry', async (_event, jobId: string, message?: string, images?: JobImage[]) => {
    const job = getJob(jobId);
    if (!job) throw new Error('Job not found');

    sessionManager.kill(jobId);
    stepHistoryTracker.discardStep(jobId);

    const phase = job.column === 'development' ? 'dev' : 'plan';
    const now = new Date().toISOString();

    const isCancelled = job.error === 'Cancelled by user';
    const verb = isCancelled ? 'Resuming' : 'Retrying';

    appendOutput(jobId, {
      timestamp: new Date().toISOString(),
      type: 'system',
      content: message
        ? `--- ${verb} with message (${phase} phase) ---\n${message}`
        : `--- ${verb} (${phase} phase) ---`,
    });

    // Accumulate previous phase elapsed time before resetting
    const nowMs = new Date(now).getTime();
    let elapsedUpdate: Partial<Job> = {};
    if (phase === 'plan' && job.planningStartedAt) {
      const prev = job.planningElapsedMs || 0;
      const elapsed = nowMs - new Date(job.planningStartedAt).getTime() - (job.totalPausedMs || 0);
      elapsedUpdate = { planningElapsedMs: prev + elapsed, planningStartedAt: now };
    } else if (phase === 'dev' && job.developmentStartedAt) {
      const prev = job.developmentElapsedMs || 0;
      const elapsed = nowMs - new Date(job.developmentStartedAt).getTime() - (job.totalPausedMs || 0);
      elapsedUpdate = { developmentElapsedMs: prev + elapsed, developmentStartedAt: now };
    } else {
      elapsedUpdate = phase === 'plan' ? { planningStartedAt: now } : { developmentStartedAt: now };
    }

    const updated = updateJob(jobId, {
      status: 'running',
      error: undefined,
      pendingQuestion: undefined,
      totalPausedMs: 0,
      waitingStartedAt: undefined,
      completedAt: undefined,
      diffText: undefined,
      ...elapsedUpdate,
      jobDetailDrafts: mergeJobDetailDrafts(job.jobDetailDrafts, { retry: undefined }),
      jobDetailDraftVersion: nextJobDraftVersion(job),
    });

    if (updated) {
      if (phase === 'dev') {
        stepHistoryTracker.startStep(
          jobId,
          getStepLabel((job.stepSnapshots || []).length),
          (job.stepSnapshots || []).length,
        );
      }
      sendToRenderer(getWindow, 'job:status-changed', updated);
      if (images?.length) pendingImages.set(jobId, images);
      await startClaudeSession(updated, getWindow, batchedSender, phase, undefined, message || undefined);
    }

    return updated;
  });

  ipcMain.handle('jobs:respond', async (_event, jobId: string, answers: Record<string, string>) => {
    const current = getJob(jobId);
    if (!current) return;

    // With the SDK, the session stays alive during questions and permission prompts.
    // sendResponse() resolves the canUseTool promise and the SDK continues.
    const session = sessionManager.get(jobId);
    if (!session) {
      console.log('[ipc-handlers] jobs:respond — no active session for job', jobId);
      return;
    }

    let totalPausedMs = current.totalPausedMs || 0;
    if (current.waitingStartedAt) {
      totalPausedMs += Date.now() - new Date(current.waitingStartedAt).getTime();
    }

    // Log permission grants
    if (current.pendingQuestion?.isPermissionRequest) {
      const firstValue = Object.values(answers)[0] || '';
      const isAllowed = firstValue.toLowerCase().includes('allow');
      const deniedTools = current.pendingQuestion.deniedTools || [];
      if (isAllowed) {
        appendOutput(jobId, {
          timestamp: new Date().toISOString(),
          type: 'system',
          content: `Permission granted for ${deniedTools.join(', ')}`,
        });
        updateJob(jobId, {});
      }
    }

    session.sendResponse(answers);

    const updated = updateJob(jobId, {
      status: 'running',
      pendingQuestion: undefined,
      waitingStartedAt: undefined,
      totalPausedMs,
      jobDetailDrafts: mergeJobDetailDrafts(current.jobDetailDrafts, { pendingQuestion: undefined }),
      jobDetailDraftVersion: nextJobDraftVersion(current),
    });
    if (updated) {
      sendToRenderer(getWindow, 'job:status-changed', updated);
    }
  });

  ipcMain.handle('jobs:steer', async (_event, jobId: string, message: string, images?: JobImage[]) => {
    const job = getJob(jobId);
    if (!job) throw new Error('Job not found');

    const session = sessionManager.get(jobId);
    if (!session) throw new Error('No active session for this job');

    appendOutput(jobId, {
      timestamp: new Date().toISOString(),
      type: 'system',
      content: `--- Steer: ${message} ---`,
    });

    const updated = updateJob(jobId, {
      jobDetailDrafts: mergeJobDetailDrafts(job.jobDetailDrafts, { steer: undefined }),
      jobDetailDraftVersion: nextJobDraftVersion(job),
    });
    if (updated) {
      sendToRenderer(getWindow, 'job:status-changed', updated);
    }

    // Kill current session and resume with the steer message
    const sessionId = job.sessionId;
    sessionManager.kill(jobId);

    if (images?.length) pendingImages.set(jobId, images);
    const phase = job.column === 'planning' ? 'plan' as const : 'dev' as const;
    await startClaudeSession(
      { ...job, ...updated } as Job,
      getWindow,
      batchedSender,
      phase,
      sessionId,
      message,
    );
  });

  ipcMain.handle('jobs:accept-plan', async (_event, jobId: string, overrides?: { model?: string; thinkingMode?: string; effort?: string; provider?: string; cursorModel?: string; codexModel?: string; antigravityModel?: string }) => {
    const job = getJob(jobId);
    if (!job) throw new Error('Job not found');
    if (job.column !== 'planning' || job.status !== 'plan-ready') {
      throw new Error('Job is not waiting for plan approval');
    }

    let totalPausedMs = job.totalPausedMs || 0;
    if (job.waitingStartedAt) {
      totalPausedMs += Date.now() - new Date(job.waitingStartedAt).getTime();
    }

    const modelOverrides: Partial<Job> = {};
    if (overrides?.model) modelOverrides.model = overrides.model;
    if (overrides?.thinkingMode) modelOverrides.thinkingMode = overrides.thinkingMode as Job['thinkingMode'];
    if (overrides?.effort) modelOverrides.effort = overrides.effort;
    if (overrides?.provider) modelOverrides.provider = overrides.provider as Job['provider'];
    if (overrides?.cursorModel) modelOverrides.cursorModel = overrides.cursorModel;
    if (overrides?.codexModel) modelOverrides.codexModel = overrides.codexModel;
    if (overrides?.antigravityModel) modelOverrides.antigravityModel = overrides.antigravityModel;

    const updated = await startDevelopmentPhase(jobId, getWindow, batchedSender, job.sessionId, {
      ...modelOverrides,
      planningEndedAt: new Date().toISOString(),
      planningPausedMs: totalPausedMs,
      waitingStartedAt: undefined,
      totalPausedMs,
      jobDetailDrafts: mergeJobDetailDrafts(job.jobDetailDrafts, { planEdit: undefined }),
      jobDetailDraftVersion: nextJobDraftVersion(job),
    });

    if (!updated) {
      throw new Error('Failed to accept plan');
    }

    return updated;
  });

  ipcMain.handle('jobs:edit-plan', async (_event, jobId: string, feedback: string, images?: JobImage[]) => {
    const job = getJob(jobId);
    if (!job) throw new Error('Job not found');
    if (job.column !== 'planning' || job.status !== 'plan-ready') {
      throw new Error('Job is not waiting for plan edits');
    }

    sessionManager.kill(jobId);

    appendOutput(jobId, {
      timestamp: new Date().toISOString(),
      type: 'system',
      content: `--- Editing plan: ${feedback} ---`,
    });

    let totalPausedMs = job.totalPausedMs || 0;
    if (job.waitingStartedAt) {
      totalPausedMs += Date.now() - new Date(job.waitingStartedAt).getTime();
    }

    const updated = updateJob(jobId, {
      status: 'running',
      error: undefined,
      planText: undefined,
      pendingQuestion: undefined,
      waitingStartedAt: undefined,
      totalPausedMs,
      jobDetailDrafts: mergeJobDetailDrafts(job.jobDetailDrafts, { planEdit: undefined }),
      jobDetailDraftVersion: nextJobDraftVersion(job),
    });

    if (updated) {
      sendToRenderer(getWindow, 'job:status-changed', updated);
      const revisionPrompt = [
        'Revise the implementation plan based on the user feedback below.',
        '',
        'Return only the updated implementation plan.',
        '',
        '--- ORIGINAL TASK ---',
        job.prompt,
        '--- END ORIGINAL TASK ---',
        '',
        '--- CURRENT PLAN ---',
        job.planText || '(No plan was captured.)',
        '--- END CURRENT PLAN ---',
        '',
        '--- USER FEEDBACK ---',
        feedback,
        '--- END USER FEEDBACK ---',
      ].join('\n');

      if (images?.length) pendingImages.set(jobId, images);
      await startClaudeSession(updated, getWindow, batchedSender, 'plan', job.sessionId, revisionPrompt);
    }

    return updated;
  });

  ipcMain.handle('jobs:follow-up', async (_event, jobId: string, prompt: string, images?: JobImage[]) => {
    const job = getJob(jobId);
    if (!job) throw new Error('Job not found');
    if (job.status !== 'completed') throw new Error('Job is not completed');

    const now = new Date().toISOString();
    const followUps = [...(job.followUps || []), { prompt, timestamp: now }];
    const project = getProjects().find(p => p.id === job.projectId);

    // Snapshot the current summaryText before it gets cleared
    const snapshotUpdates: Partial<Job> = {};
    if (job.summaryText) {
      if (!job.followUps?.length) {
        // First follow-up: save original prompt's response
        snapshotUpdates.originalSummaryText = job.summaryText;
      } else {
        // Subsequent follow-ups: ensure previous follow-up has its summary
        const lastIdx = job.followUps.length - 1;
        if (!job.followUps[lastIdx].summaryText) {
          followUps[lastIdx] = { ...followUps[lastIdx], summaryText: job.summaryText };
        }
      }
    }

    appendOutput(jobId, {
      timestamp: now,
      type: 'system',
      content: `--- Follow-up #${followUps.length}: ${prompt} ---`,
    });

    // Accumulate previous dev elapsed time before resetting
    let devElapsed = job.developmentElapsedMs || 0;
    if (job.developmentStartedAt && job.completedAt) {
      const devPausedMs = Math.max(0, (job.totalPausedMs || 0) - (job.planningPausedMs || 0));
      devElapsed += new Date(job.completedAt).getTime() - new Date(job.developmentStartedAt).getTime() - devPausedMs;
    }

    const updated = updateJob(jobId, {
      ...snapshotUpdates,
      column: 'development',
      status: 'running',
      completedAt: undefined,
      summaryText: undefined,
      developmentStartedAt: now,
      developmentElapsedMs: devElapsed,
      totalPausedMs: 0,
      waitingStartedAt: undefined,
      pendingQuestion: undefined,
      error: undefined,
      diffText: undefined,
      followUps,
      jobDetailDrafts: mergeJobDetailDrafts(job.jobDetailDrafts, { followUp: undefined }),
      jobDetailDraftVersion: nextJobDraftVersion(job),
    });

    if (updated) {
      stepHistoryTracker.startStep(
        jobId,
        getStepLabel((job.stepSnapshots || []).length),
        (job.stepSnapshots || []).length,
      );
      sendToRenderer(getWindow, 'job:status-changed', updated);

      // Generate title for the follow-up, with job context
      if (project) {
        const prevContext = (job.title || job.prompt) + (job.summaryText ? `\n\nPrevious result: ${job.summaryText.slice(0, 300)}` : '');
        enqueueTitleGeneration(jobId, prompt, getWindow, followUps.length - 1, prevContext);
      }

      if (images?.length) pendingImages.set(jobId, images);
      await startClaudeSession(updated, getWindow, batchedSender, 'dev', job.sessionId);
    }

    return updated;
  });

  // === CLAUDE.md ===
  ipcMain.handle('claudemd:read', (_event, projectId: string, worktreeId?: string) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) throw new Error('Project not found');

    const basePath = resolveWorktreePath(project, worktreeId);
    const filePath = path.join(basePath, 'CLAUDE.md');
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      return { exists: true, content };
    } catch {
      return { exists: false, content: '' };
    }
  });

  ipcMain.handle('claudemd:init', async (_event, projectId: string, worktreeId?: string) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) throw new Error('Project not found');

    const basePath = resolveWorktreePath(project, worktreeId);
    const { execFile } = await import('child_process');
    const { promisify } = await import('util');
    const execFileAsync = promisify(execFile);

    await execFileAsync('claude', ['init'], {
      cwd: basePath,
      timeout: 60000,
      env: { ...process.env, FORCE_COLOR: '0' },
      shell: process.platform === 'win32',
    });

    const filePath = path.join(basePath, 'CLAUDE.md');
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      return { exists: true, content };
    } catch {
      return { exists: false, content: '' };
    }
  });

  ipcMain.handle('claudemd:write', (_event, projectId: string, content: string, worktreeId?: string) => {
    const project = getProjects().find(p => p.id === projectId);
    if (!project) throw new Error('Project not found');

    const basePath = resolveWorktreePath(project, worktreeId);
    const filePath = path.join(basePath, 'CLAUDE.md');
    fs.writeFileSync(filePath, content, 'utf-8');
    return { success: true };
  });

  ipcMain.handle('jobs:get-diff', async (_event, jobId: string) => {
    const job = getJob(jobId);
    if (!job) throw new Error('Job not found');

    if (job.diffText != null) return job.diffText;

    if ((job.stepSnapshots?.length ?? 0) > 0) {
      return buildStoredDiff(job.stepSnapshots);
    }

    return null;
  });

  // === File Rewind (SDK checkpointing — active sessions only) ===

  ipcMain.handle('jobs:rewind-preview', async (_event, jobId: string, userMessageId?: string) => {
    const session = sessionManager.get(jobId);
    if (!session) return { canRewind: false, error: 'No active session to rewind' };
    const messages = session.userMessages;
    const targetId = userMessageId || messages[0];
    if (!targetId) return { canRewind: false, error: 'No user messages to rewind to' };
    return session.rewindFiles(targetId, { dryRun: true });
  });

  ipcMain.handle('jobs:rewind-files', async (_event, jobId: string, userMessageId?: string) => {
    const session = sessionManager.get(jobId);
    if (!session) return { canRewind: false, error: 'No active session to rewind' };
    const messages = session.userMessages;
    const targetId = userMessageId || messages[0];
    if (!targetId) return { canRewind: false, error: 'No user messages to rewind to' };
    return session.rewindFiles(targetId);
  });

  ipcMain.handle('jobs:rewind-messages', async (_event, jobId: string) => {
    const session = sessionManager.get(jobId);
    if (session) return session.userMessages;

    // Fallback: return persisted UUIDs for completed jobs
    const job = getJob(jobId);
    return job?.userMessageUuids || [];
  });

  // === Settings ===
  // === CLI Health ===
  ipcMain.handle('cli:check-health', async () => {
    return checkCliHealth();
  });

  let loginCleanup: { write: (data: string) => void; kill: () => void } | null = null;

  ipcMain.handle('cli:start-login', () => {
    const win = getWindow();
    if (!win) return;
    loginCleanup = spawnLogin(
      (data) => {
        const w = getWindow();
        if (w && !w.isDestroyed()) w.webContents.send('cli:login-data', data);
      },
      (exitCode) => {
        const w = getWindow();
        if (w && !w.isDestroyed()) w.webContents.send('cli:login-exit', exitCode);
        loginCleanup = null;
      },
    );
  });

  ipcMain.handle('cli:login-write', (_event, data: string) => {
    loginCleanup?.write(data);
  });

  ipcMain.handle('cli:login-kill', () => {
    loginCleanup?.kill();
    loginCleanup = null;
  });

  let antigravityLoginCleanup: { write: (data: string) => void; kill: () => void } | null = null;

  ipcMain.handle('antigravity:start-login', () => {
    const win = getWindow();
    if (!win) return;
    const settings = getSettings();
    const cliCmd = settings.providerSettings?.customPaths?.antigravity || 'agy';
    antigravityLoginCleanup = spawnAntigravityLogin(
      cliCmd,
      (data) => {
        const w = getWindow();
        if (w && !w.isDestroyed()) w.webContents.send('antigravity:login-data', data);
      },
      (exitCode) => {
        const w = getWindow();
        if (w && !w.isDestroyed()) w.webContents.send('antigravity:login-exit', exitCode);
        antigravityLoginCleanup = null;
      },
    );
  });

  ipcMain.handle('antigravity:login-write', (_event, data: string) => {
    antigravityLoginCleanup?.write(data);
  });

  ipcMain.handle('antigravity:login-kill', () => {
    antigravityLoginCleanup?.kill();
    antigravityLoginCleanup = null;
  });

  // === Provider Health ===
  ipcMain.handle('providers:check-health', async () => {
    const settings = getSettings();
    const result = await checkAllProviderHealth(settings.providerSettings);

    const customPaths = { ...settings.providerSettings?.customPaths };
    let pathsChanged = false;
    for (const def of PROVIDER_CATALOG) {
      if (def.required || def.comingSoon) continue;
      const discovered = getDiscoveredCliPath(def.id);
      if (discovered && !customPaths[def.id]) {
        customPaths[def.id] = discovered;
        pathsChanged = true;
      }
    }
    if (pathsChanged) {
      updateSettings({
        providerSettings: {
          ...settings.providerSettings,
          customPaths,
        },
      });
    }

    return result;
  });

  ipcMain.handle('cursor:list-models', async (_event, opts?: { force?: boolean }) => {
    const settings = getSettings();
    return listCursorModels(settings.providerSettings, { force: opts?.force });
  });

  ipcMain.handle('shell:open-external', (_event, url: string) => {
    return shell.openExternal(url);
  });

  ipcMain.handle('settings:get', () => {
    return getEffectiveSettings();
  });

  ipcMain.handle('settings:update', (_event, partial: Partial<AppSettings>) => {
    if (partial.providerSettings) {
      // Invalidate cursor model cache when cursor CLI path or anything provider-related changes.
      invalidateCursorModelsCache();
      invalidateCursorCliDiscovery();
    }
    updateSettings(partial);
    if (partial.theme) {
      nativeTheme.themeSource = partial.theme;
      // Update Windows title bar overlay colors to match new theme
      if (process.platform === 'win32') {
        const win = getWindow();
        const isDark = nativeTheme.shouldUseDarkColors;
        if (win) {
          win.setTitleBarOverlay({
            color: isDark ? '#0c0a09' : '#f1f0ee',
            symbolColor: isDark ? '#e7e5e4' : '#1c1917',
          });
        }
      }
    }
    // Caveman mode disabled — ignore any attempt to enable it.
    if (partial.cavemanMode !== undefined) {
      syncCavemanSkill(false);
    }
    return getEffectiveSettings();
  });

  // === Shortcuts Export/Import ===
  ipcMain.handle('shortcuts:export', async (_event, shortcuts: ShortcutBinding[]) => {
    const win = getWindow();
    if (!win) return false;
    const result = await dialog.showSaveDialog(win, {
      title: 'Export Keyboard Shortcuts',
      defaultPath: 'keyboard-shortcuts.json',
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePath) return false;
    await fs.promises.writeFile(result.filePath, JSON.stringify(shortcuts, null, 2), 'utf-8');
    return true;
  });

  ipcMain.handle('shortcuts:import', async () => {
    const win = getWindow();
    if (!win) return null;
    const result = await dialog.showOpenDialog(win, {
      title: 'Import Keyboard Shortcuts',
      filters: [{ name: 'JSON', extensions: ['json'] }],
      properties: ['openFile'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    try {
      const raw = await fs.promises.readFile(result.filePaths[0], 'utf-8');
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return null;
      const valid = parsed.every(
        (s: unknown) =>
          typeof s === 'object' &&
          s !== null &&
          typeof (s as Record<string, unknown>).id === 'string' &&
          typeof (s as Record<string, unknown>).keys === 'string' &&
          typeof (s as Record<string, unknown>).enabled === 'boolean',
      );
      if (!valid) return null;
      return parsed as ShortcutBinding[];
    } catch {
      return null;
    }
  });

  // === Settings Export/Import ===
  ipcMain.handle('settings:export', async () => {
    const win = getWindow();
    if (!win) return false;
    const result = await dialog.showSaveDialog(win, {
      title: 'Export Settings',
      defaultPath: 'agents-kb-settings.json',
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePath) return false;
    const settings = getStoredSettings();
    await fs.promises.writeFile(result.filePath, JSON.stringify(settings, null, 2), 'utf-8');
    return true;
  });

  ipcMain.handle('settings:import', async () => {
    const win = getWindow();
    if (!win) return null;
    const result = await dialog.showOpenDialog(win, {
      title: 'Import Settings',
      filters: [{ name: 'JSON', extensions: ['json'] }],
      properties: ['openFile'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    try {
      const raw = await fs.promises.readFile(result.filePaths[0], 'utf-8');
      const parsed = JSON.parse(raw);
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
      updateSettings(parsed as Partial<AppSettings>);
      if (parsed.theme) {
        nativeTheme.themeSource = parsed.theme;
      }
      return getEffectiveSettings();
    } catch {
      return null;
    }
  });

  // === Models ===
  ipcMain.handle('models:list', () => {
    void loadModelCatalog(getWindow);
    return getModelCatalogSnapshot();
  });

  // === Skills ===
  registerSkillsIpc();
  registerGitHistoryIpc();

  // === Terminal ===
  registerTerminalIpc(getWindow);

  // === Account Info ===
  // Eagerly fetch at startup
  void fetchAccountInfo().then((info) => {
    if (info) {
      cachedAccountInfo = info;
      sendToRenderer(getWindow, 'account:updated', info);
    }
  });

  ipcMain.handle('account:info', async () => {
    if (cachedAccountInfo) return cachedAccountInfo;
    // Lazy fetch if not yet cached
    const info = await fetchAccountInfo();
    if (info) cachedAccountInfo = info;
    return info;
  });

  // === Theme ===
  ipcMain.handle('theme:get-actual', () => {
    return nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
  });

  nativeTheme.on('updated', () => {
    const actual = nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
    sendToRenderer(getWindow, 'theme:changed', actual);
  });

  // === Direct Checkpoint Restore / Redo ===

  ipcMain.handle('jobs:restore-checkpoint', async (_event, jobId: string, targetStepOrder: number): Promise<CheckpointRestoreResult> => {
    const job = getJob(jobId);
    if (!job) return { success: false, error: 'Job not found' };
    if (job.status !== 'completed') return { success: false, error: 'Job is not completed' };

    const stepSnapshots = job.stepSnapshots || [];
    if (stepSnapshots.length === 0) return { success: false, error: 'No step snapshots available' };
    if (targetStepOrder < 0 || targetStepOrder >= stepSnapshots.length) {
      return { success: false, error: 'Invalid step order' };
    }

    const project = getProjects().find(p => p.id === job.projectId);
    if (!project) return { success: false, error: 'Project not found' };

    // Guard: refuse if another job on the same project is currently running
    const runningOnSameProject = getJobs().some(
      j => j.id !== job.id && j.projectId === job.projectId && (j.status === 'running' || j.status === 'waiting-input'),
    );
    if (runningOnSameProject) {
      return { success: false, error: 'Cannot restore while another job on this project is running' };
    }

    const workingPath = resolveJobPath(job, project);
    const { targets, unsupportedBinary } = computeRevertTargetStates(stepSnapshots, targetStepOrder);

    if (unsupportedBinary.length > 0) {
      return { success: false, error: `Cannot restore binary files: ${unsupportedBinary.join(', ')}` };
    }

    const filesChanged = await directRestoreFiles(workingPath, targets);

    // Mark steps at order >= targetStepOrder as reverted; un-reject steps before target
    const now = new Date().toISOString();
    const updatedStepSnapshots = stepSnapshots.map(s => {
      if (s.order >= targetStepOrder) return { ...s, rejectedAt: now };
      if (s.rejectedAt) return { ...s, rejectedAt: undefined };
      return s;
    });
    const updatedFollowUps = (job.followUps || []).map((f, i) => {
      const stepOrder = i + 1;
      if (stepOrder >= targetStepOrder) return { ...f, rolledBack: true };
      if (f.rolledBack) return { ...f, rolledBack: false };
      return f;
    });

    const updated = updateJob(jobId, { stepSnapshots: updatedStepSnapshots, followUps: updatedFollowUps });
    if (updated) {
      sendToRenderer(getWindow, 'job:status-changed', updated);
    }

    return { success: true, filesChanged };
  });

  ipcMain.handle('jobs:redo-checkpoint', async (_event, jobId: string, targetStepOrder: number): Promise<CheckpointRestoreResult> => {
    const job = getJob(jobId);
    if (!job) return { success: false, error: 'Job not found' };
    if (job.status !== 'completed') return { success: false, error: 'Job is not completed' };

    const stepSnapshots = job.stepSnapshots || [];
    if (targetStepOrder < 0 || targetStepOrder >= stepSnapshots.length) {
      return { success: false, error: 'Invalid step order' };
    }

    const targetStep = stepSnapshots.find(s => s.order === targetStepOrder);
    if (!targetStep || !targetStep.rejectedAt) {
      return { success: false, error: 'Step is not reverted' };
    }

    // Enforce sequential redo: only allow redo of the first reverted step
    const sortedReverted = stepSnapshots
      .filter(s => s.rejectedAt)
      .sort((a, b) => a.order - b.order);
    if (sortedReverted.length > 0 && sortedReverted[0].order !== targetStepOrder) {
      return { success: false, error: `Must redo step ${sortedReverted[0].order} first (sequential redo)` };
    }

    const project = getProjects().find(p => p.id === job.projectId);
    if (!project) return { success: false, error: 'Project not found' };

    const runningOnSameProject = getJobs().some(
      j => j.id !== job.id && j.projectId === job.projectId && (j.status === 'running' || j.status === 'waiting-input'),
    );
    if (runningOnSameProject) {
      return { success: false, error: 'Cannot redo while another job on this project is running' };
    }

    const workingPath = resolveJobPath(job, project);
    const { targets, unsupportedBinary } = computeRedoTargetStates(targetStep);

    if (unsupportedBinary.length > 0) {
      return { success: false, error: `Cannot redo binary files: ${unsupportedBinary.join(', ')}` };
    }

    const filesChanged = await directRestoreFiles(workingPath, targets);

    // Clear reverted state on this step
    const updatedStepSnapshots = stepSnapshots.map(s =>
      s.order === targetStepOrder ? { ...s, rejectedAt: undefined } : s,
    );
    const updatedFollowUps = (job.followUps || []).map((f, i) => {
      const stepOrder = i + 1;
      return stepOrder === targetStepOrder ? { ...f, rolledBack: false } : f;
    });

    const updated = updateJob(jobId, { stepSnapshots: updatedStepSnapshots, followUps: updatedFollowUps });
    if (updated) {
      sendToRenderer(getWindow, 'job:status-changed', updated);
    }

    return { success: true, filesChanged };
  });

  ipcMain.handle('jobs:reject-job', async (_event, jobId: string, snapshotIndex?: number) => {
    const job = getJob(jobId);
    if (!job) throw new Error('Job not found');
    if (job.status !== 'completed') throw new Error('Job is not completed');

    const stepSnapshots = job.stepSnapshots || [];

    // Jobs without stored snapshots: just mark as rejected without rollback
    if (stepSnapshots.length === 0) {
      const updated = updateJob(jobId, {
        status: 'rejected',
        rejectedAt: new Date().toISOString(),
      });
      if (updated) {
        sendToRenderer(getWindow, 'job:status-changed', updated);
      }
      return;
    }

    // Default to first (original state) if no index specified
    const targetIndex = snapshotIndex ?? 0;
    const isFullRejection = targetIndex === 0;
    const maxRollbackIndex = stepSnapshots.length - 1;
    if (targetIndex < 0 || targetIndex > maxRollbackIndex) {
      throw new Error('Invalid snapshot index');
    }

    const project = getProjects().find(p => p.id === job.projectId);
    if (!project) throw new Error('Project not found');

    const allJobs = getJobs();

    // Guard: refuse if another job on the same project is currently running
    const runningOnSameProject = allJobs.some(
      j => j.id !== job.id && j.projectId === job.projectId && (j.status === 'running' || j.status === 'waiting-input')
    );
    if (runningOnSameProject) {
      throw new Error('Cannot roll back while another job on this project is running');
    }

    // Model-assisted rollback as a visible session
    if (stepSnapshots.length > 0) {
      const rollbackPlan = buildRollbackTargets(
        job,
        targetIndex,
        await readCurrentStates(
          project.path,
          Array.from(
            new Set(
              stepSnapshots
                .filter((step) => step.order >= targetIndex)
                .flatMap((step) => step.files.map((file) => file.path)),
            ),
          ),
        ),
      );

      if (!rollbackPlan) {
        throw new Error('No stored step snapshots are available for rollback');
      }
      if (rollbackPlan.unsupportedBinary.length > 0) {
        throw new Error(
          `Rollback requires manual handling for binary files: ${rollbackPlan.unsupportedBinary.join(', ')}`,
        );
      }
      if (rollbackPlan.targets.length === 0) {
        // No file changes needed — apply state directly
        if (isFullRejection) {
          const updated = updateJob(jobId, { status: 'rejected', rejectedAt: new Date().toISOString() });
          if (updated) sendToRenderer(getWindow, 'job:status-changed', updated);
        }
        return;
      }

      // Build the rollback prompt
      const targetLabel = targetIndex === 0 ? 'Original' : getStepLabel(targetIndex);
      const config = getPromptConfig('rollback');
      const prompt = buildPromptText(config, `\n\n${serializeRollbackContext(rollbackPlan.targets, targetLabel)}`);

      // Store rollback context for the session close handler
      pendingRollbacks.set(jobId, {
        targetIndex,
        targets: rollbackPlan.targets,
        isFullRejection,
        stepSnapshots,
        followUps: job.followUps,
        originalSessionId: job.sessionId,
      });

      // Move job to development and start visible rollback session
      const now = new Date().toISOString();
      appendOutput(jobId, { timestamp: now, type: 'system', content: '--- Rolling back changes ---' });
      const updated = updateJob(jobId, { column: 'development', status: 'running' });
      if (updated) {
        sendToRenderer(getWindow, 'job:status-changed', updated);
        await startClaudeSession(updated, getWindow, batchedSender, 'dev', undefined, prompt, {
          model: config.model,
          effort: config.effort,
        });
      }
    }
  });

  // === GitHub Issues ===

  function parseGitHubUrl(url: string): GitHubRepoInfo | null {
    const m = url.match(/github\.com[/:]([^/]+)\/([^/.]+)/);
    return m ? { owner: m[1], repo: m[2] } : null;
  }

  /** Try to get a GitHub auth token from the `gh` CLI. Returns null if unavailable. */
  let ghTokenCache: { token: string; fetchedAt: number } | null = null;
  const GH_TOKEN_TTL = 10 * 60 * 1000; // cache token for 10 minutes

  async function getGitHubToken(): Promise<string | null> {
    // Check cache first
    if (ghTokenCache && Date.now() - ghTokenCache.fetchedAt < GH_TOKEN_TTL) {
      return ghTokenCache.token;
    }
    try {
      const { execFile } = await import('child_process');
      const { promisify } = await import('util');
      const execFileAsync = promisify(execFile);
      const { stdout } = await execFileAsync('gh', ['auth', 'token'], { timeout: 5000 });
      const token = stdout.trim();
      if (token) {
        ghTokenCache = { token, fetchedAt: Date.now() };
        return token;
      }
    } catch {
      // gh CLI not installed or not authenticated — fall through
    }
    return null;
  }

  let ghUsernameCache: { username: string; fetchedAt: number } | null = null;

  ipcMain.handle('github:get-username', async () => {
    if (ghUsernameCache && Date.now() - ghUsernameCache.fetchedAt < GH_TOKEN_TTL) {
      return ghUsernameCache.username;
    }
    const token = await getGitHubToken();
    if (!token) return null;
    try {
      const res = await fetch('https://api.github.com/user', {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github.v3+json',
          'User-Agent': 'Agents-KB',
        },
      });
      if (!res.ok) return null;
      const data = await res.json();
      const username = data.login as string;
      if (username) {
        ghUsernameCache = { username, fetchedAt: Date.now() };
      }
      return username || null;
    } catch {
      return null;
    }
  });

  ipcMain.handle('github:get-repo-info', async (_event, projectId: string) => {
    const projects = getProjects();
    const project = projects.find((p) => p.id === projectId);
    if (!project?.isGitRepo) return null;
    const remoteUrl = await getRemoteUrl(project.path);
    if (!remoteUrl) return null;
    return parseGitHubUrl(remoteUrl);
  });

  ipcMain.handle(
    'github:list-issues',
    async (_event, owner: string, repo: string, options?: { state?: string; page?: number; perPage?: number }) => {
      const state = options?.state ?? 'open';
      const page = options?.page ?? 1;
      const perPage = options?.perPage ?? 30;
      const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues?state=${state}&page=${page}&per_page=${perPage}&sort=updated&direction=desc`;

      const headers: Record<string, string> = {
        Accept: 'application/vnd.github.v3+json',
        'User-Agent': 'Agents-KB',
      };
      const token = await getGitHubToken();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const res = await net.fetch(url, { headers });
      if (!res.ok) throw new Error(`GitHub API ${res.status}`);
      const data = (await res.json()) as any[];
      return data
        .filter((item) => !item.pull_request)
        .map((item) => ({
          number: item.number,
          title: item.title,
          state: item.state,
          labels: (item.labels || []).map((l: any) => ({ name: l.name, color: l.color })),
          assignees: (item.assignees || []).map((a: any) => a.login),
          milestone: item.milestone?.title ?? null,
          author: item.user?.login ?? 'unknown',
          createdAt: item.created_at,
          updatedAt: item.updated_at,
          htmlUrl: item.html_url,
          body: item.body ?? '',
        }));
    },
  );

  ipcMain.handle(
    'github:get-issue',
    async (_event, owner: string, repo: string, issueNumber: number): Promise<GitHubIssueDetail> => {
      const headers: Record<string, string> = {
        Accept: 'application/vnd.github.v3+json',
        'User-Agent': 'Agents-KB',
      };
      const token = await getGitHubToken();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const baseUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

      // Fetch issue and comments in parallel
      const [issueRes, commentsRes] = await Promise.all([
        net.fetch(`${baseUrl}/issues/${issueNumber}`, { headers }),
        net.fetch(`${baseUrl}/issues/${issueNumber}/comments?per_page=100`, { headers }),
      ]);

      if (!issueRes.ok) throw new Error(`GitHub API ${issueRes.status}`);
      if (!commentsRes.ok) throw new Error(`GitHub API ${commentsRes.status}`);

      const issueData = (await issueRes.json()) as any;
      const commentsData = (await commentsRes.json()) as any[];

      return {
        issue: {
          number: issueData.number,
          title: issueData.title,
          state: issueData.state,
          labels: (issueData.labels || []).map((l: any) => ({ name: l.name, color: l.color })),
          assignees: (issueData.assignees || []).map((a: any) => a.login),
          milestone: issueData.milestone?.title ?? null,
          author: issueData.user?.login ?? 'unknown',
          createdAt: issueData.created_at,
          updatedAt: issueData.updated_at,
          htmlUrl: issueData.html_url,
          body: issueData.body ?? '',
        },
        comments: commentsData.map((c: any) => ({
          id: c.id,
          author: c.user?.login ?? 'unknown',
          body: c.body ?? '',
          createdAt: c.created_at,
          htmlUrl: c.html_url,
        })),
      };
    },
  );
}
