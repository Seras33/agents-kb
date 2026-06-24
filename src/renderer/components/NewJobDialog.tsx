import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useKanbanStore } from '../hooks/useKanbanStore';
import { useElectronAPI } from '../hooks/useElectronAPI';
import { useShortcut } from '../hooks/useShortcut';
import { useImageAttachment } from '../hooks/useImageAttachment';
import { Kbd } from './Kbd';
import { SegmentedPicker } from './SegmentedPicker';
import { CompactSelect } from './CompactSelect';
import { MentionTextarea } from './MentionInput';
import { ImageAttachmentBar } from './ImageAttachmentBar';
import { ProjectSelect, type ProjectSelectHandle } from './ProjectSelect';
import { CustomSelect } from './CustomSelect';
import { AdvancedPromptEditor } from './AdvancedPromptEditor';
import { Input } from './Input';
import { getEffortOptionsForThinking, getProjectColor, getThinkingModeOptionsForModel, normalizeEffortForThinking, PROVIDER_CATALOG, toCursorModelOptions, toCodexModelOptions, toAntigravityModelOptions } from '../types/index';
import type { ModelChoice, EffortLevel, ThinkingMode, ProviderId, JobDependencyGate } from '../types/index';

export function NewJobDialog() {
  const { t } = useTranslation();
  const projects = useKanbanStore((s) => s.projects);
  const jobs = useKanbanStore((s) => s.jobs);
  const addJob = useKanbanStore((s) => s.addJob);
  const setShowNewJobDialog = useKanbanStore((s) => s.setShowNewJobDialog);
  const filteredProjectId = useKanbanStore((s) => s.selectedProjectId);
  const storeWorktreeId = useKanbanStore((s) => s.selectedWorktreeId);
  const settings = useKanbanStore((s) => s.settings);
  const availableModels = useKanbanStore((s) => s.availableModels);
  const newJobInitialPrompt = useKanbanStore((s) => s.newJobInitialPrompt);
  const newJobIssueInfo = useKanbanStore((s) => s.newJobIssueInfo);
  const newJobQueueAfter = useKanbanStore((s) => s.newJobQueueAfter);
  const api = useElectronAPI();

  const [selectedProjectId, setSelectedProjectId] = useState(newJobQueueAfter?.projectId || filteredProjectId || projects[0]?.id || '');
  const [prompt, setPrompt] = useState(newJobInitialPrompt || '');
  const [submitting, setSubmitting] = useState(false);
  const [skipPlanning, setSkipPlanning] = useState(true);
  const imageAttachment = useImageAttachment();
  const [branches, setBranches] = useState<string[]>([]);
  const [currentBranch, setCurrentBranch] = useState('');
  const [selectedBranch, setSelectedBranch] = useState('');
  const [loadingBranches, setLoadingBranches] = useState(false);
  const [isCreatingBranch, setIsCreatingBranch] = useState(false);
  const [isCreatingWorktree, setIsCreatingWorktree] = useState(false);
  const [worktreeFromExisting, setWorktreeFromExisting] = useState(false);
  const [worktreeExistingBranch, setWorktreeExistingBranch] = useState('');
  const [remoteBranches, setRemoteBranches] = useState<string[]>([]);
  const [loadingRemoteBranches, setLoadingRemoteBranches] = useState(false);
  const [newBranchName, setNewBranchName] = useState('');
  const [branchError, setBranchError] = useState('');
  const [orphanWorktrees, setOrphanWorktrees] = useState<{ path: string; branch: string }[]>([]);
  const [selectedOrphanPath, setSelectedOrphanPath] = useState('');
  // Map of branch name → worktreeId (branches that have an existing worktree)
  const [worktreeBranches, setWorktreeBranches] = useState<Record<string, string>>({});
  // The worktreeId to use for the job (auto-set when selecting a worktree branch)
  const [selectedWorktreeId, setSelectedWorktreeId] = useState<string | undefined>(newJobQueueAfter?.worktreeId ?? storeWorktreeId ?? undefined);
  const providerStatuses = useKanbanStore((s) => s.providerStatuses);
  // Resolve default provider: explicit setting > first available > 'claude'
  const resolvedDefaultProvider = useMemo(() => {
    if (settings.providerSettings?.defaultProvider) return settings.providerSettings.defaultProvider;
    if (!providerStatuses) return 'claude' as ProviderId;
    const firstAvailable = PROVIDER_CATALOG.find((p) => {
      if (p.comingSoon) return false;
      const s = providerStatuses[p.id];
      return s?.installed && s?.authenticated;
    });
    return (firstAvailable?.id || 'claude') as ProviderId;
  }, [settings.providerSettings?.defaultProvider, providerStatuses]);
  const defaultProvider = resolvedDefaultProvider;
  const [selectedProvider, setSelectedProvider] = useState<ProviderId>(defaultProvider);
  const [selectedCursorModel, setSelectedCursorModel] = useState(settings.providerSettings?.cursorModel || 'auto');
  const [selectedCodexModel, setSelectedCodexModel] = useState(settings.providerSettings?.codexModel || 'auto');
  const [selectedAntigravityModel, setSelectedAntigravityModel] = useState(settings.providerSettings?.antigravityModel || 'auto');
  const cursorModels = useKanbanStore((s) => s.cursorModels);
  const showAllCursorModels = settings.providerSettings?.showAllCursorModels === true;
  const cursorModelOptions = useMemo(
    () => toCursorModelOptions(cursorModels, selectedCursorModel, { featuredOnly: !showAllCursorModels }),
    [cursorModels, selectedCursorModel, showAllCursorModels],
  );
  const codexModelOptions = useMemo(
    () => toCodexModelOptions(selectedCodexModel),
    [selectedCodexModel],
  );
  const antigravityModelOptions = useMemo(
    () => toAntigravityModelOptions(selectedAntigravityModel),
    [selectedAntigravityModel],
  );
  const [selectedModel, setSelectedModel] = useState<ModelChoice>(settings.defaultModel);
  const [selectedThinkingMode, setSelectedThinkingMode] = useState<ThinkingMode>(settings.defaultThinkingMode);
  const [selectedEffort, setSelectedEffort] = useState<EffortLevel | undefined>(settings.defaultEffort);

  // Providers that are installed and authenticated
  const availableProviders = useMemo(() => {
    if (!providerStatuses) return PROVIDER_CATALOG.filter((p) => p.id === 'claude');
    return PROVIDER_CATALOG.filter((p) => {
      if (p.comingSoon) return false;
      const s = providerStatuses[p.id];
      if (!s?.installed) return false;
      if (p.authType === 'interactive' && !s.authenticated) return false;
      if (p.authType === 'api-key' && !s.authenticated) return false;
      return true;
    });
  }, [providerStatuses]);

  const providerPickerOptions = useMemo(() =>
    availableProviders.map((p) => ({ value: p.id, label: p.name, description: p.description })),
    [availableProviders],
  );

  const currentModelOption = availableModels.find((m) => m.value === selectedModel);
  const thinkingModeOptions = getThinkingModeOptionsForModel(currentModelOption);
  const effortOptions = getEffortOptionsForThinking(currentModelOption, selectedThinkingMode);
  const normalizedSelectedEffort = normalizeEffortForThinking(currentModelOption, selectedThinkingMode, selectedEffort);
  const [error, setError] = useState('');
  const [dependsOnJobId, setDependsOnJobId] = useState(newJobQueueAfter?.jobId || '');
  const [dependencyGate, setDependencyGate] = useState<JobDependencyGate>('completed');
  const hideDependencySection = !!newJobQueueAfter && dependsOnJobId === newJobQueueAfter.jobId;
  const [showExpandedPrompt, setShowExpandedPrompt] = useState(false);
  const isFromIssue = !!newJobIssueInfo;
  const [promptExpanded, setPromptExpanded] = useState(false);
  const [advancedExpanded, setAdvancedExpanded] = useState(false);
  const [showAIControls, setShowAIControls] = useState(false);
  const [optionsExpanded, setOptionsExpanded] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const projectSelectRef = useRef<ProjectSelectHandle>(null);
  const branchSelectRef = useRef<HTMLDivElement>(null);

  const togglePlan = useCallback(() => setSkipPlanning((v) => !v), []);

  const CREATE_BRANCH_VALUE = '__create_new__';

  /** Derive a git branch name from a GitHub issue number + title */
  const issueToBranchName = (num: number, title: string): string => {
    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50)
      .replace(/-+$/, '');
    return `${num}-${slug}`;
  };

  const newBranchInputRef = useRef<HTMLInputElement>(null);

  const validateBranchName = (name: string): string | null => {
    if (!name.trim()) return t('newJob.branchRequired');
    if (/\s/.test(name)) return t('newJob.branchNoSpaces');
    if (name.startsWith('-')) return t('newJob.branchNoDash');
    if (name.includes('..')) return t('newJob.branchNoDots');
    if (/[~^:\\]/.test(name)) return t('newJob.branchInvalidChars');
    if (name.endsWith('.lock')) return t('newJob.branchNoLock');
    if (/[./]$/.test(name)) return t('newJob.branchNoTrailing');
    if (branches.includes(name)) return t('newJob.branchExists');
    return null;
  };

  const dependencyCandidates = useMemo(() => {
    if (!selectedProjectId) return [];
    return jobs
      .filter((j) => j.projectId === selectedProjectId && !j.archivedAt && j.column !== 'done'
        && (selectedWorktreeId ? j.worktreeId === selectedWorktreeId : !j.worktreeId))
      .slice()
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [jobs, selectedProjectId, selectedWorktreeId]);

  useEffect(() => {
    if (normalizedSelectedEffort !== selectedEffort) {
      setSelectedEffort(normalizedSelectedEffort);
    }
  }, [normalizedSelectedEffort, selectedEffort]);

  const projectResetMounted = useRef(false);
  useEffect(() => {
    if (!projectResetMounted.current) {
      projectResetMounted.current = true;
      return;
    }
    setDependsOnJobId('');
    setDependencyGate('completed');
  }, [selectedProjectId]);

  useEffect(() => {
    if (!selectedProjectId) {
      setBranches([]);
      setCurrentBranch('');
      setSelectedBranch('');
      setWorktreeBranches({});
      setSelectedWorktreeId(undefined);
      return;
    }
    let cancelled = false;
    setLoadingBranches(true);
    api.gitListBranches(selectedProjectId).then((result) => {
      if (cancelled) return;
      setLoadingBranches(false);
      if (!result) {
        setBranches([]);
        setCurrentBranch('');
        setSelectedBranch('');
        setWorktreeBranches({});
        return;
      }
      setBranches(result.branches);
      setCurrentBranch(result.current);
      setWorktreeBranches(result.worktreeBranches || {});

      // If a worktree was selected in sidebar, pre-select its branch
      const project = projects.find((p) => p.id === selectedProjectId);
      if (storeWorktreeId && project?.worktrees) {
        const wt = project.worktrees.find(w => w.id === storeWorktreeId);
        if (wt && result.branches.includes(wt.branch)) {
          setSelectedBranch(wt.branch);
          setSelectedWorktreeId(wt.id);
          return;
        }
      }

      const defaultBranch = project?.defaultBranch;
      if (defaultBranch && result.branches.includes(defaultBranch)) {
        setSelectedBranch(defaultBranch);
      } else {
        setSelectedBranch(result.current);
      }
      // Auto-set worktreeId if the default/current branch has a worktree
      const branchToCheck = defaultBranch && result.branches.includes(defaultBranch) ? defaultBranch : result.current;
      const wtBranches = result.worktreeBranches || {};
      setSelectedWorktreeId(wtBranches[branchToCheck] || undefined);
    });
    return () => { cancelled = true; };
  }, [selectedProjectId, api, projects, storeWorktreeId]);

  // Auto-propose worktree creation when opening from an issue
  const issueAutoApplied = useRef(false);
  useEffect(() => {
    if (!newJobIssueInfo || issueAutoApplied.current || branches.length === 0) return;
    issueAutoApplied.current = true;
    const suggestedBranch = issueToBranchName(newJobIssueInfo.number, newJobIssueInfo.title);
    setIsCreatingBranch(true);
    setIsCreatingWorktree(true);
    setWorktreeFromExisting(false);
    setNewBranchName(suggestedBranch);
    setSelectedWorktreeId(undefined);
    setBranchError('');
  }, [newJobIssueInfo, branches]);

  // Fetch orphan worktree folders when worktree creation mode is activated
  useEffect(() => {
    if (!isCreatingWorktree || !selectedProjectId) {
      setOrphanWorktrees([]);
      setSelectedOrphanPath('');
      return;
    }
    let cancelled = false;
    api.worktreeListOrphans(selectedProjectId).then((orphans) => {
      if (cancelled) return;
      setOrphanWorktrees(orphans);
    }).catch(() => { /* ignore */ });
    return () => { cancelled = true; };
  }, [isCreatingWorktree, selectedProjectId, api]);

  useShortcut('togglePlan', togglePlan, { ref: dialogRef });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setShowNewJobDialog(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setShowNewJobDialog]);

  const handleSubmit = async () => {
    if (!selectedProjectId || !prompt.trim()) return;
    setSubmitting(true);
    setError('');
    setBranchError('');
    try {
      let branchToUse: string | undefined;
      let worktreeIdToUse: string | undefined = selectedWorktreeId;

      if (isCreatingWorktree && worktreeFromExisting) {
        if (!worktreeExistingBranch) {
          setBranchError(t('newJob.selectBranch'));
          setSubmitting(false);
          return;
        }
      }
      if (isCreatingWorktree && !worktreeFromExisting) {
        if (!newBranchName.trim()) {
          setBranchError(t('newJob.branchRequired'));
          setSubmitting(false);
          return;
        }
      }

      if (isCreatingWorktree && worktreeFromExisting && worktreeExistingBranch) {
        // Worktree from an existing branch (local or remote)
        const isRemote = worktreeExistingBranch.startsWith('remote:');
        const branchName = isRemote ? worktreeExistingBranch.slice('remote:'.length) : worktreeExistingBranch;
        // For remote branches, we create a local tracking branch; for local branches, no new branch needed
        const reuseOrphan = selectedOrphanPath || undefined;
        const result = await api.worktreeCreate(
          selectedProjectId,
          branchName,
          isRemote,
          isRemote ? `origin/${branchName}` : undefined,
          reuseOrphan,
        );
        if (!result.success) {
          setError(result.error || 'Failed to create worktree');
          setSubmitting(false);
          return;
        }
        branchToUse = branchName;
        worktreeIdToUse = result.worktree?.id;
      } else if (isCreatingWorktree && !worktreeFromExisting && newBranchName.trim()) {
        // Worktree with a new branch
        const validationError = validateBranchName(newBranchName.trim());
        if (validationError) {
          setBranchError(validationError);
          setSubmitting(false);
          return;
        }
        const reuseOrphan = selectedOrphanPath || undefined;
        const result = await api.worktreeCreate(
          selectedProjectId,
          newBranchName.trim(),
          true,
          selectedBranch,
          reuseOrphan,
        );
        if (!result.success) {
          setError(result.error || 'Failed to create worktree');
          setSubmitting(false);
          return;
        }
        branchToUse = newBranchName.trim();
        worktreeIdToUse = result.worktree?.id;
      } else if (isCreatingBranch && newBranchName.trim()) {
        const validationError = validateBranchName(newBranchName.trim());
        if (validationError) {
          setBranchError(validationError);
          setSubmitting(false);
          return;
        }
        const result = await api.gitCreateBranch(selectedProjectId, newBranchName.trim(), selectedBranch);
        if (!result.success) {
          setError(result.error || 'Failed to create branch');
          setSubmitting(false);
          return;
        }
        branchToUse = newBranchName.trim();
        worktreeIdToUse = undefined;
      } else {
        branchToUse = branches.length > 0 ? selectedBranch : undefined;
      }
      // Provider — only send if different from default
      const providerToUse = selectedProvider !== defaultProvider ? selectedProvider : undefined;
      // Claude-specific options
      const modelToUse = selectedProvider === 'claude' && selectedModel !== settings.defaultModel ? selectedModel : undefined;
      const thinkingModeToUse = selectedProvider === 'claude' && selectedThinkingMode !== settings.defaultThinkingMode ? selectedThinkingMode : undefined;
      const fallbackEffort = normalizeEffortForThinking(currentModelOption, selectedThinkingMode, settings.defaultEffort);
      const effortToUse = selectedProvider === 'claude' && normalizedSelectedEffort !== fallbackEffort ? normalizedSelectedEffort : undefined;
      // Cursor-specific options
      const cursorModelToUse = selectedProvider === 'cursor' && selectedCursorModel !== (settings.providerSettings?.cursorModel || 'auto') ? selectedCursorModel : undefined;
      const codexModelToUse = selectedProvider === 'codex' && selectedCodexModel !== (settings.providerSettings?.codexModel || 'auto') ? selectedCodexModel : undefined;
      const antigravityModelToUse = selectedProvider === 'antigravity' && selectedAntigravityModel !== (settings.providerSettings?.antigravityModel || 'auto') ? selectedAntigravityModel : undefined;
      const job = await api.jobsCreate(
        selectedProjectId,
        prompt.trim(),
        skipPlanning || undefined,
        imageAttachment.toJobImages(),
        branchToUse,
        modelToUse,
        thinkingModeToUse,
        effortToUse,
        worktreeIdToUse,
        providerToUse,
        cursorModelToUse,
        codexModelToUse,
        antigravityModelToUse,
        dependsOnJobId || undefined,
        dependsOnJobId ? dependencyGate : undefined,
        newJobIssueInfo ? { owner: newJobIssueInfo.owner, repo: newJobIssueInfo.repo, number: newJobIssueInfo.number } : undefined,
      );
      addJob(job);
      if (isFromIssue && settings.switchToKanbanOnIssueJob) {
        useKanbanStore.getState().setActiveTab('kanban');
      }
      setShowNewJobDialog(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create job';
      setError(msg);
      console.error('Failed to create job:', err);
    } finally {
      setSubmitting(false);
    }
  };

  useShortcut('submitForm', handleSubmit, {
    ref: dialogRef,
    enabled: !submitting && !!selectedProjectId && !!prompt.trim(),
  });

  useShortcut('focusProject', useCallback(() => {
    projectSelectRef.current?.focus();
    projectSelectRef.current?.showPicker?.();
  }, []), { ref: dialogRef, enabled: !filteredProjectId });

  useShortcut('focusBranch', useCallback(() => {
    const btn = branchSelectRef.current?.querySelector('button');
    btn?.focus();
    btn?.click();
  }, []), { ref: dialogRef, enabled: branches.length > 0 });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-surface-overlay/50"
        onClick={() => setShowNewJobDialog(false)}
      />

      {/* Dialog */}
      <div ref={dialogRef} className="relative bg-surface-elevated rounded-xl shadow-2xl border border-chrome/50 w-full max-w-3xl mx-4 flex flex-col max-h-[85vh]">
        {/* Header: issue chip vs generic title */}
        <div className="shrink-0 px-6 pt-6">
        {isFromIssue ? (
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <span className="text-content-tertiary font-mono text-sm">#{newJobIssueInfo.number}</span>
            <span className="truncate">{newJobIssueInfo.title}</span>
          </h2>
        ) : (
          <h2 className="text-lg font-semibold">{t('newJob.title')}</h2>
        )}
        </div>

        {/* Scrollable body */}
        <div className="overflow-y-auto flex-1 min-h-0 px-6 pt-4">

        {/* Project selector */}
        <div className="mb-4">
          <label className="flex items-center justify-between text-xs font-medium text-content-secondary uppercase tracking-wider mb-1.5">
            {t('newJob.project')}
            {!filteredProjectId && <Kbd shortcutId="focusProject" />}
          </label>
          {filteredProjectId ? (() => {
            const fp = projects.find((p) => p.id === filteredProjectId);
            return (
              <div className="w-full px-3 py-2 text-sm rounded-lg border border-chrome bg-surface-tertiary/50 text-content-primary flex items-center gap-2">
                <span
                  className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: getProjectColor(fp?.color) }}
                />
                {fp?.name}
              </div>
            );
          })() : (
            <ProjectSelect
              ref={projectSelectRef}
              projects={projects}
              value={selectedProjectId}
              onChange={setSelectedProjectId}
            />
          )}
        </div>

        {/* ── Issue variant: streamlined layout ── */}
        {isFromIssue ? (<>
          {/* Prompt disclosure (collapsed by default) */}
          <div className="mb-4">
            <button
              type="button"
              onClick={() => setPromptExpanded(!promptExpanded)}
              className="flex items-center gap-1.5 text-xs font-medium text-content-secondary hover:text-content-primary transition-colors mb-1.5"
            >
              <svg
                width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                className={`transition-transform ${promptExpanded ? 'rotate-90' : ''}`}
              >
                <polyline points="6 4 10 8 6 12" />
              </svg>
              {t('newJob.editPrompt')}
            </button>
            {promptExpanded && (
              <div className="space-y-2">
                <MentionTextarea
                  value={prompt}
                  onChange={setPrompt}
                  onPaste={imageAttachment.handlePaste}
                  onDrop={imageAttachment.handleDrop}
                  onDragOver={imageAttachment.handleDragOver}
                  projectId={selectedProjectId}
                  worktreeId={selectedWorktreeId}
                  placeholder={t('newJob.promptPlaceholderWithAgent', {
                    agent: availableProviders.find((p) => p.id === selectedProvider)?.name ?? t('common.agent'),
                  })}
                  rows={6}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-chrome bg-surface-elevated focus:outline-none focus:ring-2 focus:ring-focus-ring/40 resize-none"
                  autoFocus
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowExpandedPrompt(true)}
                    className="inline-flex items-center gap-1 text-[10px] font-medium text-content-tertiary hover:text-content-primary transition-colors"
                    title={t('newJob.expandPrompt')}
                  >
                    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="4 1 1 1 1 4" />
                      <polyline points="12 15 15 15 15 12" />
                      <line x1="1" y1="1" x2="6" y2="6" />
                      <line x1="15" y1="15" x2="10" y2="10" />
                    </svg>
                    {t('newJob.expand')}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Image attachments + Plan toggle — single row */}
          <div className="flex items-center mb-4">
            <ImageAttachmentBar
              images={imageAttachment.images}
              onRemove={imageAttachment.removeImage}
              onAddFiles={imageAttachment.addFiles}
              compact
            />
            <div className="ml-auto flex items-center gap-2">
              <button type="button" onClick={togglePlan} className="flex items-center gap-2 group">
                <div className={`relative w-8 h-[18px] rounded-full transition-colors ${skipPlanning ? 'bg-chrome/40' : 'bg-btn-primary'}`}>
                  <div className={`absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white shadow transition-transform ${skipPlanning ? 'left-[2px]' : 'translate-x-[14px] left-[2px]'}`} />
                </div>
                <span className="text-xs text-content-secondary group-hover:text-content-primary transition-colors">{t('newJob.plan')}</span>
              </button>
              <Kbd shortcutId="togglePlan" />
            </div>
          </div>

          {/* Advanced disclosure: git options + dependency */}
          <div className="mb-4">
            <button
              type="button"
              onClick={() => setAdvancedExpanded(!advancedExpanded)}
              className="flex items-center gap-1.5 text-xs font-medium text-content-secondary hover:text-content-primary transition-colors"
            >
              <svg
                width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                className={`transition-transform ${advancedExpanded ? 'rotate-90' : ''}`}
              >
                <polyline points="6 4 10 8 6 12" />
              </svg>
              {t('newJob.advanced')}
              {isCreatingWorktree && newBranchName && (
                <span className="ml-1.5 text-[10px] text-content-tertiary font-normal">
                  {t('newJob.worktreeNewBranch')} <code className="text-accent">{newBranchName}</code>
                </span>
              )}
            </button>
            {advancedExpanded && (
              <div className="mt-3 space-y-4 rounded-lg border border-chrome-subtle/50 bg-surface-secondary/40 px-3 py-3">
                {/* Branch selector */}
                {branches.length > 0 && (() => {
                  const selectedProject = projects.find((p) => p.id === selectedProjectId);
                  const showWorktreeCheckbox = isCreatingBranch || (selectedBranch && selectedBranch !== currentBranch && !worktreeBranches[selectedBranch]);
                  return (
                    <div>
                      <label className="flex items-center gap-1.5 text-xs font-medium text-content-secondary uppercase tracking-wider mb-1.5">
                        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                          <line x1="6" y1="3" x2="6" y2="13" />
                          <circle cx="6" cy="3" r="2" />
                          <circle cx="12" cy="5" r="2" />
                          <path d="M12 7c0 3-2 4-6 6" />
                        </svg>
                        {isCreatingBranch ? t('newJob.newBranch') : t('newJob.branch')}
                        <span className="ml-auto"><Kbd shortcutId="focusBranch" /></span>
                      </label>
                      <div ref={branchSelectRef}>
                        <CustomSelect
                          items={[
                            ...branches.map((b) => {
                              const suffixes: string[] = [];
                              if (b === currentBranch) suffixes.push('current');
                              if (b === selectedProject?.defaultBranch) suffixes.push('default');
                              if (worktreeBranches[b]) suffixes.push('worktree');
                              const suffix = suffixes.length > 0 ? ` (${suffixes.join(', ')})` : '';
                              return { value: b, label: `${b}${suffix}` };
                            }),
                            { value: CREATE_BRANCH_VALUE, label: `+ ${t('newJob.createNewBranch')}...`, isAction: true },
                          ]}
                          value={isCreatingBranch ? CREATE_BRANCH_VALUE : selectedBranch}
                          onChange={(val) => {
                            if (val === CREATE_BRANCH_VALUE) {
                              setIsCreatingBranch(true); setIsCreatingWorktree(false); setBranchError(''); setNewBranchName(''); setSelectedWorktreeId(undefined);
                              requestAnimationFrame(() => newBranchInputRef.current?.focus());
                            } else {
                              setIsCreatingBranch(false); setIsCreatingWorktree(false); setSelectedBranch(val); setNewBranchName(''); setBranchError(''); setSelectedWorktreeId(worktreeBranches[val] || undefined);
                            }
                          }}
                          disabled={loadingBranches}
                        />
                      </div>
                      {isCreatingBranch && (
                        <div className="mt-2 space-y-2">
                          <Input ref={newBranchInputRef} type="text" value={newBranchName} onChange={(e) => { setNewBranchName(e.target.value); if (branchError) setBranchError(''); }} placeholder={t('newJob.branchPlaceholder')} error={!!branchError} />
                          {branchError && <p className="text-[11px] text-semantic-error">{branchError}</p>}
                          <div>
                            <span className="text-[11px] text-content-tertiary mb-1 block">{t('newJob.basedOn')}</span>
                            <CustomSelect items={branches.map((b) => { const suffixes: string[] = []; if (b === currentBranch) suffixes.push('current'); if (b === selectedProject?.defaultBranch) suffixes.push('default'); const suffix = suffixes.length > 0 ? ` (${suffixes.join(', ')})` : ''; return { value: b, label: `${b}${suffix}` }; })} value={selectedBranch} onChange={setSelectedBranch} disabled={loadingBranches} size="sm" />
                          </div>
                        </div>
                      )}
                      {/* Worktree checkbox */}
                      {showWorktreeCheckbox && (
                        <label className="mt-2 flex items-center gap-2 cursor-pointer group">
                          <input
                            type="checkbox"
                            checked={isCreatingWorktree}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setIsCreatingWorktree(checked);
                              if (checked) {
                                if (!isCreatingBranch) { setWorktreeFromExisting(true); setWorktreeExistingBranch(selectedBranch); } else { setWorktreeFromExisting(false); }
                                setSelectedWorktreeId(undefined);
                                setLoadingRemoteBranches(true);
                                api.gitListBranches(selectedProjectId, { includeRemote: true }).then((result) => { setLoadingRemoteBranches(false); if (result?.remoteBranches) setRemoteBranches(result.remoteBranches); });
                              } else { setSelectedWorktreeId(worktreeBranches[selectedBranch] || undefined); }
                            }}
                            className="rounded border-chrome text-btn-primary focus:ring-focus-ring/40"
                          />
                          <span className="text-xs text-content-secondary group-hover:text-content-primary transition-colors">{t('newJob.useWorktree')}</span>
                        </label>
                      )}
                      {isCreatingWorktree && showWorktreeCheckbox && orphanWorktrees.length > 0 && (
                        <div className="mt-2">
                          <label className="text-[11px] text-content-tertiary mb-1 block">{t('newJob.reuseWorktreeFolder')}</label>
                          <CustomSelect items={[{ value: '', label: t('newJob.createNewFolder') }, ...orphanWorktrees.map((o) => ({ value: o.path, label: `${o.path.split('/').pop()} (${o.branch})` }))]} value={selectedOrphanPath} onChange={setSelectedOrphanPath} size="sm" />
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Dependency */}
                {!hideDependencySection && selectedProjectId && dependencyCandidates.length > 0 && (
                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-content-secondary uppercase tracking-wider mb-1.5">
                      {t('newJob.runAfterJob')}
                      <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-accent/15 text-accent normal-case tracking-normal">Beta</span>
                    </label>
                    <CustomSelect items={[{ value: '', label: t('newJob.dependencyNone') }, ...dependencyCandidates.map((j) => ({ value: j.id, label: (j.title || j.prompt).slice(0, 80) || j.id }))]} value={dependsOnJobId} onChange={(v) => { setDependsOnJobId(v); if (!v) setDependencyGate('completed'); }} />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* AI customize link */}
          {!showAIControls ? (
            <div className="mb-4">
              <button
                type="button"
                onClick={() => setShowAIControls(true)}
                className="text-[11px] font-medium text-content-tertiary hover:text-content-primary transition-colors"
              >
                {t('newJob.customize')}
              </button>
            </div>
          ) : (<>
            {/* Provider + Model (same as generic) */}
            {availableProviders.length > 1 && (
              <div className="mb-4 space-y-1.5">
                <label className="block text-xs font-medium text-content-secondary uppercase tracking-wider">{t('newJob.provider')}</label>
                <div className="flex flex-wrap items-center gap-3">
                  <SegmentedPicker options={providerPickerOptions} value={selectedProvider} onChange={(v) => setSelectedProvider(v as ProviderId)} />
                  <div className="ml-auto flex items-center gap-2 min-w-0">
                    <span className="text-[11px] text-content-tertiary shrink-0">{t('newJob.model')}</span>
                    {selectedProvider === 'claude' && <CompactSelect options={availableModels} value={selectedModel} onChange={(v) => setSelectedModel(v as ModelChoice)} />}
                    {selectedProvider === 'cursor' && <CompactSelect options={cursorModelOptions} value={selectedCursorModel} onChange={setSelectedCursorModel} />}
                    {selectedProvider === 'codex' && <CompactSelect options={codexModelOptions} value={selectedCodexModel} onChange={setSelectedCodexModel} />}
                    {selectedProvider === 'antigravity' && <CompactSelect options={antigravityModelOptions} value={selectedAntigravityModel} onChange={setSelectedAntigravityModel} />}
                  </div>
                </div>
              </div>
            )}
            {availableProviders.length <= 1 && selectedProvider === 'claude' && (
              <div className="mb-4"><div className="flex items-center justify-between"><label className="text-xs font-medium text-content-secondary uppercase tracking-wider">{t('newJob.model')}</label><CompactSelect options={availableModels} value={selectedModel} onChange={(v) => setSelectedModel(v as ModelChoice)} /></div></div>
            )}
            {availableProviders.length <= 1 && selectedProvider === 'cursor' && (
              <div className="mb-4"><div className="flex items-center justify-between"><label className="text-xs font-medium text-content-secondary uppercase tracking-wider">{t('newJob.model')}</label><CompactSelect options={cursorModelOptions} value={selectedCursorModel} onChange={setSelectedCursorModel} /></div></div>
            )}
            {availableProviders.length <= 1 && selectedProvider === 'codex' && (
              <div className="mb-4"><div className="flex items-center justify-between"><label className="text-xs font-medium text-content-secondary uppercase tracking-wider">{t('newJob.model')}</label><CompactSelect options={codexModelOptions} value={selectedCodexModel} onChange={setSelectedCodexModel} /></div></div>
            )}
            {availableProviders.length <= 1 && selectedProvider === 'antigravity' && (
              <div className="mb-4"><div className="flex items-center justify-between"><label className="text-xs font-medium text-content-secondary uppercase tracking-wider">{t('newJob.model')}</label><CompactSelect options={antigravityModelOptions} value={selectedAntigravityModel} onChange={setSelectedAntigravityModel} /></div></div>
            )}
            {selectedProvider === 'claude' && (
              <div className="mb-4">
                <div className="rounded-lg border border-chrome-subtle/50 bg-surface-secondary/70 px-3 py-3 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <label className="text-xs font-medium text-content-secondary uppercase tracking-wider">{t('newJob.thinking')}</label>
                    <SegmentedPicker options={thinkingModeOptions} value={selectedThinkingMode} onChange={(v) => setSelectedThinkingMode(v as ThinkingMode)} />
                  </div>
                  {effortOptions.length > 0 ? (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[11px] text-content-tertiary">{t('newJob.effort')}</span>
                      <SegmentedPicker options={effortOptions} value={normalizedSelectedEffort ?? effortOptions[0]?.value ?? ''} onChange={(v) => setSelectedEffort(v as EffortLevel)} />
                    </div>
                  ) : (
                    <div className="rounded-md bg-surface-tertiary/40 px-3 py-2 text-[11px] leading-relaxed text-content-tertiary">
                      {selectedThinkingMode === 'disabled' ? t('settings.claude.effortDisabledThinking') : t('settings.claude.effortNoSdk')}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>)}
        </>) : (<>

        {/* ── Generic variant: original layout ── */}

        {/* Branch selector */}
        {branches.length > 0 && (() => {
          const selectedProject = projects.find((p) => p.id === selectedProjectId);
          const showWorktreeCheckbox = isCreatingBranch || (selectedBranch && selectedBranch !== currentBranch && !worktreeBranches[selectedBranch]);
          return (
            <div className="mb-4">
              <label className="flex items-center gap-1.5 text-xs font-medium text-content-secondary uppercase tracking-wider mb-1.5">
                <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="6" y1="3" x2="6" y2="13" />
                  <circle cx="6" cy="3" r="2" />
                  <circle cx="12" cy="5" r="2" />
                  <path d="M12 7c0 3-2 4-6 6" />
                </svg>
                {isCreatingBranch ? t('newJob.newBranch') : t('newJob.branch')}
                <span className="ml-auto"><Kbd shortcutId="focusBranch" /></span>
              </label>

              {/* Main dropdown — includes real branches + "Create new branch…" action */}
              <div ref={branchSelectRef}>
                <CustomSelect
                  items={[
                    ...branches.map((b) => {
                      const suffixes: string[] = [];
                      if (b === currentBranch) suffixes.push('current');
                      if (b === selectedProject?.defaultBranch) suffixes.push('default');
                      if (worktreeBranches[b]) suffixes.push('worktree');
                      const suffix = suffixes.length > 0 ? ` (${suffixes.join(', ')})` : '';
                      return { value: b, label: `${b}${suffix}` };
                    }),
                    { value: CREATE_BRANCH_VALUE, label: `+ ${t('newJob.createNewBranch')}...`, isAction: true },
                  ]}
                  value={isCreatingBranch ? CREATE_BRANCH_VALUE : selectedBranch}
                  onChange={(val) => {
                    if (val === CREATE_BRANCH_VALUE) {
                      setIsCreatingBranch(true);
                      setIsCreatingWorktree(false);
                      setBranchError('');
                      setNewBranchName('');
                      setSelectedWorktreeId(undefined);
                      requestAnimationFrame(() => newBranchInputRef.current?.focus());
                    } else {
                      setIsCreatingBranch(false);
                      setIsCreatingWorktree(false);
                      setSelectedBranch(val);
                      setNewBranchName('');
                      setBranchError('');
                      setSelectedWorktreeId(worktreeBranches[val] || undefined);
                    }
                  }}
                  disabled={loadingBranches}
                />
              </div>

              {/* New branch fields — revealed when "Create new branch" is selected */}
              {isCreatingBranch && (
                <div className="mt-2 space-y-2">
                  <Input
                    ref={newBranchInputRef}
                    type="text"
                    value={newBranchName}
                    onChange={(e) => {
                      setNewBranchName(e.target.value);
                      if (branchError) setBranchError('');
                    }}
                    placeholder={t('newJob.branchPlaceholder')}
                    error={!!branchError}
                  />
                  {branchError && (
                    <p className="text-[11px] text-semantic-error">{branchError}</p>
                  )}
                  <div>
                    <span className="text-[11px] text-content-tertiary mb-1 block">{t('newJob.basedOn')}</span>
                    <CustomSelect
                      items={branches.map((b) => {
                        const suffixes: string[] = [];
                        if (b === currentBranch) suffixes.push('current');
                        if (b === selectedProject?.defaultBranch) suffixes.push('default');
                        const suffix = suffixes.length > 0 ? ` (${suffixes.join(', ')})` : '';
                        return { value: b, label: `${b}${suffix}` };
                      })}
                      value={selectedBranch}
                      onChange={setSelectedBranch}
                      disabled={loadingBranches}
                      size="sm"
                    />
                  </div>
                </div>
              )}

              {/* Worktree checkbox — shown when branch differs from current */}
              {showWorktreeCheckbox && (
                <label className="mt-2 flex items-center gap-2 cursor-pointer group">
                  <input
                    type="checkbox"
                    checked={isCreatingWorktree}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setIsCreatingWorktree(checked);
                      if (checked) {
                        if (!isCreatingBranch) {
                          setWorktreeFromExisting(true);
                          setWorktreeExistingBranch(selectedBranch);
                        } else {
                          setWorktreeFromExisting(false);
                        }
                        setSelectedWorktreeId(undefined);
                        setLoadingRemoteBranches(true);
                        api.gitListBranches(selectedProjectId, { includeRemote: true }).then((result) => {
                          setLoadingRemoteBranches(false);
                          if (result?.remoteBranches) setRemoteBranches(result.remoteBranches);
                        });
                      } else {
                        setSelectedWorktreeId(worktreeBranches[selectedBranch] || undefined);
                      }
                    }}
                    className="rounded border-chrome text-btn-primary focus:ring-focus-ring/40"
                  />
                  <span className="text-xs text-content-secondary group-hover:text-content-primary transition-colors">{t('newJob.useWorktree')}</span>
                </label>
              )}

              {/* Worktree options — shown when checkbox is checked and orphan folders exist */}
              {isCreatingWorktree && showWorktreeCheckbox && orphanWorktrees.length > 0 && (
                <div className="mt-2 space-y-2 rounded-lg border border-chrome-subtle/50 bg-surface-secondary/40 px-3 py-3">
                  <div>
                    <label className="text-[11px] text-content-tertiary mb-1 block">{t('newJob.reuseWorktreeFolder')}</label>
                    <CustomSelect
                      items={[
                        { value: '', label: t('newJob.createNewFolder') },
                        ...orphanWorktrees.map((o) => ({
                          value: o.path,
                          label: `${o.path.split('/').pop()} (${o.branch})`,
                        })),
                      ]}
                      value={selectedOrphanPath}
                      onChange={setSelectedOrphanPath}
                      size="sm"
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* Prompt */}
        <div className="mb-4">
          <label className="flex items-center justify-between text-xs font-medium text-content-secondary uppercase tracking-wider mb-1.5">
            {t('newJob.prompt')}
          </label>
          <MentionTextarea
            value={prompt}
            onChange={setPrompt}
            onPaste={imageAttachment.handlePaste}
            onDrop={imageAttachment.handleDrop}
            onDragOver={imageAttachment.handleDragOver}
            projectId={selectedProjectId}
            worktreeId={selectedWorktreeId}
            placeholder={t('newJob.promptPlaceholderWithAgent', {
              agent: availableProviders.find((p) => p.id === selectedProvider)?.name ?? t('common.agent'),
            })}
            rows={6}
            className="w-full px-3 py-2 text-sm rounded-lg border border-chrome bg-surface-elevated focus:outline-none focus:ring-2 focus:ring-focus-ring/40 resize-none"
            autoFocus
          />
        </div>

        {/* Image attachments + Plan toggle — single row */}
        <div className="flex items-center mb-6">
          <ImageAttachmentBar
            images={imageAttachment.images}
            onRemove={imageAttachment.removeImage}
            onAddFiles={imageAttachment.addFiles}
            compact
          />

          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={togglePlan}
              className="flex items-center gap-2 group"
            >
              <div
                className={`relative w-8 h-[18px] rounded-full transition-colors ${skipPlanning ? 'bg-chrome/40' : 'bg-btn-primary'
                  }`}
              >
                <div
                  className={`absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white shadow transition-transform ${skipPlanning ? 'left-[2px]' : 'translate-x-[14px] left-[2px]'
                    }`}
                />
              </div>
              <span className="text-xs text-content-secondary group-hover:text-content-primary transition-colors">
                {t('newJob.plan')}
              </span>
            </button>
            <Kbd shortcutId="togglePlan" />
          </div>
        </div>

        {/* Collapsible Options section */}
        <div className="mb-4">
          <button
            type="button"
            onClick={() => setOptionsExpanded(!optionsExpanded)}
            className="flex items-center gap-1.5 text-xs font-medium text-content-secondary hover:text-content-primary transition-colors"
          >
            <svg
              width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
              className={`transition-transform ${optionsExpanded ? 'rotate-90' : ''}`}
            >
              <polyline points="6 4 10 8 6 12" />
            </svg>
            {t('newJob.options')}
          </button>
          {optionsExpanded && (
            <div className="mt-3 space-y-4 rounded-lg border border-chrome-subtle/50 bg-surface-secondary/40 px-3 py-3">
              {/* Dependency */}
              {!hideDependencySection && selectedProjectId && dependencyCandidates.length > 0 && (
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-content-secondary uppercase tracking-wider mb-1.5">
                    {t('newJob.runAfterJob')}
                    <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-accent/15 text-accent normal-case tracking-normal">
                      Beta
                    </span>
                  </label>
                  <CustomSelect
                    items={[
                      { value: '', label: t('newJob.dependencyNone') },
                      ...dependencyCandidates.map((j) => ({
                        value: j.id,
                        label: (j.title || j.prompt).slice(0, 80) || j.id,
                      })),
                    ]}
                    value={dependsOnJobId}
                    onChange={(v) => {
                      setDependsOnJobId(v);
                      if (!v) setDependencyGate('completed');
                    }}
                  />
                </div>
              )}

              {/* Provider + Model row */}
              {availableProviders.length > 1 && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-content-secondary uppercase tracking-wider">
                    {t('newJob.provider')}
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <SegmentedPicker
                      options={providerPickerOptions}
                      value={selectedProvider}
                      onChange={(v) => setSelectedProvider(v as ProviderId)}
                    />
                    <div className="ml-auto flex items-center gap-2 min-w-0">
                      <span className="text-[11px] text-content-tertiary shrink-0">{t('newJob.model')}</span>
                      {selectedProvider === 'claude' && settings.showModelEffortInNewJob && (
                        <CompactSelect
                          options={availableModels}
                          value={selectedModel}
                          onChange={(v) => setSelectedModel(v as ModelChoice)}
                        />
                      )}
                      {selectedProvider === 'cursor' && (
                        <CompactSelect
                          options={cursorModelOptions}
                          value={selectedCursorModel}
                          onChange={setSelectedCursorModel}
                        />
                      )}
                      {selectedProvider === 'codex' && (
                        <CompactSelect
                          options={codexModelOptions}
                          value={selectedCodexModel}
                          onChange={setSelectedCodexModel}
                        />
                      )}
                      {selectedProvider === 'antigravity' && (
                        <CompactSelect
                          options={antigravityModelOptions}
                          value={selectedAntigravityModel}
                          onChange={setSelectedAntigravityModel}
                        />
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Single-provider fallback: just model selector */}
              {availableProviders.length <= 1 && selectedProvider === 'claude' && settings.showModelEffortInNewJob && (
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-content-secondary uppercase tracking-wider">
                    {t('newJob.model')}
                  </label>
                  <CompactSelect
                    options={availableModels}
                    value={selectedModel}
                    onChange={(v) => setSelectedModel(v as ModelChoice)}
                  />
                </div>
              )}
              {availableProviders.length <= 1 && selectedProvider === 'cursor' && (
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-content-secondary uppercase tracking-wider">
                    {t('newJob.model')}
                  </label>
                  <CompactSelect
                    options={cursorModelOptions}
                    value={selectedCursorModel}
                    onChange={setSelectedCursorModel}
                  />
                </div>
              )}

              {/* Claude-specific: Thinking & Effort */}
              {selectedProvider === 'claude' && settings.showModelEffortInNewJob && (
                <div className="rounded-lg border border-chrome-subtle/50 bg-surface-secondary/70 px-3 py-3 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <label className="text-xs font-medium text-content-secondary uppercase tracking-wider">
                      {t('newJob.thinking')}
                    </label>
                    <SegmentedPicker
                      options={thinkingModeOptions}
                      value={selectedThinkingMode}
                      onChange={(v) => setSelectedThinkingMode(v as ThinkingMode)}
                    />
                  </div>
                  {effortOptions.length > 0 ? (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[11px] text-content-tertiary">
                        {t('newJob.effort')}
                      </span>
                      <SegmentedPicker
                        options={effortOptions}
                        value={normalizedSelectedEffort ?? effortOptions[0]?.value ?? ''}
                        onChange={(v) => setSelectedEffort(v as EffortLevel)}
                      />
                    </div>
                  ) : (
                    <div className="rounded-md bg-surface-tertiary/40 px-3 py-2 text-[11px] leading-relaxed text-content-tertiary">
                      {selectedThinkingMode === 'disabled'
                        ? t('settings.claude.effortDisabledThinking')
                        : t('settings.claude.effortNoSdk')}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        </>)}

        {/* Error */}
        {error && (
          <div className="mb-4 text-xs text-semantic-error bg-semantic-error/10 border border-semantic-error/20 rounded-lg px-3 py-2">
            {error}
          </div>
        )}
        </div>{/* end scrollable body */}

        {/* Actions — pinned at bottom */}
        <div className="shrink-0 flex justify-end gap-2 px-6 pb-6 pt-4 border-t border-chrome/30">
          <button
            onClick={() => setShowNewJobDialog(false)}
            className="px-4 py-2 text-sm rounded-lg border border-chrome hover:bg-surface-tertiary transition-colors"
          >
            {t('common.cancel')}
          </button>
          <button
            onClick={handleSubmit}
            disabled={!selectedProjectId || !prompt.trim() || submitting}
            className="px-4 py-2 text-sm rounded-lg bg-btn-primary text-content-inverted font-medium hover:bg-btn-primary-hover disabled:opacity-40 transition-colors"
          >
            {submitting ? t('newJob.creating') : <>{t('newJob.createJob')}<Kbd shortcutId="submitForm" /></>}
          </button>
        </div>
      </div>

      {/* Expanded prompt editor (from issue) */}
      {showExpandedPrompt && (
        <AdvancedPromptEditor
          value={prompt}
          onSave={(newValue) => setPrompt(newValue)}
          onClose={() => setShowExpandedPrompt(false)}
          title={t('newJob.prompt')}
          description={newJobIssueInfo ? `Issue #${newJobIssueInfo.number}: ${newJobIssueInfo.title}` : undefined}
        />
      )}
    </div>
  );
}
