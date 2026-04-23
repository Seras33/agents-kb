import { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { createPortal } from 'react-dom';
import { useKanbanStore } from '../hooks/useKanbanStore';
import { useElectronAPI } from '../hooks/useElectronAPI';
import { ClaudeMdEditor } from './ClaudeMdEditor';
import { AdvancedPromptEditor } from './AdvancedPromptEditor';
import { DEFAULT_COMMIT_PROMPT, DEFAULT_PROMPT_CONFIGS, PERMISSION_MODE_CATALOG } from '../../shared/types';
import type { PromptConfig, PermissionMode } from '../../shared/types';
import { Toggle } from './settings/shared';
import { SegmentedPicker } from './SegmentedPicker';
import { Kbd } from './Kbd';
import { LightbulbIcon, SettingsIcon, XIcon } from './Icons';
import type { KanbanColumn, Project, Worktree } from '../types/index';
import { PROJECT_COLORS, getProjectColor, getWorktreeColor, getInitials } from '../types/index';
import { GitHistoryPanel } from '../features/git-history';
import { GitPanel } from '../features/git-panel';
import { NotificationBadge } from './NotificationBadge';
import { StageIcon, getStageLabel } from './StageIcon';
import { CustomSelect } from './CustomSelect';

interface BranchStatus {
  name: string;
  isCurrent: boolean;
  ahead: number;
  dirtyFiles: number;
  hasUpstream: boolean;
  worktreeId?: string;
}

const BRANCH_STATUS_POLL_MS = 15000;
const TERMINAL_JOB_STATUSES = new Set<string>(['completed', 'rejected', 'error']);

function areBranchStatusListsEqual(left: BranchStatus[] | undefined, right: BranchStatus[] | undefined): boolean {
  if (left === right) return true;
  if (!left || !right) return !left && !right;
  if (left.length !== right.length) return false;
  for (let i = 0; i < left.length; i += 1) {
    const a = left[i];
    const b = right[i];
    if (
      a.name !== b.name ||
      a.isCurrent !== b.isCurrent ||
      a.ahead !== b.ahead ||
      a.dirtyFiles !== b.dirtyFiles ||
      a.hasUpstream !== b.hasUpstream
    ) {
      return false;
    }
  }
  return true;
}

function areBranchStatusMapsEqual(left: Map<string, BranchStatus[]>, right: Map<string, BranchStatus[]>): boolean {
  if (left === right) return true;
  if (left.size !== right.size) return false;
  for (const [projectId, leftStatuses] of left) {
    if (!areBranchStatusListsEqual(leftStatuses, right.get(projectId))) {
      return false;
    }
  }
  return true;
}

const COLUMN_ORDER: KanbanColumn[] = ['planning', 'development', 'done'];

type DetailTab = 'details' | 'claude-md' | 'prompts';

function ProjectPermissionMode({ project }: { project: Project }) {
  const { t } = useTranslation();
  const api = useElectronAPI();
  const globalSettings = useKanbanStore((s) => s.settings);
  const updateProjectInStore = useKanbanStore((s) => s.updateProject);

  const hasOverride = project.permissionMode != null;
  const effectiveMode = project.permissionMode ?? globalSettings.permissionMode;

  const handleToggleOverride = async () => {
    if (hasOverride) {
      const updated = await api.projectsSetPermissionMode(project.id, null);
      if (updated) updateProjectInStore(updated);
    } else {
      const updated = await api.projectsSetPermissionMode(project.id, globalSettings.permissionMode);
      if (updated) updateProjectInStore(updated);
    }
  };

  const handleChange = async (mode: PermissionMode) => {
    const updated = await api.projectsSetPermissionMode(project.id, mode);
    if (updated) updateProjectInStore(updated);
  };

  const modeLabel = (value: string) => {
    if (value === 'auto') return t('settings.claude.permissionAuto');
    if (value === 'bypassPermissions') return t('settings.claude.permissionSkipAll');
    return t('settings.claude.permissionDefault');
  };
  const modeDescription = (value: string) => {
    if (value === 'auto') return t('settings.claude.permissionAutoDescription');
    if (value === 'bypassPermissions') return t('settings.claude.permissionSkipAllDescription');
    return t('settings.claude.permissionDefaultDescription');
  };

  return (
    <div className="px-5 py-4 space-y-4 border-b border-chrome-subtle/40">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[13px] text-content-primary">{t('projectManager.permissionModeOverride')}</div>
            <div className="text-[11px] text-content-tertiary mt-0.5">
              {t('projectManager.permissionModeOverrideDescription')}
            </div>
          </div>
          <Toggle checked={hasOverride} onChange={handleToggleOverride} />
        </div>

        {hasOverride ? (
          <div className="space-y-2">
            <SegmentedPicker
              options={PERMISSION_MODE_CATALOG.map((o) => ({
                ...o,
                label: modeLabel(o.value),
                description: modeDescription(o.value),
              }))}
              value={effectiveMode}
              onChange={handleChange}
            />
            <div className="rounded-md bg-chrome-subtle/30 px-3 py-2 text-[11px] text-content-tertiary leading-relaxed">
              <span className="text-content-secondary font-medium">{modeLabel(effectiveMode)}</span> — {modeDescription(effectiveMode)}
            </div>
          </div>
        ) : (
          <div className="px-3 py-2 rounded-lg border border-chrome/40 bg-surface-tertiary/20">
            <p className="text-[11px] text-content-tertiary italic">
              {t('projectManager.usingGlobalPermissionMode', { mode: modeLabel(globalSettings.permissionMode) })}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function ProjectPromptEditor({ project }: { project: Project }) {
  const { t } = useTranslation();
  const api = useElectronAPI();
  const globalSettings = useKanbanStore((s) => s.settings);
  const updateProjectInStore = useKanbanStore((s) => s.updateProject);

  const hasOverride = !!project.promptConfigs?.commit;
  const globalPrompt = globalSettings.promptConfigs?.commit?.prompt ?? DEFAULT_COMMIT_PROMPT;
  const savedPrompt = project.promptConfigs?.commit?.prompt ?? globalPrompt;
  const [localPrompt, setLocalPrompt] = useState(savedPrompt);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Sync local state when the saved value changes externally (e.g. toggle, advanced editor)
  useEffect(() => { setLocalPrompt(savedPrompt); }, [savedPrompt]);

  const handleToggleOverride = async () => {
    if (hasOverride) {
      const updated = await api.projectsSetPromptConfig(project.id, 'commit', null);
      if (updated) updateProjectInStore(updated);
    } else {
      const config: PromptConfig = {
        ...DEFAULT_PROMPT_CONFIGS.commit,
        prompt: globalPrompt,
      };
      const updated = await api.projectsSetPromptConfig(project.id, 'commit', config);
      if (updated) updateProjectInStore(updated);
    }
  };

  const persistPrompt = useCallback(async (prompt: string) => {
    const config: PromptConfig = {
      ...(project.promptConfigs?.commit ?? DEFAULT_PROMPT_CONFIGS.commit),
      prompt,
    };
    const updated = await api.projectsSetPromptConfig(project.id, 'commit', config);
    if (updated) updateProjectInStore(updated);
  }, [project.id, project.promptConfigs?.commit, api, updateProjectInStore]);

  return (
    <div className="px-5 py-4 space-y-4">
      {/* Commit prompt override */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[13px] text-content-primary">{t('projectManager.commitPromptOverride')}</div>
            <div className="text-[11px] text-content-tertiary mt-0.5">
              {t('projectManager.commitPromptOverrideDescription')}
            </div>
          </div>
          <Toggle checked={hasOverride} onChange={handleToggleOverride} />
        </div>

        {hasOverride ? (
          <div className="space-y-2">
            <textarea
              value={localPrompt}
              onChange={(e) => setLocalPrompt(e.target.value)}
              onBlur={() => { if (localPrompt !== savedPrompt) persistPrompt(localPrompt); }}
              rows={4}
              spellCheck={false}
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-chrome bg-surface-elevated text-content-primary focus:outline-none focus:ring-2 focus:ring-focus-ring/40 transition-colors placeholder:text-content-tertiary resize-none"
            />
            <div className="flex justify-end">
              <button
                onClick={() => setShowAdvanced(true)}
                className="text-[11px] text-content-tertiary hover:text-interactive-link-hover transition-colors"
              >
                {t('settings.git.openAdvancedEditor')}
              </button>
            </div>
            {showAdvanced && (
              <AdvancedPromptEditor
                value={localPrompt}
                onSave={persistPrompt}
                onClose={() => setShowAdvanced(false)}
                title={t('projectManager.commitPromptOverride')}
                description={t('projectManager.commitPromptOverrideDescription')}
                defaultValue={DEFAULT_COMMIT_PROMPT}
              />
            )}
          </div>
        ) : (
          <div className="px-3 py-2 rounded-lg border border-chrome/40 bg-surface-tertiary/20">
            <p className="text-[11px] text-content-tertiary italic mb-1">{t('projectManager.usingGlobalPrompt')}</p>
            <p className="text-xs font-mono text-content-tertiary/70 line-clamp-3">{globalPrompt}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function ProjectDetailDialog({
  project,
  stats,
  onClose,
  onRename,
  onRemove,
  onSetDefaultBranch,
  onSetColor,
}: {
  project: Project;
  stats: { counts: Record<KanbanColumn, number>; hasNotification: boolean } | undefined;
  onClose: () => void;
  onRename: (name: string) => void;
  onRemove: () => void;
  onSetDefaultBranch: (branch: string | null) => void;
  onSetColor: (color: string | null) => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(project.name);
  const [isEditing, setIsEditing] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [copiedPath, setCopiedPath] = useState(false);
  const [activeTab, setActiveTab] = useState<DetailTab>('details');
  const preferredEditor = useKanbanStore((s) => s.settings.preferredEditor ?? 'auto');
  const [branches, setBranches] = useState<string[]>([]);
  const [loadingBranches, setLoadingBranches] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const api = useElectronAPI();

  useEffect(() => {
    if (isEditing) inputRef.current?.select();
  }, [isEditing]);

  useEffect(() => {
    setLoadingBranches(true);
    api.gitListBranches(project.id).then((result) => {
      setLoadingBranches(false);
      if (result) setBranches(result.branches);
    });
  }, [project.id, api]);

  const stableOnClose = useCallback(() => onClose(), [onClose]);

  const handleOpenInEditor = useCallback(async () => {
    const result = await api.projectsOpenInEditor(project.id);
    if (!result.success) {
      window.alert(result.error || t('projectManager.failedOpenEditor'));
    }
  }, [api, project.id, t]);

  const handleOpenFolder = useCallback(async () => {
    const result = await api.projectsOpenFolder(project.id);
    if (!result.success) {
      window.alert(result.error || t('projectManager.failedOpenFolder'));
    }
  }, [api, project.id, t]);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') stableOnClose();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [stableOnClose]);

  const handleSaveName = () => {
    const trimmed = name.trim();
    if (trimmed && trimmed !== project.name) {
      onRename(trimmed);
    } else {
      setName(project.name);
    }
    setIsEditing(false);
  };

  const totalJobs = stats ? stats.counts.planning + stats.counts.development + stats.counts.done : 0;
  const addedDate = new Date(project.addedAt).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const isWideTab = activeTab === 'claude-md' || activeTab === 'prompts';

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center"
      onClick={stableOnClose}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-surface-overlay/40 backdrop-blur-[2px]" />

      {/* Dialog */}
      <div
        ref={dialogRef}
        className={`relative rounded-xl border border-chrome/50 bg-surface-elevated shadow-2xl shadow-surface-overlay/20 overflow-hidden animate-[dialogIn_150ms_ease-out] transition-[width] duration-200 ease-out flex flex-col ${isWideTab ? 'w-[560px] h-[480px]' : 'w-80'
          }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          onClick={stableOnClose}
          className="absolute top-2.5 right-2.5 p-1 rounded text-content-tertiary hover:text-content-primary hover:bg-surface-tertiary/70 transition-colors z-10"
          aria-label="Close"
        >
          <XIcon size={12} />
        </button>

        {/* Header — name */}
        <div className="px-4 pt-4 pb-3 pr-8 shrink-0">
          {isEditing ? (
            <input
              ref={inputRef}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={handleSaveName}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveName();
                if (e.key === 'Escape') { setName(project.name); setIsEditing(false); }
              }}
              className="w-full text-sm font-semibold text-content-primary bg-surface-tertiary/60 border border-chrome-focus/50 rounded px-2 py-1 outline-none focus:border-active-indicator transition-colors"
              autoFocus
            />
          ) : (
            <button
              onClick={() => setIsEditing(true)}
              className="group/name flex items-center gap-1.5 text-sm font-semibold text-content-primary hover:text-interactive-link-hover transition-colors"
              title={t('projectManager.clickToRename')}
            >
              <span className="truncate">{project.name}</span>
              <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 opacity-0 group-hover/name:opacity-60 transition-opacity">
                <path d="M8.5 1.5l2 2M1 11l.7-2.8L9.2 .7l2 2L3.8 10.2z" />
              </svg>
            </button>
          )}
        </div>

        {/* Tab bar */}
        <div className="flex items-center gap-0 px-4 shrink-0">
          <button
            onClick={() => setActiveTab('details')}
            className={`relative px-3 py-2 text-[11px] font-medium transition-colors ${activeTab === 'details'
              ? 'text-content-primary'
              : 'text-content-tertiary hover:text-content-secondary'
              }`}
          >
            Details
            {activeTab === 'details' && (
              <span className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-active-indicator" />
            )}
          </button>
          <button
            onClick={() => setActiveTab('claude-md')}
            className={`relative px-3 py-2 text-[11px] font-medium font-mono transition-colors ${activeTab === 'claude-md'
              ? 'text-content-primary'
              : 'text-content-tertiary hover:text-content-secondary'
              }`}
          >
            CLAUDE.md
            {activeTab === 'claude-md' && (
              <span className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-active-indicator" />
            )}
          </button>
          <button
            onClick={() => setActiveTab('prompts')}
            className={`relative px-3 py-2 text-[11px] font-medium transition-colors ${activeTab === 'prompts'
              ? 'text-content-primary'
              : 'text-content-tertiary hover:text-content-secondary'
              }`}
          >
            {t('projectManager.promptsTab')}
            {activeTab === 'prompts' && (
              <span className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-active-indicator" />
            )}
          </button>
        </div>

        {/* Tab content */}
        {activeTab === 'details' ? (
          <>
            {/* Details tab content */}
            <div className="px-4 py-4 space-y-3">
              {/* Path */}
              <div className="group/path">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase tracking-wider text-content-tertiary font-medium">Path</span>
                  <div className="flex items-center gap-1 opacity-0 group-hover/path:opacity-100 transition-opacity">
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(project.path);
                        setCopiedPath(true);
                        setTimeout(() => setCopiedPath(false), 1500);
                      }}
                      className="p-0.5 rounded text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/50 transition-colors"
                      title={t('projectManager.copyPath')}
                      aria-label={t('projectManager.copyPath')}
                    >
                      {copiedPath ? (
                        <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M3.5 8.5l3 3 6-7" />
                        </svg>
                      ) : (
                        <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="5" y="5" width="9" height="9" rx="1" />
                          <path d="M11 5V3a1 1 0 00-1-1H3a1 1 0 00-1 1v7a1 1 0 001 1h2" />
                        </svg>
                      )}
                    </button>
                    <button
                      onClick={() => { void handleOpenFolder(); }}
                      className="p-0.5 rounded text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/50 transition-colors"
                      title={t('projectManager.revealInFinder')}
                      aria-label={t('projectManager.revealInFinder')}
                    >
                      <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 9v4a1 1 0 01-1 1H3a1 1 0 01-1-1V5a1 1 0 011-1h4" />
                        <path d="M9 2h5v5" />
                        <path d="M6 10L14 2" />
                      </svg>
                    </button>
                  </div>
                </div>
                <p className="text-xs text-content-secondary mt-0.5 break-all leading-relaxed text-left">{project.path}</p>
              </div>

              {/* Open in IDE — git repos only */}
              {project.isGitRepo !== false && (
                <button
                  onClick={() => { void handleOpenInEditor(); }}
                  className="w-full flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg border border-chrome-subtle/70 bg-surface-tertiary/25 text-[11px] font-medium text-content-secondary hover:bg-surface-tertiary/60 hover:border-chrome/60 hover:text-content-primary transition-all duration-150"
                >
                  <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5.5 4L2 8l3.5 4" />
                    <path d="M10.5 4L14 8l-3.5 4" />
                  </svg>
                  {preferredEditor === 'cursor'
                    ? t('projectManager.openInCursor')
                    : preferredEditor === 'vscode'
                      ? t('projectManager.openInVSCode')
                      : t('projectManager.openInEditor')}
                </button>
              )}

              {/* Added */}
              <div>
                <span className="text-[10px] uppercase tracking-wider text-content-tertiary font-medium">Added</span>
                <p className="text-xs text-content-secondary mt-0.5">{addedDate}</p>
              </div>

              {/* Color */}
              <div>
                <span className="text-[10px] uppercase tracking-wider text-content-tertiary font-medium">Color</span>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {PROJECT_COLORS.map((c) => {
                    const isActive = (project.color || PROJECT_COLORS[0].id) === c.id;
                    return (
                      <button
                        key={c.id}
                        onClick={() => onSetColor(c.id === PROJECT_COLORS[0].id ? null : c.id)}
                        className={`w-5 h-5 rounded-full transition-all duration-150 ${isActive
                          ? 'ring-2 ring-offset-1 ring-offset-surface-elevated scale-110'
                          : 'hover:scale-110'
                          }`}
                        style={{
                          backgroundColor: c.hex,
                          ...(isActive ? { ringColor: c.hex } as React.CSSProperties : {}),
                          boxShadow: isActive ? `0 0 0 2px ${c.hex}40` : undefined,
                        }}
                        title={c.id}
                        aria-label={`Set project color to ${c.id}`}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Default Branch */}
              {branches.length > 0 && (
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-content-tertiary font-medium">Default Branch</span>
                  <div className="mt-0.5">
                    <CustomSelect
                      items={[
                        { value: '', label: 'None (use current)' },
                        ...branches.map((b) => ({ value: b, label: b })),
                      ]}
                      value={project.defaultBranch || ''}
                      onChange={(v) => onSetDefaultBranch(v || null)}
                      disabled={loadingBranches}
                      size="sm"
                    />
                  </div>
                </div>
              )}

              {/* Job breakdown */}
              {totalJobs > 0 && (
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-content-tertiary font-medium">
                    Jobs ({totalJobs})
                  </span>
                  <div className="flex items-center gap-3 mt-1">
                    {COLUMN_ORDER.map((col) => {
                      const count = stats!.counts[col];
                      if (count === 0) return null;
                      return (
                        <span key={col} className="flex items-center gap-1">
                          <StageIcon stage={col} size={12} className="shrink-0 text-content-tertiary" />
                          <span className="text-[11px] text-content-secondary">
                            {count} {getStageLabel(col)}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Footer actions */}
            <div className="border-t border-chrome-subtle/70 px-4 py-2.5 mt-auto shrink-0">
              {confirmRemove ? (
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-semantic-error">{t('projectManager.deleteProjectConfirm')}</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => { onRemove(); onClose(); }}
                      className="px-2 py-0.5 text-[10px] font-medium rounded bg-semantic-error/15 text-semantic-error hover:bg-semantic-error/25 transition-colors"
                    >
                      {t('common.remove')}
                    </button>
                    <button
                      onClick={() => setConfirmRemove(false)}
                      className="px-2 py-0.5 text-[10px] font-medium rounded text-content-tertiary hover:bg-surface-tertiary/70 transition-colors"
                    >
                      {t('common.cancel')}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setConfirmRemove(true)}
                  className="text-[11px] text-content-tertiary hover:text-semantic-error transition-colors"
                >
                  {t('projectManager.deleteProject')}
                </button>
              )}
            </div>
          </>
        ) : activeTab === 'claude-md' ? (
          /* CLAUDE.md tab content */
          <div className="flex-1 min-h-0 flex flex-col">
            <ClaudeMdEditor projectId={project.id} />
          </div>
        ) : (
          /* Prompts tab content */
          <div className="flex-1 min-h-0 flex flex-col overflow-y-auto">
            <ProjectPermissionMode project={project} />
            <ProjectPromptEditor project={project} />
          </div>
        )}

      </div>
    </div>,
    document.body,
  );
}

interface ProjectManagerProps {
  width?: number;
}

export function ProjectManager({ width }: ProjectManagerProps) {
  const { t } = useTranslation();
  const projects = useKanbanStore((s) => s.projects);
  const jobs = useKanbanStore((s) => s.jobs);
  const addProject = useKanbanStore((s) => s.addProject);
  const removeProject = useKanbanStore((s) => s.removeProject);
  const addJob = useKanbanStore((s) => s.addJob);
  const removeJob = useKanbanStore((s) => s.removeJob);
  const patchJob = useKanbanStore((s) => s.patchJob);
  const renameProject = useKanbanStore((s) => s.renameProject);
  const reorderProjects = useKanbanStore((s) => s.reorderProjects);
  const selectedProjectId = useKanbanStore((s) => s.selectedProjectId);
  const selectedWorktreeId = useKanbanStore((s) => s.selectedWorktreeId);
  const selectProject = useKanbanStore((s) => s.selectProject);
  const selectWorktree = useKanbanStore((s) => s.selectWorktree);
  const expandedProjectIds = useKanbanStore((s) => s.expandedProjectIds);
  const toggleProjectExpanded = useKanbanStore((s) => s.toggleProjectExpanded);
  const setProjectDefaultBranch = useKanbanStore((s) => s.setProjectDefaultBranch);
  const setProjectColor = useKanbanStore((s) => s.setProjectColor);
  const removeWorktreeFromProject = useKanbanStore((s) => s.removeWorktreeFromProject);
  const api = useElectronAPI();

  const sidebarCollapsed = useKanbanStore((s) => s.sidebarCollapsed);
  const setSidebarCollapsed = useKanbanStore((s) => s.setSidebarCollapsed);
  const setShowSettings = useKanbanStore((s) => s.setShowSettings);
  const setShowSkillsPanel = useKanbanStore((s) => s.setShowSkillsPanel);
  const openProjectDetailId = useKanbanStore((s) => s.openProjectDetailId);
  const setOpenProjectDetailId = useKanbanStore((s) => s.setOpenProjectDetailId);
  const [localDetailProjectId, setLocalDetailProjectId] = useState<string | null>(null);
  const detailProjectId = openProjectDetailId ?? localDetailProjectId;
  const setDetailProjectId = useCallback((id: string | null) => {
    setOpenProjectDetailId(null);
    setLocalDetailProjectId(id);
  }, [setOpenProjectDetailId]);
  const [gitHistoryProjectId, setGitHistoryProjectId] = useState<string | null>(null);
  const [gitHistoryBranches, setGitHistoryBranches] = useState<{ branches: string[]; current: string } | null>(null);
  const [branchStatuses, setBranchStatuses] = useState<Map<string, BranchStatus[]>>(new Map());
  const [gitPanel, setGitPanel] = useState<{
    projectId: string;
    branch: string;
    isDirty: boolean;
    hasUpstream: boolean;
    worktreeId?: string;
  } | null>(null);
  const [projectCtxMenu, setProjectCtxMenu] = useState<{
    projectId: string;
    x: number;
    y: number;
  } | null>(null);
  const [wtMenu, setWtMenu] = useState<{
    projectId: string;
    worktree: Worktree;
    x: number;
    y: number;
    hasUpstream: boolean;
    isDirty: boolean;
  } | null>(null);
  const [wtActionLoading, setWtActionLoading] = useState<string | null>(null);
  const [wtRemoveDialog, setWtRemoveDialog] = useState<{
    projectId: string;
    worktree: Worktree;
    deleteBranch: boolean;
    deleteFolder: boolean;
  } | null>(null);
  const [wtRemoveLoading, setWtRemoveLoading] = useState(false);
  const [wtMergeDialog, setWtMergeDialog] = useState<{
    projectId: string;
    worktree: Worktree;
    branches: string[];
    targetBranch: string;
    deleteAfterMerge: boolean;
  } | null>(null);
  const [wtMergeLoading, setWtMergeLoading] = useState(false);
  const [wtMergeError, setWtMergeError] = useState<string | null>(null);
  const [wtConflictDialog, setWtConflictDialog] = useState<{
    projectId: string;
    worktree: Worktree;
    targetBranch: string;
    deleteAfterMerge: boolean;
    conflictFiles: string[];
  } | null>(null);
  const [wtConflictLoading, setWtConflictLoading] = useState(false);
  const previousStatusesRef = useRef<Map<string, string>>(new Map());

  const gitProjects = useMemo(
    () => projects.filter((project) => project.isGitRepo !== false),
    [projects],
  );

  const refreshProjectBranchStatus = useCallback(async (projectId: string) => {
    if (!gitProjects.some((project) => project.id === projectId)) return null;

    const updated = await api.gitBranchesStatus(projectId);
    setBranchStatuses((prev) => {
      const next = new Map(prev);
      if (updated && updated.length > 0) next.set(projectId, updated);
      else next.delete(projectId);
      return areBranchStatusMapsEqual(prev, next) ? prev : next;
    });
    return updated;
  }, [api, gitProjects]);

  const refreshAllBranchStatuses = useCallback(async () => {
    const next = new Map<string, BranchStatus[]>();
    await Promise.all(
      gitProjects.map(async (project) => {
        const result = await api.gitBranchesStatus(project.id);
        if (result && result.length > 0) next.set(project.id, result);
      }),
    );
    setBranchStatuses((prev) => areBranchStatusMapsEqual(prev, next) ? prev : next);
  }, [api, gitProjects]);

  // Fetch branch statuses for all projects
  useEffect(() => {
    void refreshAllBranchStatuses();
    const interval = setInterval(() => {
      void refreshAllBranchStatuses();
    }, BRANCH_STATUS_POLL_MS);
    return () => clearInterval(interval);
  }, [refreshAllBranchStatuses]);

  useEffect(() => {
    const handleFocus = () => {
      void refreshAllBranchStatuses();
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [refreshAllBranchStatuses]);

  // Fetch branches when git history modal opens
  useEffect(() => {
    if (!gitHistoryProjectId) {
      setGitHistoryBranches(null);
      return;
    }
    void api.gitListBranches(gitHistoryProjectId).then((result) => {
      if (result) setGitHistoryBranches(result);
    });
  }, [gitHistoryProjectId, api]);

  const handleBranchCheckout = useCallback(async (branch: string) => {
    if (!gitHistoryProjectId) return;
    const result = await api.gitCheckout(gitHistoryProjectId, branch);
    if (result.success) {
      const updated = await api.gitListBranches(gitHistoryProjectId);
      if (updated) setGitHistoryBranches(updated);
      void refreshProjectBranchStatus(gitHistoryProjectId);
    } else {
      alert(result.error || 'Failed to switch branch');
    }
  }, [gitHistoryProjectId, api, refreshProjectBranchStatus]);

  useEffect(() => {
    const previous = previousStatusesRef.current;
    const refreshProjectIds = new Set<string>();

    for (const job of jobs) {
      const previousStatus = previous.get(job.id);
      if (previousStatus && previousStatus !== job.status && TERMINAL_JOB_STATUSES.has(job.status)) {
        refreshProjectIds.add(job.projectId);
      }
      previous.set(job.id, job.status);
    }

    for (const jobId of Array.from(previous.keys())) {
      if (!jobs.some((job) => job.id === jobId)) {
        previous.delete(jobId);
      }
    }

    for (const projectId of refreshProjectIds) {
      void refreshProjectBranchStatus(projectId);
    }
  }, [jobs, refreshProjectBranchStatus]);

  const handleGitPanelCommitted = useCallback(
    (result: { deletedJobIds?: string[]; archivedJobIds?: string[]; warning?: string }) => {
      for (const jobId of result.deletedJobIds || []) {
        removeJob(jobId);
      }
      for (const jobId of result.archivedJobIds || []) {
        patchJob(jobId, { archivedAt: new Date().toISOString() });
      }
      if (gitPanel) {
        refreshProjectBranchStatus(gitPanel.projectId);
      }
    },
    [gitPanel, removeJob, patchJob, refreshProjectBranchStatus],
  );

  const handleGitPanelPushed = useCallback(() => {
    if (gitPanel) {
      refreshProjectBranchStatus(gitPanel.projectId);
    }
  }, [gitPanel, refreshProjectBranchStatus]);

  const handleGitPanelBranchDeleted = useCallback(() => {
    if (gitPanel) {
      refreshProjectBranchStatus(gitPanel.projectId);
    }
  }, [gitPanel, refreshProjectBranchStatus]);

  // Compute per-project job counts by column + notification flag
  const projectStats = useMemo(() => {
    const stats = new Map<string, { counts: Record<KanbanColumn, number>; hasNotification: boolean }>();
    for (const job of jobs) {
      let entry = stats.get(job.projectId);
      if (!entry) {
        entry = { counts: { planning: 0, development: 0, done: 0 }, hasNotification: false };
        stats.set(job.projectId, entry);
      }
      entry.counts[job.column]++;
      if (job.pendingQuestion || job.status === 'waiting-input' || job.status === 'plan-ready') {
        entry.hasNotification = true;
      }
    }
    return stats;
  }, [jobs]);

  // Drag state
  const draggedId = useRef<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [dragOverPosition, setDragOverPosition] = useState<'above' | 'below' | null>(null);

  const handleAddProject = async () => {
    const project = await api.projectsAdd();
    if (project) {
      addProject(project);
    }
  };

  const handleRemoveProject = async (id: string) => {
    await api.projectsRemove(id);
    removeProject(id);
  };

  const handleRenameProject = async (id: string, name: string) => {
    await api.projectsRename(id, name);
    renameProject(id, name);
  };

  const handleSetDefaultBranch = async (id: string, branch: string | null) => {
    await api.projectsSetDefaultBranch(id, branch);
    setProjectDefaultBranch(id, branch);
  };

  const handleSetColor = async (id: string, color: string | null) => {
    await api.projectsSetColor(id, color);
    setProjectColor(id, color);
  };

  const handleDragStart = (e: React.DragEvent, id: string) => {
    draggedId.current = id;
    e.dataTransfer.effectAllowed = 'move';
    const el = e.currentTarget as HTMLElement;
    el.style.opacity = '0.5';
  };

  const handleDragEnd = (e: React.DragEvent) => {
    (e.currentTarget as HTMLElement).style.opacity = '';
    draggedId.current = null;
    setDragOverId(null);
    setDragOverPosition(null);
  };

  const handleDragOver = (e: React.DragEvent, id: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (draggedId.current === id) return;

    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const midY = rect.top + rect.height / 2;
    setDragOverId(id);
    setDragOverPosition(e.clientY < midY ? 'above' : 'below');
  };

  const handleDrop = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    const sourceId = draggedId.current;
    if (!sourceId || sourceId === targetId) return;

    const ids = projects.map(p => p.id);
    const sourceIdx = ids.indexOf(sourceId);
    const targetIdx = ids.indexOf(targetId);
    if (sourceIdx < 0 || targetIdx < 0) return;

    ids.splice(sourceIdx, 1);
    const newTargetIdx = ids.indexOf(targetId);
    const insertIdx = dragOverPosition === 'below' ? newTargetIdx + 1 : newTargetIdx;
    ids.splice(insertIdx, 0, sourceId);

    reorderProjects(ids);
    api.projectsReorder(ids);

    setDragOverId(null);
    setDragOverPosition(null);
  };

  return (
    <div
      className={`shrink-0 border-r border-chrome-subtle/70 bg-surface-secondary/80 flex flex-col ${sidebarCollapsed ? 'transition-[width] duration-200 ease-out' : ''}`}
      style={{ width: sidebarCollapsed ? 44 : (width ?? 240) }}
    >
      {/* Drag area for title bar */}
      <div
        className="h-10 shrink-0 flex items-center px-3"
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      />

      {sidebarCollapsed ? (
        /* Collapsed sidebar */
        <div className="flex flex-col items-center gap-1 py-1.5">
          <button
            onClick={() => setSidebarCollapsed(false)}
            className="h-6 w-6 flex items-center justify-center rounded text-content-tertiary hover:text-content-primary hover:bg-surface-tertiary/70 transition-colors"
            title={t('projectManager.collapseSidebar')}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 3l5 5-5 5" />
            </svg>
          </button>
          <button
            onClick={handleAddProject}
            className="h-6 w-6 flex items-center justify-center rounded text-content-tertiary hover:text-content-primary hover:bg-surface-tertiary/70 transition-colors"
            title={t('projectManager.addProject')}
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <path d="M7 2v10M2 7h10" />
            </svg>
          </button>
        </div>
      ) : (
      <div className="flex items-center justify-between px-3 py-1.5">
        <span className="text-xs font-semibold uppercase tracking-wider text-content-tertiary">
          Projects
        </span>
        <div className="flex items-center gap-0.5">
          <button
            onClick={handleAddProject}
            className="h-5 w-5 flex items-center justify-center rounded text-content-tertiary hover:text-content-primary hover:bg-surface-tertiary/70 transition-colors"
            title={t('projectManager.addProject')}
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <path d="M7 2v10M2 7h10" />
            </svg>
          </button>
          <button
            onClick={() => setSidebarCollapsed(true)}
            className="h-5 w-5 flex items-center justify-center rounded text-content-tertiary hover:text-content-primary hover:bg-surface-tertiary/70 transition-colors"
            title={t('projectManager.collapseSidebar')}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10 3L5 8l5 5" />
            </svg>
          </button>
        </div>
      </div>
      )}

      {!sidebarCollapsed && <div className="flex-1 overflow-y-auto px-2 flex flex-col gap-0.5">
        {projects.length === 0 && (
          <p className="text-xs text-content-tertiary px-2 py-4 text-center">
            {t('projectManager.noProjects')}
          </p>
        )}
        {projects.map((project) => {
          const isSelected = selectedProjectId === project.id && !selectedWorktreeId;
          const isDragOver = dragOverId === project.id && draggedId.current !== project.id;
          const stats = projectStats.get(project.id);
          const totalJobs = stats ? stats.counts.planning + stats.counts.development + stats.counts.done : 0;
          const isDetailOpen = detailProjectId === project.id;
          const allBranchStatuses = branchStatuses.get(project.id) || [];
          const mainBranches = allBranchStatuses.filter((b) => b.isCurrent && !b.worktreeId);
          const projectColor = getProjectColor(project.color);
          const hasWorktrees = (project.worktrees?.length ?? 0) > 0;
          const isExpanded = expandedProjectIds.has(project.id);

          // Compute worktree-specific job counts
          const worktreeJobCounts = new Map<string, Record<KanbanColumn, number>>();
          if (hasWorktrees) {
            for (const wt of project.worktrees!) {
              const counts: Record<KanbanColumn, number> = { planning: 0, development: 0, done: 0 };
              for (const j of jobs) {
                if (j.projectId === project.id && j.worktreeId === wt.id && !j.archivedAt) {
                  counts[j.column]++;
                }
              }
              worktreeJobCounts.set(wt.id, counts);
            }
          }

          return (
            <div key={project.id}>
            <div
              draggable
              onDragStart={(e) => handleDragStart(e, project.id)}
              onDragEnd={handleDragEnd}
              onDragOver={(e) => handleDragOver(e, project.id)}
              onDragLeave={() => { if (dragOverId === project.id) { setDragOverId(null); setDragOverPosition(null); } }}
              onDrop={(e) => handleDrop(e, project.id)}
              onClick={() => selectProject(project.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                selectProject(project.id);
                setProjectCtxMenu({ projectId: project.id, x: e.clientX, y: e.clientY });
              }}
              style={isSelected ? { backgroundColor: projectColor + '0F' } : undefined}
              className={`group rounded-md cursor-grab active:cursor-grabbing transition-all duration-150 px-2 py-1.5 ${isSelected
                ? ''
                : 'hover:bg-surface-tertiary/60'
                } ${isDragOver && dragOverPosition === 'above' ? 'ring-t-2 ring-active-indicator' : ''}
                ${isDragOver && dragOverPosition === 'below' ? 'ring-b-2 ring-active-indicator' : ''}`}
            >
              {/* Primary row: name + actions + notification */}
              <div className="flex items-center gap-1.5 min-w-0">
                {hasWorktrees && (
                  <button
                    onClick={(e) => { e.stopPropagation(); toggleProjectExpanded(project.id); }}
                    className="p-1 -m-1 shrink-0 text-content-tertiary hover:text-content-secondary transition-colors"
                    title={isExpanded ? t('projectManager.collapseWorktrees') : t('projectManager.expandWorktrees')}
                  >
                    <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                      className={`transition-transform ${isExpanded ? 'rotate-90' : ''}`}
                    >
                      <path d="M6 4l4 4-4 4" />
                    </svg>
                  </button>
                )}
                <span
                  className="inline-block w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: projectColor }}
                />
                <span className={`text-[13px] font-medium truncate min-w-0 flex-1 transition-colors ${isSelected ? 'text-content-primary' : ''
                  }`}>
                  {project.name}
                </span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setGitHistoryProjectId(gitHistoryProjectId === project.id ? null : project.id);
                  }}
                  className={`p-0.5 rounded flex items-center justify-center transition-all shrink-0 ${gitHistoryProjectId === project.id
                    ? 'opacity-100 text-content-secondary bg-surface-tertiary/70'
                    : 'opacity-0 group-hover:opacity-100 text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/50'
                    }`}
                  title={project.isGitRepo === false ? t('projectManager.initializeGit') : t('projectManager.gitHistory')}
                  aria-label={project.isGitRepo === false ? t('projectManager.initializeGit') : t('projectManager.gitHistory')}
                >
                  <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="5" cy="4" r="2" />
                    <circle cx="5" cy="12" r="2" />
                    <circle cx="13" cy="8" r="2" />
                    <path d="M5 6v4M7 12h4c1.1 0 2-.9 2-2" />
                  </svg>
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    api.projectsOpenInEditor(project.id);
                  }}
                  className="p-0.5 rounded flex items-center justify-center transition-all shrink-0 opacity-0 group-hover:opacity-100 text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/50"
                  title={t('projectManager.openInEditorAction')}
                  aria-label={t('projectManager.openInEditorAction')}
                >
                  <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5.5 4L2 8l3.5 4" />
                    <path d="M10.5 4L14 8l-3.5 4" />
                  </svg>
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setDetailProjectId(isDetailOpen ? null : project.id);
                  }}
                  className={`p-0.5 rounded flex items-center justify-center transition-all shrink-0 ${isDetailOpen
                    ? 'opacity-100 text-content-secondary bg-surface-tertiary/70'
                    : 'opacity-0 group-hover:opacity-100 text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/50'
                    }`}
                  title={t('projectManager.projectDetails')}
                  aria-label={t('projectManager.projectDetails')}
                >
                  <svg width="11" height="11" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="7" cy="7" r="5.5" />
                    <path d="M7 6.2V10" />
                    <circle cx="7" cy="4.3" r="0.01" strokeWidth="2" />
                  </svg>
                </button>
                {stats?.hasNotification && <NotificationBadge size="sm" />}
              </div>

              {/* Metadata row: branch badge + job counters */}
              {(mainBranches.length > 0 || totalJobs > 0) && (
                <div className="flex items-center gap-1.5 mt-0.5 pl-[18px] min-w-0">
                  {mainBranches.map((b) => {
                    const isUnpublished = !b.hasUpstream;
                    const canPush = b.ahead > 0 || isUnpublished;
                    const isActionable = canPush || b.dirtyFiles > 0;
                    const chipTitle = [
                      b.name,
                      isUnpublished ? t('projectManager.unpublishedBranch') : '',
                      b.dirtyFiles > 0 ? t('projectManager.commitOrDiscard') : '',
                      !isUnpublished && b.ahead > 0 ? t('projectManager.commitsToPush', { count: b.ahead }) : '',
                    ].filter(Boolean).join(' · ');

                    return (
                      <button
                        key={b.name}
                        onClick={(e: React.MouseEvent) => {
                          e.stopPropagation();
                          if (isActionable) {
                            setGitPanel({
                              projectId: project.id,
                              branch: b.name,
                              isDirty: b.dirtyFiles > 0,
                              hasUpstream: b.hasUpstream,
                            });
                          }
                        }}
                        title={chipTitle}
                        className={`inline-flex items-center gap-0.5 px-1 py-px rounded text-[10px] font-medium leading-tight transition-colors ${canPush
                          ? 'bg-column-development/10 text-column-development hover:bg-column-development/20 cursor-pointer'
                          : isActionable
                            ? 'bg-semantic-warning/10 text-semantic-warning hover:bg-semantic-warning/20 cursor-pointer'
                            : ''
                          }`}
                        style={!canPush && !isActionable ? { backgroundColor: projectColor + '18', color: projectColor } : undefined}
                      >
                        <span className="truncate max-w-[64px]">{b.name}</span>
                        {b.dirtyFiles > 0 && (
                          <span className="tabular-nums opacity-80 ml-px">±{b.dirtyFiles}</span>
                        )}
                        {b.ahead > 0 && (
                          <span className="tabular-nums ml-px">{b.ahead}&#8593;</span>
                        )}
                      </button>
                    );
                  })}
                  {mainBranches.length > 0 && totalJobs > 0 && (
                    <span className="text-content-tertiary/40 text-[8px] leading-none select-none">·</span>
                  )}
                  {totalJobs > 0 && COLUMN_ORDER.map((col) => {
                    const count = stats!.counts[col];
                    if (count === 0) return null;
                    return (
                      <span key={col} className="flex items-center gap-0.5">
                        <StageIcon stage={col} size={10} className="shrink-0 text-content-tertiary" />
                        <span className="text-[10px] tabular-nums text-content-tertiary leading-none">{count}</span>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Worktree child nodes */}
            {hasWorktrees && isExpanded && project.worktrees!.map((wt) => {
              const isWtSelected = selectedProjectId === project.id && selectedWorktreeId === wt.id;
              const wtBranchStatus = allBranchStatuses.find((b) => b.worktreeId === wt.id);
              const wtCounts = worktreeJobCounts.get(wt.id);
              const wtTotalJobs = wtCounts ? wtCounts.planning + wtCounts.development + wtCounts.done : 0;
              const wtDirty = wtBranchStatus?.dirtyFiles ?? 0;
              const wtAhead = wtBranchStatus?.ahead ?? 0;
              const wtHasUpstream = wtBranchStatus?.hasUpstream ?? true;
              const isWtActionable = wtDirty > 0 || wtAhead > 0 || !wtHasUpstream;

              return (
                <div
                  key={wt.id}
                  onClick={(e) => { e.stopPropagation(); selectWorktree(project.id, wt.id); }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    selectWorktree(project.id, wt.id);
                    setWtMenu({
                      projectId: project.id,
                      worktree: wt,
                      x: e.clientX,
                      y: e.clientY,
                      hasUpstream: wtHasUpstream,
                      isDirty: wtDirty > 0,
                    });
                  }}
                  style={isWtSelected ? { backgroundColor: projectColor + '0F' } : undefined}
                  className={`group/wt rounded-md cursor-pointer transition-all duration-150 pl-6 pr-2 py-1 ml-2 ${isWtSelected ? '' : 'hover:bg-surface-tertiary/60'}`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {/* Branch icon */}
                    <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"
                      style={{ color: getWorktreeColor(project.worktrees!.indexOf(wt)) }}>
                      <line x1="6" y1="3" x2="6" y2="13" />
                      <circle cx="6" cy="3" r="1.5" />
                      <circle cx="12" cy="5" r="1.5" />
                      <path d="M12 6.5c0 2.5-2 3.5-6 5.5" />
                    </svg>
                    <span className={`text-[12px] truncate min-w-0 flex-1 transition-colors ${isWtSelected ? 'font-medium' : ''}`}
                      style={{ color: getWorktreeColor(project.worktrees!.indexOf(wt)) }}>
                      {wt.label || wt.branch}
                    </span>
                    {/* Open in editor button */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        api.projectsOpenInEditor(project.id, undefined, wt.id);
                      }}
                      className="p-0.5 rounded opacity-0 group-hover/wt:opacity-100 text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/50 transition-all shrink-0"
                      title="Open in editor"
                    >
                      <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5.5 4L2 8l3.5 4" />
                        <path d="M10.5 4L14 8l-3.5 4" />
                      </svg>
                    </button>
                    {/* Worktree actions menu */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                        setWtMenu({
                          projectId: project.id,
                          worktree: wt,
                          x: rect.right,
                          y: rect.bottom + 4,
                          hasUpstream: wtHasUpstream,
                          isDirty: wtDirty > 0,
                        });
                      }}
                      className="p-0.5 rounded opacity-0 group-hover/wt:opacity-100 text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/50 transition-all shrink-0"
                      title={t('projectManager.worktreeActions')}
                    >
                      <svg width="10" height="10" viewBox="0 0 16 16" fill="currentColor">
                        <circle cx="8" cy="3" r="1.5" />
                        <circle cx="8" cy="8" r="1.5" />
                        <circle cx="8" cy="13" r="1.5" />
                      </svg>
                    </button>
                  </div>
                  {/* Worktree metadata row */}
                  {(isWtActionable || wtTotalJobs > 0) && (
                    <div className="flex items-center gap-1.5 mt-0.5 pl-[16px] min-w-0">
                      {isWtActionable && (
                        <button
                          onClick={(e: React.MouseEvent) => {
                            e.stopPropagation();
                            setGitPanel({
                              projectId: project.id,
                              branch: wt.branch,
                              isDirty: wtDirty > 0,
                              hasUpstream: wtHasUpstream,
                              worktreeId: wt.id,
                            });
                          }}
                          className={`inline-flex items-center gap-0.5 px-1 py-px rounded text-[10px] font-medium leading-tight transition-colors ${(wtAhead > 0 || !wtHasUpstream)
                            ? 'bg-column-development/10 text-column-development hover:bg-column-development/20 cursor-pointer'
                            : 'bg-semantic-warning/10 text-semantic-warning hover:bg-semantic-warning/20 cursor-pointer'
                          }`}
                          title={`${wt.branch}${wtDirty > 0 ? ` · ${wtDirty} uncommitted` : ''}${wtAhead > 0 ? ` · ${wtAhead} to push` : ''}`}
                        >
                          {wtDirty > 0 && <span className="tabular-nums">±{wtDirty}</span>}
                          {wtAhead > 0 && <span className="tabular-nums">{wtAhead}&#8593;</span>}
                          {!wtHasUpstream && wtDirty === 0 && wtAhead === 0 && <span>{t('projectManager.unpublishedBranch')}</span>}
                        </button>
                      )}
                      {isWtActionable && wtTotalJobs > 0 && (
                        <span className="text-content-tertiary/40 text-[8px] leading-none select-none">·</span>
                      )}
                      {wtTotalJobs > 0 && COLUMN_ORDER.map((col) => {
                        const count = wtCounts![col];
                        if (count === 0) return null;
                        return (
                          <span key={col} className="flex items-center gap-0.5">
                            <StageIcon stage={col} size={9} className="shrink-0 text-content-tertiary" />
                            <span className="text-[10px] tabular-nums text-content-tertiary leading-none">{count}</span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
            </div>
          );
        })}
      </div>}

      {/* Collapsed project dots */}
      {sidebarCollapsed && (
        <div className="flex-1 overflow-y-auto flex flex-col items-center gap-1 pt-1">
          {projects.map((project) => {
            const isSelected = selectedProjectId === project.id;
            const projectColor = getProjectColor(project.color);
            const stats = projectStats.get(project.id);
            return (
              <button
                key={project.id}
                onClick={() => selectProject(project.id)}
                className={`relative w-7 h-7 flex items-center justify-center rounded-md transition-colors ${isSelected ? 'bg-surface-tertiary/80' : 'hover:bg-surface-tertiary/50'}`}
                title={project.name}
              >
                <span
                  className="inline-flex items-center justify-center w-5 h-5 rounded-full shrink-0 text-[8px] font-bold leading-none text-white"
                  style={{ backgroundColor: projectColor }}
                >{getInitials(project.name)}</span>
                {stats?.hasNotification && (
                  <span className="absolute -top-0.5 -right-0.5"><NotificationBadge size="sm" /></span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Footer — settings & skills, matches terminal header height */}
      <div className={`shrink-0 border-t border-chrome-subtle/70 bg-surface-secondary flex ${sidebarCollapsed ? 'flex-col items-center gap-0.5 px-1 py-2' : 'items-center gap-3 px-2 py-1'}`}>
        <button
          onClick={() => setShowSettings(true)}
          className={`flex items-center justify-center text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/70 transition-colors ${sidebarCollapsed ? 'w-8 h-8 rounded-md' : 'gap-1'}`}
          title="Settings"
        >
          <SettingsIcon size={sidebarCollapsed ? 16 : 14} />
          {!sidebarCollapsed && <span className="text-xs font-medium">Settings</span>}
        </button>

        <button
          onClick={() => setShowSkillsPanel(true)}
          className={`flex items-center justify-center text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/70 transition-colors ${sidebarCollapsed ? 'w-8 h-8 rounded-md' : 'gap-1'}`}
          title={t('projectManager.installedSkills')}
        >
          <LightbulbIcon size={sidebarCollapsed ? 16 : 14} />
          {!sidebarCollapsed && <span className="text-xs font-medium">Skills</span>}
        </button>
      </div>

      {/* Git panel (unified commit/push/publish dialog) */}
      {gitPanel && (() => {
        const project = projects.find(p => p.id === gitPanel.projectId);
        if (!project) return null;
        return (
          <GitPanel
            projectId={gitPanel.projectId}
            branch={gitPanel.branch}
            projectName={project.name}
            projectColor={getProjectColor(project.color)}
            isDirty={gitPanel.isDirty}
            hasUpstream={gitPanel.hasUpstream}
            worktreeId={gitPanel.worktreeId}
            onClose={() => setGitPanel(null)}
            onCommitted={handleGitPanelCommitted}
            onPushed={handleGitPanelPushed}
            onBranchDeleted={handleGitPanelBranchDeleted}
          />
        );
      })()}

      {/* Project detail dialog */}
      {detailProjectId && (() => {
        const project = projects.find(p => p.id === detailProjectId);
        if (!project) return null;
        return (
          <ProjectDetailDialog
            project={project}
            stats={projectStats.get(detailProjectId)}
            onClose={() => setDetailProjectId(null)}
            onRename={(name) => handleRenameProject(detailProjectId, name)}
            onRemove={() => handleRemoveProject(detailProjectId)}
            onSetDefaultBranch={(branch) => handleSetDefaultBranch(detailProjectId, branch)}
            onSetColor={(color) => handleSetColor(detailProjectId, color)}
          />
        );
      })()}

      {/* Git history dialog */}
      {gitHistoryProjectId && (() => {
        const project = projects.find(p => p.id === gitHistoryProjectId);
        if (!project) return null;
        return createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center"
            onClick={() => setGitHistoryProjectId(null)}
          >
            <div className="absolute inset-0 bg-surface-overlay/40 backdrop-blur-[2px]" />
            <div
              className="relative rounded-xl border border-chrome/50 bg-surface-elevated shadow-2xl shadow-surface-overlay/20 overflow-hidden animate-[dialogIn_150ms_ease-out] flex flex-col w-[900px] h-[600px]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between px-4 pt-3 pb-0 shrink-0">
                <div className="flex items-center gap-2">
                  <span
                    className="inline-block w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: getProjectColor(project.color) }}
                  />
                  <span className="text-sm font-semibold text-content-primary truncate">{project.name}</span>
                </div>
                <button
                  onClick={() => setGitHistoryProjectId(null)}
                  className="p-1 rounded text-content-tertiary hover:text-content-primary hover:bg-surface-tertiary/70 transition-colors"
                  aria-label="Close"
                >
                  <XIcon size={12} />
                </button>
              </div>
              <div className="flex-1 min-h-0 flex flex-col">
                <GitHistoryPanel
                  projectId={project.id}
                  isGitRepo={project.isGitRepo !== false}
                  currentBranch={gitHistoryBranches?.current}
                  branches={gitHistoryBranches?.branches}
                  onBranchChange={handleBranchCheckout}
                  onClose={() => setGitHistoryProjectId(null)}
                />
              </div>
            </div>
          </div>,
          document.body,
        );
      })()}

      {/* Project context menu */}
      {projectCtxMenu && createPortal(
        <div className="fixed inset-0 z-[120]" onClick={() => setProjectCtxMenu(null)}>
          <div
            className="absolute rounded-lg border border-chrome/50 bg-surface-elevated shadow-xl py-1 min-w-[180px] animate-[dialogIn_100ms_ease-out]"
            style={{
              left: Math.min(projectCtxMenu.x, window.innerWidth - 200),
              top: Math.min(projectCtxMenu.y, window.innerHeight - 300),
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Open in Editor */}
            {(() => {
              const project = projects.find(p => p.id === projectCtxMenu.projectId);
              if (!project || project.isGitRepo === false) return null;
              return (
                <button
                  onClick={() => {
                    api.projectsOpenInEditor(projectCtxMenu.projectId);
                    setProjectCtxMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left text-xs text-content-primary hover:bg-surface-tertiary/70 transition-colors flex items-center gap-2"
                >
                  <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5.5 4L2 8l3.5 4" />
                    <path d="M10.5 4L14 8l-3.5 4" />
                  </svg>
                  {t('projectManager.openInEditorAction')}
                </button>
              );
            })()}
            {/* Open Folder */}
            <button
              onClick={() => {
                api.projectsOpenFolder(projectCtxMenu.projectId);
                setProjectCtxMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left text-xs text-content-primary hover:bg-surface-tertiary/70 transition-colors flex items-center gap-2"
            >
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 9v4a1 1 0 01-1 1H3a1 1 0 01-1-1V5a1 1 0 011-1h4" />
                <path d="M9 2h5v5" />
                <path d="M6 10L14 2" />
              </svg>
              {t('projectManager.revealInFinder')}
            </button>
            {/* Copy Path */}
            <button
              onClick={() => {
                const project = projects.find(p => p.id === projectCtxMenu.projectId);
                if (project) navigator.clipboard.writeText(project.path);
                setProjectCtxMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left text-xs text-content-primary hover:bg-surface-tertiary/70 transition-colors flex items-center gap-2"
            >
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="5" y="5" width="9" height="9" rx="1" />
                <path d="M11 5V3a1 1 0 00-1-1H3a1 1 0 00-1 1v7a1 1 0 001 1h2" />
              </svg>
              {t('projectManager.copyPath')}
            </button>
            <div className="my-1 border-t border-chrome/30" />
            {/* Git History */}
            <button
              onClick={() => {
                setGitHistoryProjectId(gitHistoryProjectId === projectCtxMenu.projectId ? null : projectCtxMenu.projectId);
                setProjectCtxMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left text-xs text-content-primary hover:bg-surface-tertiary/70 transition-colors flex items-center gap-2"
            >
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="5" cy="4" r="2" />
                <circle cx="5" cy="12" r="2" />
                <circle cx="13" cy="8" r="2" />
                <path d="M5 6v4M7 12h4c1.1 0 2-.9 2-2" />
              </svg>
              {t('projectManager.gitHistory')}
            </button>
            {/* Project Details */}
            <button
              onClick={() => {
                setDetailProjectId(projectCtxMenu.projectId);
                setProjectCtxMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left text-xs text-content-primary hover:bg-surface-tertiary/70 transition-colors flex items-center gap-2"
            >
              <svg width="12" height="12" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="7" cy="7" r="5.5" />
                <path d="M7 6.2V10" />
                <circle cx="7" cy="4.3" r="0.01" strokeWidth="2" />
              </svg>
              {t('projectManager.projectDetails')}
            </button>
            {/* Rename */}
            <button
              onClick={() => {
                setDetailProjectId(projectCtxMenu.projectId);
                setProjectCtxMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left text-xs text-content-primary hover:bg-surface-tertiary/70 transition-colors flex items-center gap-2"
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M8.5 1.5l2 2M1 11l.7-2.8L9.2.7l2 2L3.8 10.2z" />
              </svg>
              {t('projectManager.rename')}
            </button>
            <div className="my-1 border-t border-chrome/30" />
            {/* Delete */}
            <button
              onClick={() => {
                setDetailProjectId(projectCtxMenu.projectId);
                setProjectCtxMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left text-xs text-status-error hover:bg-status-error/10 transition-colors flex items-center gap-2"
            >
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M2 4h12" />
                <path d="M5.333 4V2.667a1.333 1.333 0 011.334-1.334h2.666a1.333 1.333 0 011.334 1.334V4" />
                <path d="M12.667 4v9.333a1.333 1.333 0 01-1.334 1.334H4.667a1.333 1.333 0 01-1.334-1.334V4" />
              </svg>
              {t('projectManager.deleteProject')}
            </button>
          </div>
        </div>,
        document.body,
      )}

      {/* Worktree action menu dropdown */}
      {wtMenu && createPortal(
        <div className="fixed inset-0 z-[120]" onClick={() => setWtMenu(null)}>
          <div
            className="absolute rounded-lg border border-chrome/50 bg-surface-elevated shadow-xl py-1 min-w-[180px] animate-[dialogIn_100ms_ease-out]"
            style={{
              left: Math.min(wtMenu.x, window.innerWidth - 200),
              top: Math.min(wtMenu.y, window.innerHeight - 300),
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Open in Editor */}
            <button
              onClick={() => {
                api.projectsOpenInEditor(wtMenu.projectId, undefined, wtMenu.worktree.id);
                setWtMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left text-xs text-content-primary hover:bg-surface-tertiary/70 transition-colors flex items-center gap-2"
            >
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5.5 4L2 8l3.5 4" />
                <path d="M10.5 4L14 8l-3.5 4" />
              </svg>
              {t('projectManager.openInEditorAction')}
            </button>
            {/* Open Folder */}
            <button
              onClick={() => {
                api.projectsOpenFolder(wtMenu.projectId, wtMenu.worktree.id);
                setWtMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left text-xs text-content-primary hover:bg-surface-tertiary/70 transition-colors flex items-center gap-2"
            >
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 9v4a1 1 0 01-1 1H3a1 1 0 01-1-1V5a1 1 0 011-1h4" />
                <path d="M9 2h5v5" />
                <path d="M6 10L14 2" />
              </svg>
              {t('projectManager.revealInFinder')}
            </button>
            {/* Copy Path */}
            <button
              onClick={() => {
                navigator.clipboard.writeText(wtMenu.worktree.path);
                setWtMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left text-xs text-content-primary hover:bg-surface-tertiary/70 transition-colors flex items-center gap-2"
            >
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="5" y="5" width="9" height="9" rx="1" />
                <path d="M11 5V3a1 1 0 00-1-1H3a1 1 0 00-1 1v7a1 1 0 001 1h2" />
              </svg>
              {t('projectManager.copyPath')}
            </button>
            <div className="my-1 border-t border-chrome/30" />
            {/* Publish */}
            {!wtMenu.hasUpstream && (
              <button
                disabled={wtActionLoading === wtMenu.worktree.id}
                onClick={async () => {
                  const { projectId, worktree } = wtMenu;
                  setWtMenu(null);
                  setWtActionLoading(worktree.id);
                  try {
                    await api.gitPush(projectId, worktree.branch);
                    await refreshProjectBranchStatus(projectId);
                  } catch { /* ignore */ }
                  setWtActionLoading(null);
                }}
                className="w-full px-3 py-1.5 text-left text-xs text-content-primary hover:bg-surface-tertiary/70 transition-colors flex items-center gap-2"
              >
                <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M8 12V4" /><path d="M4 8l4-4 4 4" /></svg>
                Publish branch
              </button>
            )}
            {/* Merge */}
            <button
              disabled={wtMenu.isDirty || wtActionLoading === wtMenu.worktree.id}
              onClick={async () => {
                const { projectId, worktree } = wtMenu;
                setWtMenu(null);
                // Fetch branches for the picker
                const branchData = await api.gitListBranches(projectId);
                const branches = (branchData?.branches || []).filter(b => b !== worktree.branch);
                const project = projects.find(p => p.id === projectId);
                const defaultTarget = project?.defaultBranch || branchData?.current || 'main';
                setWtMergeError(null);
                setWtMergeDialog({
                  projectId,
                  worktree,
                  branches,
                  targetBranch: branches.includes(defaultTarget) ? defaultTarget : (branches[0] || 'main'),
                  deleteAfterMerge: true,
                });
              }}
              className="w-full px-3 py-1.5 text-left text-xs text-content-primary hover:bg-surface-tertiary/70 transition-colors flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
              title={wtMenu.isDirty ? t('projectManager.commitOrDiscard') : t('projectManager.mergeInto')}
            >
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="4" cy="4" r="1.5" /><circle cx="4" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /><line x1="4" y1="5.5" x2="4" y2="10.5" /><path d="M4 6c0 3 8 3 8 4.5" /></svg>
              Merge...
            </button>
            <div className="my-1 border-t border-chrome/30" />
            {/* Remove */}
            <button
              disabled={wtActionLoading === wtMenu.worktree.id}
              onClick={() => {
                const { projectId, worktree } = wtMenu;
                setWtMenu(null);
                setWtRemoveDialog({ projectId, worktree, deleteBranch: false, deleteFolder: false });
              }}
              className="w-full px-3 py-1.5 text-left text-xs text-status-error hover:bg-status-error/10 transition-colors flex items-center gap-2"
            >
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M2 4h12" /><path d="M5.333 4V2.667a1.333 1.333 0 011.334-1.334h2.666a1.333 1.333 0 011.334 1.334V4" /><path d="M12.667 4v9.333a1.333 1.333 0 01-1.334 1.334H4.667a1.333 1.333 0 01-1.334-1.334V4" /></svg>
              Remove worktree
            </button>
          </div>
        </div>,
        document.body,
      )}

      {/* Remove worktree confirmation dialog */}
      {wtRemoveDialog && createPortal(
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center"
          onClick={() => { if (!wtRemoveLoading) setWtRemoveDialog(null); }}
        >
          <div className="absolute inset-0 bg-surface-overlay/40 backdrop-blur-[2px]" />
          <div
            className="relative w-[400px] max-w-[90vw] rounded-xl border border-chrome/50 bg-surface-elevated shadow-2xl animate-[dialogIn_150ms_ease-out] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 pt-4 pb-3">
              <h3 className="text-sm font-semibold text-content-primary">{t('common.remove')}</h3>
              <p className="text-xs text-content-secondary mt-1">
                Remove worktree for branch <span className="font-mono font-medium text-content-primary">{wtRemoveDialog.worktree.branch}</span>?
              </p>

              <label className="flex items-center gap-2 mt-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={wtRemoveDialog.deleteFolder}
                  onChange={(e) => setWtRemoveDialog({ ...wtRemoveDialog, deleteFolder: e.target.checked, ...(!e.target.checked && { deleteBranch: false }) })}
                  disabled={wtRemoveLoading}
                  className="rounded border-chrome text-btn-primary focus:ring-btn-primary"
                />
                <span className="text-xs text-content-secondary">{t('projectManager.deleteFolder')}</span>
              </label>

              <label className={`flex items-center gap-2 mt-2 ${wtRemoveDialog.deleteFolder ? 'cursor-pointer' : 'opacity-40 cursor-not-allowed'}`}>
                <input
                  type="checkbox"
                  checked={wtRemoveDialog.deleteBranch}
                  onChange={(e) => setWtRemoveDialog({ ...wtRemoveDialog, deleteBranch: e.target.checked })}
                  disabled={wtRemoveLoading || !wtRemoveDialog.deleteFolder}
                  className="rounded border-chrome text-btn-primary focus:ring-btn-primary"
                />
                <span className="text-xs text-content-secondary">Also delete branch <span className="font-mono font-medium text-content-primary">{wtRemoveDialog.worktree.branch}</span></span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 px-4 pb-4">
              <button
                onClick={() => setWtRemoveDialog(null)}
                disabled={wtRemoveLoading}
                className="px-3 py-1.5 text-xs rounded border border-chrome text-content-tertiary hover:bg-surface-tertiary/70 transition-colors disabled:opacity-50"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={async () => {
                  setWtRemoveLoading(true);
                  try {
                    const result = await api.worktreeRemove(
                      wtRemoveDialog.projectId,
                      wtRemoveDialog.worktree.id,
                      wtRemoveDialog.deleteBranch,
                      wtRemoveDialog.deleteFolder,
                    );
                    if (result.success) {
                      removeWorktreeFromProject(wtRemoveDialog.projectId, wtRemoveDialog.worktree.id);
                    }
                    await refreshProjectBranchStatus(wtRemoveDialog.projectId);
                  } catch { /* ignore */ }
                  setWtRemoveLoading(false);
                  setWtRemoveDialog(null);
                }}
                disabled={wtRemoveLoading}
                className="px-3 py-1.5 text-xs font-medium rounded bg-status-error text-content-inverted hover:bg-status-error/80 transition-colors disabled:opacity-50"
              >
                {wtRemoveLoading ? t('projectManager.removing') : (wtRemoveDialog.deleteFolder ? t('projectManager.removeAndDelete') : t('projectManager.removeKeepFolder'))}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {/* Merge confirmation dialog */}
      {wtMergeDialog && createPortal(
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center"
          onClick={() => { if (!wtMergeLoading) setWtMergeDialog(null); }}
        >
          <div className="absolute inset-0 bg-surface-overlay/40 backdrop-blur-[2px]" />
          <div
            className="relative w-[400px] max-w-[90vw] rounded-xl border border-chrome/50 bg-surface-elevated shadow-2xl animate-[dialogIn_150ms_ease-out] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 pt-4 pb-3">
              <h3 className="text-sm font-semibold text-content-primary">{t('common.merge')}</h3>
              <p className="text-xs text-content-secondary mt-1">
                Merge <span className="font-mono font-medium text-content-primary">{wtMergeDialog.worktree.branch}</span> into:
              </p>

              {/* Target branch picker */}
              <div className="mt-2">
                <CustomSelect
                  items={wtMergeDialog.branches.map((b) => ({ value: b, label: b }))}
                  value={wtMergeDialog.targetBranch}
                  onChange={(v) => setWtMergeDialog({ ...wtMergeDialog, targetBranch: v })}
                  disabled={wtMergeLoading}
                  size="sm"
                />
              </div>

              {/* Delete after merge checkbox */}
              <label className="flex items-center gap-2 mt-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={wtMergeDialog.deleteAfterMerge}
                  onChange={(e) => setWtMergeDialog({ ...wtMergeDialog, deleteAfterMerge: e.target.checked })}
                  disabled={wtMergeLoading}
                  className="rounded border-chrome text-btn-primary focus:ring-btn-primary"
                />
                <span className="text-xs text-content-secondary">Remove worktree and delete branch after merge</span>
              </label>

              {wtMergeError && (
                <p className="text-xs text-status-error mt-2 bg-status-error/10 rounded px-2 py-1.5 break-words">
                  {wtMergeError}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 px-4 pb-4">
              <button
                onClick={() => setWtMergeDialog(null)}
                disabled={wtMergeLoading}
                className="px-3 py-1.5 text-xs rounded border border-chrome text-content-tertiary hover:bg-surface-tertiary/70 transition-colors disabled:opacity-50"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={async () => {
                  setWtMergeLoading(true);
                  setWtMergeError(null);
                  const result = await api.worktreeMerge(
                    wtMergeDialog.projectId,
                    wtMergeDialog.worktree.id,
                    wtMergeDialog.targetBranch,
                    wtMergeDialog.deleteAfterMerge,
                  );
                  setWtMergeLoading(false);
                  if (!result.success) {
                    if (result.hasConflicts) {
                      setWtConflictDialog({
                        projectId: wtMergeDialog.projectId,
                        worktree: wtMergeDialog.worktree,
                        targetBranch: wtMergeDialog.targetBranch,
                        deleteAfterMerge: wtMergeDialog.deleteAfterMerge,
                        conflictFiles: result.conflictFiles ?? [],
                      });
                      setWtMergeDialog(null);
                      return;
                    }
                    setWtMergeError(result.error || t('projectManager.mergeFailed'));
                    return;
                  }
                  if (wtMergeDialog.deleteAfterMerge) {
                    removeWorktreeFromProject(wtMergeDialog.projectId, wtMergeDialog.worktree.id);
                  }
                  setWtMergeDialog(null);
                  await refreshProjectBranchStatus(wtMergeDialog.projectId);
                }}
                disabled={wtMergeLoading}
                className="px-3 py-1.5 text-xs font-medium rounded bg-btn-primary text-content-inverted hover:bg-btn-primary-hover transition-colors disabled:opacity-50"
              >
                {wtMergeLoading ? t('projectManager.merging') : t('common.merge')}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {/* Conflict resolution dialog */}
      {wtConflictDialog && createPortal(
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center"
          onClick={() => { if (!wtConflictLoading) setWtConflictDialog(null); }}
        >
          <div className="absolute inset-0 bg-surface-overlay/40 backdrop-blur-[2px]" />
          <div
            className="relative w-[440px] max-w-[90vw] rounded-xl border border-chrome/50 bg-surface-elevated shadow-2xl animate-[dialogIn_150ms_ease-out] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 pt-4 pb-3">
              <h3 className="text-sm font-semibold text-content-primary">{t('projectManager.mergeConflicts')}</h3>
              <p className="text-xs text-content-secondary mt-1">
                Merging <span className="font-mono font-medium text-content-primary">{wtConflictDialog.worktree.branch}</span> into{' '}
                <span className="font-mono font-medium text-content-primary">{wtConflictDialog.targetBranch}</span> produced conflicts.
              </p>

              {wtConflictDialog.conflictFiles.length > 0 && (
                <div className="mt-2 rounded-md border border-status-error/30 bg-status-error/5 px-2.5 py-2 max-h-32 overflow-y-auto">
                  <p className="text-[10px] font-medium text-status-error mb-1 uppercase tracking-wide">Conflicting files</p>
                  {wtConflictDialog.conflictFiles.map((f) => (
                    <p key={f} className="text-xs font-mono text-content-secondary truncate">{f}</p>
                  ))}
                </div>
              )}

              <p className="text-xs text-content-secondary mt-3">How would you like to proceed?</p>
            </div>

            <div className="flex items-center justify-end gap-2 px-4 pb-4">
              <button
                onClick={() => setWtConflictDialog(null)}
                disabled={wtConflictLoading}
                className="px-3 py-1.5 text-xs rounded border border-chrome text-content-tertiary hover:bg-surface-tertiary/70 transition-colors disabled:opacity-50"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={async () => {
                  setWtConflictLoading(true);
                  await api.worktreeMergeAbort(wtConflictDialog.projectId);
                  setWtConflictLoading(false);
                  setWtConflictDialog(null);
                  await refreshProjectBranchStatus(wtConflictDialog.projectId);
                }}
                disabled={wtConflictLoading}
                className="px-3 py-1.5 text-xs rounded border border-chrome text-content-secondary hover:bg-surface-tertiary/70 transition-colors disabled:opacity-50"
              >
                {wtConflictLoading ? t('projectManager.aborting') : t('projectManager.abortResolve')}
              </button>
              <button
                onClick={async () => {
                  setWtConflictLoading(true);
                  try {
                    const conflictList = wtConflictDialog.conflictFiles.map(f => `  - ${f}`).join('\n');
                    const prompt = `Resolve the merge conflicts from merging branch \`${wtConflictDialog.worktree.branch}\` into \`${wtConflictDialog.targetBranch}\`.\n\nThe following files have conflicts:\n${conflictList}\n\nPlease resolve all conflicts, stage the resolved files, and complete the merge commit.`;
                    const job = await api.jobsCreate(wtConflictDialog.projectId, prompt);
                    addJob(job);
                  } catch {
                    // ignore — job creation errors are non-fatal here
                  }
                  setWtConflictLoading(false);
                  setWtConflictDialog(null);
                }}
                disabled={wtConflictLoading}
                className="px-3 py-1.5 text-xs font-medium rounded bg-btn-primary text-content-inverted hover:bg-btn-primary-hover transition-colors disabled:opacity-50"
              >
                {wtConflictLoading ? t('projectManager.startingAI') : t('projectManager.letAIResolve')}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
