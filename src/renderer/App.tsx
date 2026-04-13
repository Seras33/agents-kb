import { useEffect, useCallback, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useKanbanStore } from './hooks/useKanbanStore';
import { useShortcut } from './hooks/useShortcut';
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
import { XIcon } from './components/Icons';
import { SearchInput } from './components/SearchInput';
import { IssuesList } from './components/IssuesList';
import { ResizeHandle } from './components/ResizeHandle';
import { useResizable } from './hooks/useResizable';
import { refreshAllTerminalThemes } from './features/terminal/terminalRegistry';
import { getProjectColor } from '../shared/types';
import { PROVIDER_CATALOG } from '../shared/providers';
import type { ProviderId, ProviderHealthStatus } from '../shared/providers';

function applyDarkClass(isDark: boolean) {
  document.documentElement.classList.toggle('dark', isDark);
}

const isWindows = window.electronAPI.appGetPlatform() === 'win32';
const isLinux = window.electronAPI.appGetPlatform() === 'linux';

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
  const toggleTerminalForProject = useKanbanStore((s) => s.toggleTerminalForProject);
  const setShowAddTerminal = useKanbanStore((s) => s.setShowAddTerminal);
  const sidebarCollapsed = useKanbanStore((s) => s.sidebarCollapsed);
  const showArchivedJobs = useKanbanStore((s) => s.showArchivedJobs);
  const setShowArchivedJobs = useKanbanStore((s) => s.setShowArchivedJobs);
  const jobs = useKanbanStore((s) => s.jobs);
  const activeTab = useKanbanStore((s) => s.activeTab);
  const setActiveTab = useKanbanStore((s) => s.setActiveTab);
  const theme = useKanbanStore((s) => s.settings.theme);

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

  const archivedCount = useMemo(() => {
    let filtered = selectedProjectId ? jobs.filter((j) => j.projectId === selectedProjectId) : jobs;
    if (selectedWorktreeId) filtered = filtered.filter((j) => j.worktreeId === selectedWorktreeId);
    return filtered.filter((j) => !!j.archivedAt).length;
  }, [jobs, selectedProjectId, selectedWorktreeId]);

  // Check all provider health on mount
  useEffect(() => {
    checkProviderHealth();
  }, [checkProviderHealth]);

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

  const toggleNewJob = useCallback(() => {
    if (projects.length > 0) setShowNewJobDialog(!showNewJobDialog);
  }, [projects.length, setShowNewJobDialog, showNewJobDialog]);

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
              <UpdateButton />
              <button
                onClick={() => setShowNewJobDialog(true)}
                disabled={projects.length === 0}
                className="text-xs px-3 py-1 rounded-md bg-btn-primary text-content-inverted font-medium hover:bg-btn-primary-hover disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                {t('kanban.newJob')}<Kbd shortcutId="newJob" />
              </button>
            </div>
          )}
        </div>

        {/* Project name + tabs row (below title bar) */}
        {!showAdvancedSettings && (
          <div className="flex items-center gap-2 px-3 pb-1 shrink-0">
            {selectedProject ? (
              <div className="flex items-center gap-1.5">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: projectColor! }}
                />
                <span className="text-xs font-semibold text-content-primary tracking-wide truncate max-w-[200px]">
                  {selectedProject.name}
                </span>
                <button
                  onClick={() => selectProject(null)}
                  className="w-4 h-4 flex items-center justify-center rounded text-content-tertiary hover:text-content-primary hover:bg-surface-tertiary/80 transition-colors duration-150"
                  title={t('kanban.clearProjectFilter')}
                >
                  <XIcon size={9} />
                </button>
              </div>
            ) : (
              <span className="text-sm font-medium text-content-tertiary">
                {t('kanban.allProjects')}
              </span>
            )}
            {selectedProject && selectedProject.isGitRepo && (
              <div className="flex items-center gap-0.5 ml-1">
                <button
                  onClick={() => setActiveTab('kanban')}
                  className={`text-xs px-2 py-0.5 rounded font-medium transition-colors ${
                    activeTab === 'kanban'
                      ? 'text-content-primary bg-surface-tertiary'
                      : 'text-content-tertiary hover:text-content-secondary'
                  }`}
                >
                  {t('kanban.kanbanTab')}
                </button>
                <button
                  onClick={() => setActiveTab('issues')}
                  className={`text-xs px-2 py-0.5 rounded font-medium transition-colors ${
                    activeTab === 'issues'
                      ? 'text-content-primary bg-surface-tertiary'
                      : 'text-content-tertiary hover:text-content-secondary'
                  }`}
                >
                  {t('kanban.issuesTab')}
                </button>
              </div>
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
