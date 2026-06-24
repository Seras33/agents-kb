import { useEffect, useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useKanbanStore } from './hooks/useKanbanStore';
import { useShortcut } from './hooks/useShortcut';
import { useModifierDigitShortcut } from './hooks/useModifierDigitShortcut';
import { useLanguageSync } from './hooks/useLanguageSync';
import { KanbanBoard } from './components/KanbanBoard';
import { ProjectManager } from './components/ProjectManager';
import { JobDetailPanel } from './components/JobDetailPanel';
import { NewJobDialog } from './components/NewJobDialog';
import { SettingsDialog } from './components/SettingsDialog';
import { SettingsPage } from './components/SettingsPage';
import { SkillsPanel } from './features/skills';
import { TerminalPanel } from './features/terminal';
import { JobConversationView } from './components/JobConversationView';
import { WhatsNewDialog } from './components/WhatsNewDialog';
import { WhatsNewToast } from './components/WhatsNewToast';
import { SetupScreen } from './components/SetupScreen';
import { SplashScreen } from './components/SplashScreen';
import { Kbd } from './components/Kbd';
import { UpdateButton } from './components/UpdateButton';
import { XIcon, ChevronDownIcon, InfoCircleIcon, ArrowUpFromLineIcon, BranchIcon } from './components/Icons';
import { GitPanel } from './features/git-panel';
import { SearchInput } from './components/SearchInput';
import { IssuesList } from './components/IssuesList';
import { ResizeHandle } from './components/ResizeHandle';
import { useResizable } from './hooks/useResizable';
import { refreshAllTerminalThemes } from './features/terminal/terminalRegistry';
import { getProjectColor, getWorktreeColor, getInitials } from '../shared/types';
import { PROVIDER_CATALOG } from '../shared/providers';
import type { ProviderId, ProviderHealthStatus } from '../shared/providers';
import {
  CURSOR_MODELS_REFRESH_DEFAULT_MINUTES,
  CURSOR_MODELS_REFRESH_MIN_MINUTES,
  CURSOR_MODELS_REFRESH_MAX_MINUTES,
} from '../shared/cursor-models';

function clampCursorModelsInterval(value: number | undefined): number {
  if (!value || !Number.isFinite(value)) return CURSOR_MODELS_REFRESH_DEFAULT_MINUTES;
  return Math.min(
    CURSOR_MODELS_REFRESH_MAX_MINUTES,
    Math.max(CURSOR_MODELS_REFRESH_MIN_MINUTES, Math.round(value)),
  );
}

function applyDarkClass(isDark: boolean) {
  document.documentElement.classList.toggle('dark', isDark);
}

function applyDensityClass(density: string) {
  document.documentElement.classList.remove('density-compact', 'density-normal', 'density-comfortable');
  document.documentElement.classList.add(`density-${density}`);
}

/** Preload must run first; if `electronAPI` is missing, avoid crashing the whole module (blank window). */
function getRendererPlatform(): NodeJS.Platform {
  try {
    const api = window.electronAPI;
    if (api?.appGetPlatform) return api.appGetPlatform();
  } catch {
    /* ignore */
  }
  return 'darwin';
}

const rendererPlatform = getRendererPlatform();
const isWindows = rendererPlatform === 'win32';
const isLinux = rendererPlatform === 'linux';

