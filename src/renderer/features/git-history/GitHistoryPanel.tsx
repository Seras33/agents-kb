import { useMemo, useCallback, useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useGitHistory } from './useGitHistory';
import { computeGraphLayout } from './graph-layout';
import GitCommitRow from './GitCommitRow';
import { CommitDetailView } from '../git-panel/CommitDetailView';
import { useKanbanStore } from '../../hooks/useKanbanStore';
import type { GitCommit } from '../../types/index';

const api = window.electronAPI;

const ALL_BRANCHES_VALUE = '__all__';

interface GitHistoryPanelProps {
  projectId: string;
  isGitRepo?: boolean;
  currentBranch?: string;
  branches?: string[];
  onBranchChange?: (branch: string) => void;
  onClose?: () => void;
}

export function GitHistoryPanel({ projectId, isGitRepo = true, currentBranch, branches, onBranchChange, onClose }: GitHistoryPanelProps) {
  const { t } = useTranslation();
  const [showAllBranches, setShowAllBranches] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // When showAllBranches is true, pass undefined to fetch all branches
  const activeBranch = showAllBranches ? undefined : currentBranch;
  const { commits, loading, hasMore, totalCount, loadMore, refresh, error } = useGitHistory(projectId, activeBranch);
  const addJob = useKanbanStore((s) => s.addJob);
  const [initializing, setInitializing] = useState(false);

  const [selectedCommit, setSelectedCommit] = useState<GitCommit | null>(null);

  // Filter commits by search query (client-side)
  const filteredCommits = useMemo(() => {
    if (!searchQuery.trim()) return commits;
    const q = searchQuery.toLowerCase().trim();
    return commits.filter((c) => {
      // Match by commit hash
      if (c.hash.toLowerCase().includes(q) || c.fullHash.toLowerCase().includes(q)) return true;
      // Match by commit message
      if (c.message.toLowerCase().includes(q)) return true;
      // Match by author
      if (c.authorName.toLowerCase().includes(q) || c.authorEmail.toLowerCase().includes(q)) return true;
      // Match by branch/tag ref names
      if (c.refs.some((r) => r.name.toLowerCase().includes(q))) return true;
      return false;
    });
  }, [commits, searchQuery]);

  // Always compute graph from all commits to keep lines consistent
  const layout = useMemo(() => computeGraphLayout(commits), [commits]);

  // When searching, build a set of matching hashes for fast lookup
  const matchingHashes = useMemo(() => {
    if (!searchQuery.trim()) return null;
    return new Set(filteredCommits.map((c) => c.hash));
  }, [filteredCommits, searchQuery]);

  // Focus search input when opened
  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  // Intercept the search shortcut at capture phase so it opens git search
  // instead of the kanban search when this modal is mounted
  const searchKeys = useKanbanStore(
    (s) => {
      const sc = s.settings.shortcuts.find((sc) => sc.id === 'searchJobs');
      return sc?.enabled ? sc.keys : null;
    },
  );
  useEffect(() => {
    if (!searchKeys) return;
    const parts = searchKeys.toLowerCase().split('+');
    const key = parts[parts.length - 1];
    const needMod = parts.includes('mod');
    const needCtrl = parts.includes('ctrl');
    const needShift = parts.includes('shift');
    const needAlt = parts.includes('alt');

    const handler = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== key) return;
      if (needMod && !(e.metaKey || e.ctrlKey)) return;
      if (needCtrl && !e.ctrlKey) return;
      if (!needMod && !needCtrl && (e.metaKey || e.ctrlKey)) return;
      if (needShift !== e.shiftKey) return;
      if (needAlt !== e.altKey) return;

      e.preventDefault();
      e.stopPropagation();
      setSearchOpen(true);
    };
    document.addEventListener('keydown', handler, true); // capture phase
    return () => document.removeEventListener('keydown', handler, true);
  }, [searchKeys]);

  const handleLoadMore = useCallback(() => {
    loadMore();
  }, [loadMore]);

  const handleCommitClick = useCallback((commit: GitCommit) => {
    setSelectedCommit(commit);
  }, []);

  const handleBack = useCallback(() => {
    setSelectedCommit(null);
  }, []);

  const handleInitGit = useCallback(async () => {
    setInitializing(true);
    try {
      const job = await api.jobsCreate(
        projectId,
        t('gitHistory.initPrompt'),
        true,
      );
      addJob(job);
      onClose?.();
    } catch {
      setInitializing(false);
    }
  }, [projectId, addJob, onClose]);

  if (!isGitRepo) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4 text-content-tertiary">
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" className="opacity-30">
          <circle cx="7" cy="6" r="2.5" />
          <circle cx="7" cy="18" r="2.5" />
          <circle cx="17" cy="12" r="2.5" />
          <path d="M7 8.5v7M9.5 18h5c1.4 0 2.5-1.1 2.5-2.5v-1" />
        </svg>
        <div className="flex flex-col items-center gap-1.5">
          <p className="text-[13px] font-medium text-content-secondary">{t('gitHistory.noGitRepo')}</p>
          <p className="text-[11px] text-content-tertiary">{t('gitHistory.notTracked')}</p>
        </div>
        <button
          onClick={handleInitGit}
          disabled={initializing}
          className="mt-1 px-4 py-1.5 text-[12px] font-medium rounded-lg bg-btn-primary text-content-inverted hover:bg-btn-primary-hover transition-colors disabled:opacity-50"
        >
          {initializing ? t('gitHistory.creatingJob') : t('gitHistory.initGitRepo')}
        </button>
      </div>
    );
  }

  if (error && commits.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3 text-content-tertiary">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="opacity-40">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 8v4M12 16h.01" />
        </svg>
        <p className="text-[12px]">{error}</p>
        <button onClick={refresh} className="text-[11px] text-interactive-link hover:text-interactive-link-hover transition-colors">
          {t('common.retry')}
        </button>
      </div>
    );
  }

  if (!loading && commits.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-2 text-content-tertiary">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="opacity-30">
          <circle cx="12" cy="12" r="3" />
          <path d="M12 3v6M12 15v6" />
        </svg>
        <p className="text-[12px]">{t('gitHistory.noCommitsFound')}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header bar */}
      <div className="flex flex-col border-b border-chrome/40 shrink-0">
        <div className="flex items-center justify-between px-4 py-2">
          <div className="flex items-center gap-2">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-content-tertiary">
              <circle cx="12" cy="12" r="3" />
              <path d="M12 3v6M12 15v6" />
            </svg>
            <span className="text-[11px] font-medium text-content-secondary">
              {searchQuery.trim() && filteredCommits.length !== commits.length
                ? t('gitHistory.matchingCommits', { count: filteredCommits.length })
                : totalCount > 0 ? t('gitHistory.commitsTitle', { count: totalCount }) : t('gitHistory.gitHistoryTitle')}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {/* Branch selector with "All branches" option */}
            {branches && branches.length > 0 && (
              <div className="relative">
                <select
                  value={showAllBranches ? ALL_BRANCHES_VALUE : (currentBranch || '')}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === ALL_BRANCHES_VALUE) {
                      setShowAllBranches(true);
                    } else {
                      setShowAllBranches(false);
                      if (val && val !== currentBranch) {
                        onBranchChange?.(val);
                      }
                    }
                  }}
                  className="appearance-none text-[11px] font-medium bg-surface-tertiary/40 border border-chrome/40 rounded-md pl-5 pr-6 py-0.5 text-content-primary outline-none hover:bg-surface-tertiary/70 focus:ring-1 focus:ring-focus-ring/40 transition-colors cursor-pointer"
                >
                  <option value={ALL_BRANCHES_VALUE}>{t('gitHistory.allBranches')}</option>
                  {branches.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
                {/* Branch icon */}
                <svg className="pointer-events-none absolute left-1.5 top-1/2 -translate-y-1/2 text-content-tertiary" width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="5" cy="4" r="2" />
                  <circle cx="5" cy="12" r="2" />
                  <circle cx="13" cy="8" r="2" />
                  <path d="M5 6v4M7 12h4c1.1 0 2-.9 2-2" />
                </svg>
                {/* Chevron */}
                <svg className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-content-tertiary" width="8" height="8" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 6l4 4 4-4" />
                </svg>
              </div>
            )}
            {/* Search toggle */}
            <button
              onClick={() => { setSearchOpen((v) => !v); if (searchOpen) setSearchQuery(''); }}
              className={`p-1 rounded transition-colors ${searchOpen ? 'text-interactive-link bg-surface-tertiary/50' : 'text-content-tertiary hover:text-content-primary hover:bg-surface-tertiary/50'}`}
              title="Search"
            >
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="7" cy="7" r="4.5" />
                <path d="M10.5 10.5L14 14" />
              </svg>
            </button>
            <button
              onClick={refresh}
              disabled={loading}
              className="p-1 rounded text-content-tertiary hover:text-content-primary hover:bg-surface-tertiary/50 transition-colors disabled:opacity-40"
              title={t('gitHistory.refresh')}
            >
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={loading ? 'animate-spin' : ''}>
                <path d="M2 8a6 6 0 0 1 10.3-4.2L14 2v4h-4l1.7-1.7A4.5 4.5 0 0 0 3.5 8" />
                <path d="M14 8a6 6 0 0 1-10.3 4.2L2 14v-4h4l-1.7 1.7A4.5 4.5 0 0 0 12.5 8" />
              </svg>
            </button>
          </div>
        </div>
        {/* Search bar */}
        {searchOpen && (
          <div className="flex items-center gap-2 px-4 pb-2">
            <div className="relative flex-1">
              <svg className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-content-tertiary" width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="7" cy="7" r="4.5" />
                <path d="M10.5 10.5L14 14" />
              </svg>
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('gitHistory.searchPlaceholder')}
                className="w-full text-[11px] bg-surface-tertiary/40 border border-chrome/40 rounded-md pl-7 pr-7 py-1 text-content-primary placeholder:text-content-tertiary/60 outline-none focus:ring-1 focus:ring-focus-ring/40 transition-colors"
                onKeyDown={(e) => { if (e.key === 'Escape') { setSearchOpen(false); setSearchQuery(''); } }}
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-content-tertiary hover:text-content-primary transition-colors"
                >
                  <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <path d="M4 4l8 8M12 4l-8 8" />
                  </svg>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Scrollable commit list or detail view */}
      <div className="flex-1 overflow-auto min-h-0">
        {selectedCommit ? (
          <div className="px-4 py-2">
            <CommitDetailView commit={selectedCommit} onBack={handleBack} />
          </div>
        ) : (
        <>
        {/* Commit rows with inline graph */}
        <div className="min-w-0">
          {matchingHashes !== null ? (
            filteredCommits.length > 0 ? (
              layout.nodes.map((node, i) => {
                if (!matchingHashes.has(node.commit.hash)) return null;
                return (
                  <GitCommitRow key={node.commit.hash} commit={node.commit} graphData={layout.rowGraphData[i]} onClick={handleCommitClick} />
                );
              })
            ) : (
              <div className="flex flex-col items-center justify-center py-12 gap-2 text-content-tertiary">
                <svg width="24" height="24" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="opacity-30">
                  <circle cx="7" cy="7" r="4.5" />
                  <path d="M10.5 10.5L14 14" />
                </svg>
                <p className="text-[12px]">{t('gitHistory.noSearchResults')}</p>
              </div>
            )
          ) : (
            layout.nodes.map((node, i) => (
              <GitCommitRow key={node.commit.hash} commit={node.commit} graphData={layout.rowGraphData[i]} onClick={handleCommitClick} />
            ))
          )}
        </div>

        {/* Load more / loading indicator */}
        <div className="flex items-center justify-center py-3">
          {loading ? (
            <div className="flex items-center gap-2 text-content-tertiary">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" className="animate-spin">
                <path d="M8 1.5a6.5 6.5 0 1 0 6.5 6.5" />
              </svg>
              <span className="text-[11px]">{t('gitHistory.loadingCommits')}</span>
            </div>
          ) : hasMore ? (
            <button
              onClick={handleLoadMore}
              className="text-[11px] text-content-tertiary hover:text-content-primary px-3 py-1.5 rounded-md hover:bg-surface-tertiary/60 transition-colors"
            >
              {t('gitHistory.loadMore')}
            </button>
          ) : commits.length > 0 ? (
            <span className="text-[10px] text-content-tertiary/50">{t('gitHistory.endOfHistory')}</span>
          ) : null}
        </div>
        </>
        )}
      </div>
    </div>
  );
}