export default function App() {
  useLanguageSync();
  const { t } = useTranslation();
  const cliHealthLoading = useKanbanStore((s) => s.cliHealthLoading);
  const checkProviderHealth = useKanbanStore((s) => s.checkProviderHealth);
  const providerStatuses = useKanbanStore((s) => s.providerStatuses);
  const init = useKanbanStore((s) => s.init);
  const selectedJobId = useKanbanStore((s) => s.selectedJobId);
  const jobPanelExpanded = useKanbanStore((s) => s.jobPanelExpanded);
  const showNewJobDialog = useKanbanStore((s) => s.showNewJobDialog);
  const setShowNewJobDialog = useKanbanStore((s) => s.setShowNewJobDialog);
  const showSettings = useKanbanStore((s) => s.showSettings);
  const setShowSettings = useKanbanStore((s) => s.setShowSettings);
  const showAdvancedSettings = useKanbanStore((s) => s.showAdvancedSettings);
  const setShowAdvancedSettings = useKanbanStore((s) => s.setShowAdvancedSettings);
  const showSkillsPanel = useKanbanStore((s) => s.showSkillsPanel);
  const setShowSkillsPanel = useKanbanStore((s) => s.setShowSkillsPanel);
  const setOpenProjectDetailId = useKanbanStore((s) => s.setOpenProjectDetailId);
  const promptHistoryJobId = useKanbanStore((s) => s.promptHistoryJobId);
  const showWhatsNew = useKanbanStore((s) => s.showWhatsNew);
  const whatsNewDialogOpen = useKanbanStore((s) => s.whatsNewDialogOpen);
  const whatsNewContent = useKanbanStore((s) => s.whatsNewContent);
  const whatsNewVersion = useKanbanStore((s) => s.whatsNewVersion);
  const setShowWhatsNew = useKanbanStore((s) => s.setShowWhatsNew);
  const setWhatsNewDialogOpen = useKanbanStore((s) => s.setWhatsNewDialogOpen);
  const projects = useKanbanStore((s) => s.projects);
  const selectedProjectId = useKanbanStore((s) => s.selectedProjectId);
  const selectedWorktreeId = useKanbanStore((s) => s.selectedWorktreeId);
  const selectProject = useKanbanStore((s) => s.selectProject);
  const selectWorktree = useKanbanStore((s) => s.selectWorktree);
  const toggleTerminalForProject = useKanbanStore((s) => s.toggleTerminalForProject);
  const setShowAddTerminal = useKanbanStore((s) => s.setShowAddTerminal);
  const sidebarCollapsed = useKanbanStore((s) => s.sidebarCollapsed);
  const showArchivedJobs = useKanbanStore((s) => s.showArchivedJobs);
  const setShowArchivedJobs = useKanbanStore((s) => s.setShowArchivedJobs);
  const jobSortField = useKanbanStore((s) => s.jobSortField);
  const jobSortAsc = useKanbanStore((s) => s.jobSortAsc);
  const setJobSort = useKanbanStore((s) => s.setJobSort);
  const issueSortField = useKanbanStore((s) => s.issueSortField);
  const issueSortAsc = useKanbanStore((s) => s.issueSortAsc);
  const setIssueSort = useKanbanStore((s) => s.setIssueSort);
  const jobs = useKanbanStore((s) => s.jobs);
  const activeTab = useKanbanStore((s) => s.activeTab);
  const setActiveTab = useKanbanStore((s) => s.setActiveTab);
  const selectedIssueNumber = useKanbanStore((s) => s.selectedIssueNumber);
  const issuesCache = useKanbanStore((s) => s.issuesCache);
  const openNewJobWithPrompt = useKanbanStore((s) => s.openNewJobWithPrompt);
  const theme = useKanbanStore((s) => s.settings.theme);
  const uiDensity = useKanbanStore((s) => s.settings.uiDensity);

  const sidebar = useResizable({ initialWidth: 240, minWidth: 160, maxWidth: 480, side: 'right', storageKey: 'sidebar-width' });
  const detailPanel = useResizable({ initialWidth: 480, minWidth: 320, maxWidth: 900, side: 'left', storageKey: 'detail-panel-width' });

  const applyResolvedTheme = useCallback((actual: 'light' | 'dark') => {
    applyDarkClass(actual === 'dark');
    requestAnimationFrame(() => {
      refreshAllTerminalThemes();
    });
  }, []);

  const selectedProject = useMemo(
    () => selectedProjectId ? projects.find((p) => p.id === selectedProjectId) : null,
    [projects, selectedProjectId],
  );
  const projectColor = selectedProject ? getProjectColor(selectedProject.color) : null;

  // Project quick-switcher dropdown state
  const [projectSwitcherOpen, setProjectSwitcherOpen] = useState(false);
  const projectSwitcherRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!projectSwitcherOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (projectSwitcherRef.current && !projectSwitcherRef.current.contains(e.target as Node)) {
        setProjectSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [projectSwitcherOpen]);

  // Worktree quick-switcher dropdown state
  const [worktreeSwitcherOpen, setWorktreeSwitcherOpen] = useState(false);
  const worktreeSwitcherRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!worktreeSwitcherOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (worktreeSwitcherRef.current && !worktreeSwitcherRef.current.contains(e.target as Node)) {
        setWorktreeSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [worktreeSwitcherOpen]);

  // Git panel state (commit button in header)
  const removeJob = useKanbanStore((s) => s.removeJob);
  const patchJob = useKanbanStore((s) => s.patchJob);
  const [gitPanel, setGitPanel] = useState<{
    projectId: string;
    branch: string;
    isDirty: boolean;
    hasUpstream: boolean;
    worktreeId?: string;
  } | null>(null);
  const [branchInfo, setBranchInfo] = useState<{ name: string; dirtyFiles: number; ahead: number } | null>(null);
  const [mainBranchName, setMainBranchName] = useState<string | null>(null);

  // Refresh branch info for the header chip
  const refreshBranchInfo = useCallback(async () => {
    if (!selectedProjectId || !selectedProject?.isGitRepo) { setBranchInfo(null); setMainBranchName(null); return; }
    const branches = await window.electronAPI.gitBranchesStatus(selectedProjectId);
    if (!branches) { setBranchInfo(null); setMainBranchName(null); return; }
    // Main repo branch (no worktreeId, isCurrent)
    const mainCurrent = branches.find((b) => b.isCurrent && !b.worktreeId);
    setMainBranchName(mainCurrent?.name ?? null);
    const wId = selectedWorktreeId ?? undefined;
    const current = wId ? branches.find((b) => b.worktreeId === wId) : branches.find((b) => b.isCurrent);
    if (!current) { setBranchInfo(null); return; }
    setBranchInfo({ name: current.name, dirtyFiles: current.dirtyFiles, ahead: current.ahead });
  }, [selectedProjectId, selectedProject?.isGitRepo, selectedWorktreeId]);

  useEffect(() => { void refreshBranchInfo(); }, [refreshBranchInfo]);
  useEffect(() => {
    if (!selectedProjectId || !selectedProject?.isGitRepo) return;
    const id = setInterval(() => void refreshBranchInfo(), 5000);
    return () => clearInterval(id);
  }, [selectedProjectId, selectedProject?.isGitRepo, refreshBranchInfo]);

  const openGitPanel = useCallback(async () => {
    if (!selectedProjectId || !selectedProject?.isGitRepo) return;
    const api = window.electronAPI;
    const branches = await api.gitBranchesStatus(selectedProjectId);
    if (!branches) return;
    const worktreeId = selectedWorktreeId ?? undefined;
    const current = worktreeId
      ? branches.find((b) => b.worktreeId === worktreeId)
      : branches.find((b) => b.isCurrent);
    if (!current) return;
    setGitPanel({
      projectId: selectedProjectId,
      branch: current.name,
      isDirty: current.dirtyFiles > 0,
      hasUpstream: current.hasUpstream,
      worktreeId,
    });
  }, [selectedProjectId, selectedProject?.isGitRepo, selectedWorktreeId]);

  useShortcut('openGitPanel', openGitPanel, { enabled: !!selectedProject?.isGitRepo });

  const handleGitPanelCommitted = useCallback(
    (result: { deletedJobIds?: string[]; archivedJobIds?: string[]; warning?: string }) => {
      for (const jobId of result.deletedJobIds || []) removeJob(jobId);
      for (const jobId of result.archivedJobIds || []) patchJob(jobId, { archivedAt: new Date().toISOString() });
      void refreshBranchInfo();
    },
    [removeJob, patchJob, refreshBranchInfo],
  );

  const selectedWorktree = useMemo(
    () => selectedProject?.worktrees?.find((w) => w.id === selectedWorktreeId) ?? null,
    [selectedProject, selectedWorktreeId],
  );

  const archivedCount = useMemo(() => {
    let filtered = selectedProjectId ? jobs.filter((j) => j.projectId === selectedProjectId) : jobs;
    if (selectedWorktreeId) filtered = filtered.filter((j) => j.worktreeId === selectedWorktreeId);
    return filtered.filter((j) => !!j.archivedAt).length;
  }, [jobs, selectedProjectId, selectedWorktreeId]);

  // Check all provider health on mount
  useEffect(() => {
    checkProviderHealth();
  }, [checkProviderHealth]);

  // Periodically re-fetch the Cursor model list. Interval is driven by user settings.
  const refreshCursorModels = useKanbanStore((s) => s.refreshCursorModels);
  const cursorModelsRefreshMinutes = useKanbanStore(
    (s) => s.settings?.providerSettings?.cursorModelsRefreshMinutes,
  );
  useEffect(() => {
    void refreshCursorModels();
  }, [refreshCursorModels]);
  useEffect(() => {
    const minutes = clampCursorModelsInterval(cursorModelsRefreshMinutes);
    const id = window.setInterval(() => {
      void refreshCursorModels({ force: true });
    }, minutes * 60_000);
    return () => window.clearInterval(id);
  }, [cursorModelsRefreshMinutes, refreshCursorModels]);

  // App is ready if at least one non-comingSoon provider is installed + authenticated
  const anyProviderReady = useMemo(() => {
    if (!providerStatuses) return false;
    return PROVIDER_CATALOG.some((def) => {
      if (def.comingSoon) return false;
      const s = providerStatuses[def.id];
      return s?.installed && (s.authenticated === true || s.authenticated === null);
    });
  }, [providerStatuses]);

  const cliReady = anyProviderReady;
  useEffect(() => {
    if (cliReady) {
      init().catch((err) => console.error('[App] init failed:', err));
    }
  }, [cliReady, init]);

  // Sync dark class with actual resolved theme from main process
  useEffect(() => {
    const api = window.electronAPI;
    void api.themeGetActual().then(applyResolvedTheme);
    return api.onThemeChanged(applyResolvedTheme);
  }, [applyResolvedTheme, theme]);

  // Apply UI density class
  useEffect(() => {
    applyDensityClass(uiDensity ?? 'normal');
  }, [uiDensity]);

  const toggleNewJob = useCallback(() => {
    if (projects.length === 0) return;
    if (activeTab === 'issues' && selectedIssueNumber && selectedProjectId) {
      const cached = issuesCache[selectedProjectId];
      const issue = cached?.issues.find((i) => i.number === selectedIssueNumber);
      if (issue && cached?.repoInfo) {
        const body = issue.body ? `\n\n${issue.body}` : '';
        const prompt = `Issue #${issue.number}: ${issue.title}\n${issue.htmlUrl}${body}`;
        openNewJobWithPrompt(prompt, { number: issue.number, title: issue.title, owner: cached.repoInfo.owner, repo: cached.repoInfo.repo });
        return;
      }
    }
    setShowNewJobDialog(!showNewJobDialog);
  }, [projects.length, setShowNewJobDialog, showNewJobDialog, activeTab, selectedIssueNumber, selectedProjectId, issuesCache, openNewJobWithPrompt]);

  useShortcut('newJob', toggleNewJob, { enabled: projects.length > 0 });

  const toggleSettings = useCallback(() => setShowSettings(!showSettings), [setShowSettings, showSettings]);
  useShortcut('openSettings', toggleSettings);

  const toggleAdvancedSettings = useCallback(
    () => setShowAdvancedSettings(!showAdvancedSettings),
    [setShowAdvancedSettings, showAdvancedSettings],
  );
  useShortcut('openAdvancedSettings', toggleAdvancedSettings);

  const terminalTabs = useKanbanStore((s) => s.terminalTabs);
  const terminalExpanded = useKanbanStore((s) => s.terminalExpanded);
  const setTerminalExpanded = useKanbanStore((s) => s.setTerminalExpanded);

  const toggleTerminalShortcut = useCallback(() => {
    if (selectedProjectId) {
      toggleTerminalForProject(selectedProjectId);
    } else if (terminalTabs.length > 0) {
      // No project selected — just toggle the panel
      setTerminalExpanded(!terminalExpanded);
    } else {
      // No terminals at all — open the new terminal dialog
      setTerminalExpanded(true);
      setShowAddTerminal(true);
    }
  }, [selectedProjectId, toggleTerminalForProject, terminalTabs.length, terminalExpanded, setTerminalExpanded, setShowAddTerminal]);
  useShortcut('toggleTerminal', toggleTerminalShortcut);

  const openNewTerminal = useCallback(() => setShowAddTerminal(true), [setShowAddTerminal]);
  useShortcut('newTerminal', openNewTerminal);

  const setSidebarCollapsed = useKanbanStore((s) => s.setSidebarCollapsed);
  const toggleSidebar = useCallback(() => setSidebarCollapsed(!sidebarCollapsed), [setSidebarCollapsed, sidebarCollapsed]);
  useShortcut('toggleSidebar', toggleSidebar);

  const switchViewTab = useCallback(
    (index: number) => {
      if (index === 1) setActiveTab('kanban');
      else if (index === 2) setActiveTab('issues');
    },
    [setActiveTab],
  );
  useModifierDigitShortcut('switchViewTab', switchViewTab, { enabled: !!selectedProject?.isGitRepo });

  const cycleViewTab = useCallback(
    () => setActiveTab(activeTab === 'kanban' ? 'issues' : 'kanban'),
    [activeTab, setActiveTab],
  );
  useShortcut('cycleViewTab', cycleViewTab, { enabled: !!selectedProject?.isGitRepo });

  // Wire native menu actions to renderer-side handlers
  useEffect(() => {
    const api = window.electronAPI;
    const cleanups = [
      api.onMenuNewJob(() => toggleNewJob()),
      api.onMenuOpenSettings(() => toggleSettings()),
      api.onMenuOpenAdvancedSettings(() => toggleAdvancedSettings()),
      api.onMenuToggleSidebar(() => toggleSidebar()),
      api.onMenuToggleTerminal(() => toggleTerminalShortcut()),
      api.onMenuOpenGitPanel(() => void openGitPanel()),
      api.onMenuSearch(() => {
        // Focus the search input via DOM query — SearchInput owns the ref
        const input = document.querySelector<HTMLInputElement>('input[type="text"][placeholder]');
        if (input) requestAnimationFrame(() => input.focus());
      }),
      api.onMenuCheckForUpdates(() => void api.updaterCheck()),
    ];
    return () => cleanups.forEach((fn) => fn());
  }, [toggleNewJob, toggleSettings, toggleAdvancedSettings, toggleSidebar, toggleTerminalShortcut, openGitPanel]);

  // Show splash screen during initial health check
  if (providerStatuses === null && cliHealthLoading) {
    return <SplashScreen />;
  }

  // Show setup screen if no provider is ready
  if (!cliReady) {
    return (
      <SetupScreen
        providerStatuses={providerStatuses ?? {}}
        onRetry={checkProviderHealth}
        loading={cliHealthLoading}
      />
    );
  }

  return (
    <div className="flex h-full">
      {/* Sidebar */}
      <ProjectManager width={sidebar.width} />
      {!sidebarCollapsed && <ResizeHandle onMouseDown={sidebar.onMouseDown} side="right" />}

      {/* Main board area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Drag region / title bar */}
        <div
          className="h-10 flex items-center px-3 shrink-0 relative"
          style={{ WebkitAppRegion: 'drag', ...((isWindows || isLinux) ? { paddingRight: 140 } : {}), ...(sidebarCollapsed && !isWindows && !isLinux ? { paddingLeft: 40 } : {}) } as React.CSSProperties}
        >
          <div className="flex-1" />

          {/* Center: search (absolutely centered) */}
          {!showAdvancedSettings && (
            <div className="absolute left-1/2 -translate-x-1/2" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
              <SearchInput />
            </div>
          )}

          {/* Right: action buttons */}
          {!showAdvancedSettings && (
            <div className="flex items-center gap-2 flex-1 justify-end" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
              <UpdateButton />
            </div>
          )}
        </div>

        {/* Project name + tabs row (below title bar) */}
        {!showAdvancedSettings && (
          <div className="flex items-center gap-2 px-3 pb-1 shrink-0">
            {/* Project quick-switcher dropdown */}
            <div className="relative" ref={projectSwitcherRef}>
              <button
                onClick={() => setProjectSwitcherOpen((o) => !o)}
                className="flex items-center gap-1.5 px-1.5 py-0.5 -ml-1.5 rounded hover:bg-surface-tertiary/60 transition-colors duration-150 group"
              >
                {selectedProject ? (
                  <>
                    <span
                      className="inline-flex items-center justify-center w-4 h-4 rounded-full shrink-0 text-[7px] font-bold leading-none text-white"
                      style={{ backgroundColor: projectColor! }}
                    >{getInitials(selectedProject.name)}</span>
                    <span className="text-xs font-semibold text-content-primary tracking-wide truncate max-w-[200px]">
                      {selectedProject.name}
                    </span>
                  </>
                ) : (
                  <span className="text-xs font-medium text-content-tertiary">
                    {t('kanban.allProjects')}
                  </span>
                )}
                <ChevronDownIcon size={10} className="text-content-tertiary group-hover:text-content-secondary transition-colors" />
              </button>
              {projectSwitcherOpen && (
                <div className="absolute top-full left-0 mt-1 z-50 min-w-[180px] max-w-[260px] py-1 rounded-lg border border-border-primary bg-surface-primary shadow-lg">
                  <button
                    onClick={() => { selectProject(null); setProjectSwitcherOpen(false); }}
                    className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs text-left transition-colors ${!selectedProjectId ? 'text-content-primary bg-surface-tertiary/60 font-semibold' : 'text-content-secondary hover:bg-surface-tertiary/40'
                      }`}
                  >
                    {t('kanban.allProjects')}
                  </button>
                  {projects.map((p) => {
                    const color = getProjectColor(p.color);
                    const isActive = p.id === selectedProjectId;
                    return (
                      <button
                        key={p.id}
                        onClick={() => { selectProject(p.id); setProjectSwitcherOpen(false); }}
                        className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs text-left transition-colors ${isActive ? 'text-content-primary bg-surface-tertiary/60 font-semibold' : 'text-content-secondary hover:bg-surface-tertiary/40'
                          }`}
                      >
                        <span className="inline-flex items-center justify-center w-4 h-4 rounded-full shrink-0 text-[7px] font-bold leading-none text-white" style={{ backgroundColor: color }}>{getInitials(p.name)}</span>
                        <span className="truncate">{p.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            {/* Worktree quick-switcher dropdown */}
            {selectedProject && selectedProject.worktrees && selectedProject.worktrees.length > 0 && (
              <>
                <span className="text-content-quaternary text-xs select-none">/</span>
                <div className="relative" ref={worktreeSwitcherRef}>
                  <button
                    onClick={() => setWorktreeSwitcherOpen((o) => !o)}
                    className="flex items-center gap-1.5 px-1.5 py-0.5 rounded hover:bg-surface-tertiary/60 transition-colors duration-150 group"
                  >
                    {selectedWorktree ? (
                      <>
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: getWorktreeColor(selectedProject.worktrees!.indexOf(selectedWorktree)) }}
                        />
                        <span className="text-xs font-semibold text-content-primary tracking-wide truncate max-w-[160px]">
                          {selectedWorktree.label || selectedWorktree.branch}
                        </span>
                      </>
                    ) : (
                      <span className="text-xs font-medium text-content-tertiary">
                        {t('kanban.allWorktrees')}
                      </span>
                    )}
                    <ChevronDownIcon size={10} className="text-content-tertiary group-hover:text-content-secondary transition-colors" />
                  </button>
                  {worktreeSwitcherOpen && (
                    <div className="absolute top-full left-0 mt-1 z-50 min-w-[180px] max-w-[260px] py-1 rounded-lg border border-border-primary bg-surface-primary shadow-lg">
                      <button
                        onClick={() => { selectWorktree(selectedProject!.id, null); setWorktreeSwitcherOpen(false); }}
                        className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs text-left transition-colors ${!selectedWorktreeId ? 'text-content-primary bg-surface-tertiary/60 font-semibold' : 'text-content-secondary hover:bg-surface-tertiary/40'
                          }`}
                      >
                        {t('kanban.allWorktrees')}
                      </button>
                      {mainBranchName && (
                        <button
                          onClick={() => { selectWorktree(selectedProject!.id, null); setWorktreeSwitcherOpen(false); }}
                          className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-left text-content-tertiary hover:bg-surface-tertiary/40 transition-colors"
                        >
                          <BranchIcon size={10} className="shrink-0 text-content-quaternary" />
                          <span className="truncate">{mainBranchName}</span>
                          <span className="ml-auto text-[10px] text-content-quaternary">{t('kanban.mainLabel')}</span>
                        </button>
                      )}
                      <div className="my-1 border-t border-border-secondary" />
                      {selectedProject.worktrees!.map((wt, idx) => {
                        const wtColor = getWorktreeColor(idx);
                        const isActive = wt.id === selectedWorktreeId;
                        return (
                          <button
                            key={wt.id}
                            onClick={() => { selectWorktree(selectedProject!.id, wt.id); setWorktreeSwitcherOpen(false); }}
                            className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs text-left transition-colors ${isActive ? 'text-content-primary bg-surface-tertiary/60 font-semibold' : 'text-content-secondary hover:bg-surface-tertiary/40'
                              }`}
                          >
                            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: wtColor }} />
                            <span className="truncate">{wt.label || wt.branch}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
            {selectedProject && selectedProject.isGitRepo && (
              <div className="flex items-center gap-0.5 ml-1">
                <button
                  onClick={() => setActiveTab('kanban')}
                  className={`text-xs px-2 py-0.5 rounded font-medium transition-colors ${activeTab === 'kanban'
                      ? 'text-content-primary bg-surface-tertiary'
                      : 'text-content-tertiary hover:text-content-secondary'
                    }`}
                >
                  {t('kanban.kanbanTab')}
                </button>
                <button
                  onClick={() => setActiveTab('issues')}
                  className={`text-xs px-2 py-0.5 rounded font-medium transition-colors ${activeTab === 'issues'
                      ? 'text-content-primary bg-surface-tertiary'
                      : 'text-content-tertiary hover:text-content-secondary'
                    }`}
                >
                  {t('kanban.issuesTab')}
                </button>
              </div>
            )}
            <div className="flex-1" />
            <div className="flex items-center gap-1">
              <span className="text-[11px] text-content-tertiary mr-0.5">{t('kanban.sort.label')}</span>
              {activeTab === 'issues' ? (
                <select
                  value={issueSortField}
                  onChange={(e) => setIssueSort(e.target.value as 'createdAt' | 'updatedAt', issueSortAsc)}
                  className="text-[11px] pl-1.5 pr-5 py-0.5 rounded border border-chrome/40 bg-surface-elevated text-content-secondary appearance-none cursor-pointer focus:outline-none focus:ring-1 focus:ring-focus-ring/40"
                  style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 24 24' fill='none' stroke='%23999' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E")`, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 4px center' }}
                >
                  <option value="createdAt">{t('kanban.sort.createdAt')}</option>
                  <option value="updatedAt">{t('kanban.sort.updatedAt')}</option>
                </select>
              ) : (
                <select
                  value={jobSortField}
                  onChange={(e) => setJobSort(e.target.value as 'completedAt' | 'createdAt' | 'title', jobSortAsc)}
                  className="text-[11px] pl-1.5 pr-5 py-0.5 rounded border border-chrome/40 bg-surface-elevated text-content-secondary appearance-none cursor-pointer focus:outline-none focus:ring-1 focus:ring-focus-ring/40"
                  style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 24 24' fill='none' stroke='%23999' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E")`, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 4px center' }}
                >
                  <option value="completedAt">{t('kanban.sort.completedAt')}</option>
                  <option value="createdAt">{t('kanban.sort.createdAt')}</option>
                  <option value="title">{t('kanban.sort.title')}</option>
                </select>
              )}
              <button
                onClick={() => activeTab === 'issues'
                  ? setIssueSort(issueSortField, !issueSortAsc)
                  : setJobSort(jobSortField, !jobSortAsc)
                }
                className="text-content-tertiary hover:text-content-secondary p-0.5 rounded hover:bg-surface-tertiary/50 transition-colors"
                title={(activeTab === 'issues' ? issueSortAsc : jobSortAsc) ? t('kanban.sort.ascending') : t('kanban.sort.descending')}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                  className={`transition-transform ${(activeTab === 'issues' ? issueSortAsc : jobSortAsc) ? '' : 'rotate-180'}`}
                >
                  <path d="M12 5v14M5 12l7-7 7 7" />
                </svg>
              </button>
            </div>
            {archivedCount > 0 && activeTab !== 'issues' && (
              <button
                onClick={() => setShowArchivedJobs(!showArchivedJobs)}
                className={`text-xs px-2.5 py-1 rounded-md font-medium transition-colors ${showArchivedJobs
                  ? 'bg-surface-tertiary text-content-secondary'
                  : 'text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/50'
                  }`}
                title={showArchivedJobs ? t('kanban.hideArchived') : t('kanban.showArchived')}
              >
                <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="inline-block mr-1 -mt-px">
                  <path d="M2 3h12v2H2zM3 5v8a1 1 0 001 1h8a1 1 0 001-1V5" />
                  <path d="M6 8h4" />
                </svg>
                {showArchivedJobs ? t('kanban.hide') : t('kanban.show')} {t('jobCard.archived').toLowerCase()} ({archivedCount})
              </button>
            )}
            <button
              onClick={() => setShowNewJobDialog(true)}
              disabled={projects.length === 0}
              className="text-xs px-3 py-1 rounded-md bg-btn-primary text-content-inverted font-medium hover:bg-btn-primary-hover disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {t('kanban.newJob')}<Kbd shortcutId="newJob" />
            </button>
            {selectedProjectId && (
              <>
                {selectedProject?.isGitRepo && branchInfo && (
                  <button
                    onClick={openGitPanel}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-surface-tertiary/60 text-content-tertiary hover:text-content-secondary transition-colors"
                    title={`${t('gitPanel.commit')} (${branchInfo.name})   ⌘K`}
                  >
                    <ArrowUpFromLineIcon size={12} />
                    <span className="text-[10px] font-medium max-w-[100px] truncate">{branchInfo.name}</span>
                    {branchInfo.dirtyFiles > 0 && (
                      <span className="text-[10px] font-semibold text-semantic-warning">±{branchInfo.dirtyFiles}</span>
                    )}
                    {branchInfo.ahead > 0 && (
                      <span className="text-[10px] font-semibold text-column-development">{branchInfo.ahead}↑</span>
                    )}
                  </button>
                )}
                <button
                  onClick={() => {
                    window.electronAPI.projectsOpenInEditor(selectedProjectId!, undefined, selectedWorktreeId || undefined);
                  }}
                  className="p-1 rounded hover:bg-surface-tertiary/60 text-content-tertiary hover:text-content-secondary transition-colors"
                  title={t('projectManager.openInEditorAction')}
                >
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5.5 4L2 8l3.5 4" />
                    <path d="M10.5 4L14 8l-3.5 4" />
                  </svg>
                </button>
                <button
                  onClick={() => setOpenProjectDetailId(selectedProjectId)}
                  className="p-1 rounded hover:bg-surface-tertiary/60 text-content-tertiary hover:text-content-secondary transition-colors"
                  title={t('projectManager.projectDetails')}
                >
                  <InfoCircleIcon size={14} />
                </button>
              </>
            )}
          </div>
        )}
        {showAdvancedSettings && (
          <div className="flex items-center gap-2 px-3 pb-1 shrink-0">
            <span className="text-sm font-medium text-content-primary">
              {t('kanban.settingsTab')}
            </span>
          </div>
        )}

        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 flex min-h-0">
            {showAdvancedSettings ? (
              <SettingsPage onClose={() => setShowAdvancedSettings(false)} />
            ) : activeTab === 'issues' && selectedProjectId ? (
              <IssuesList />
            ) : (
              <>
                {!(selectedJobId && jobPanelExpanded) && <KanbanBoard />}
                {selectedJobId && !jobPanelExpanded && <ResizeHandle onMouseDown={detailPanel.onMouseDown} side="left" />}
                {selectedJobId && <JobDetailPanel width={detailPanel.width} />}
              </>
            )}
          </div>
          <TerminalPanel />
        </div>
      </div>

      {/* Modals */}
      {gitPanel && selectedProject && (
        <GitPanel
          projectId={gitPanel.projectId}
          branch={gitPanel.branch}
          projectName={selectedProject.name}
          projectColor={getProjectColor(selectedProject.color)}
          isDirty={gitPanel.isDirty}
          hasUpstream={gitPanel.hasUpstream}
          worktreeId={gitPanel.worktreeId}
          onClose={() => { setGitPanel(null); void refreshBranchInfo(); }}
          onCommitted={handleGitPanelCommitted}
          onPushed={() => void refreshBranchInfo()}
          onBranchDeleted={() => void refreshBranchInfo()}
        />
      )}
      {showNewJobDialog && <NewJobDialog />}
      {showSettings && <SettingsDialog onClose={() => setShowSettings(false)} />}
      {showSkillsPanel && <SkillsPanel onClose={() => setShowSkillsPanel(false)} />}
      {promptHistoryJobId && <JobConversationView />}
      {showWhatsNew && whatsNewContent && whatsNewVersion && (
        <WhatsNewToast
          version={whatsNewVersion}
          onView={() => {
            setShowWhatsNew(false);
            setWhatsNewDialogOpen(true);
          }}
          onDismiss={() => setShowWhatsNew(false)}
        />
      )}
      {whatsNewDialogOpen && whatsNewContent && whatsNewVersion && (
        <WhatsNewDialog
          version={whatsNewVersion}
          content={whatsNewContent}
          onClose={() => setWhatsNewDialogOpen(false)}
        />
      )}
    </div>
  );
}
