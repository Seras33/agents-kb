import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useKanbanStore } from '../hooks/useKanbanStore';
import { MarkdownRenderer } from './MarkdownRenderer';
import { XIcon, ChevronDownIcon } from './Icons';
import type { GitHubIssue, GitHubRepoInfo, GitHubComment, GitHubIssueDetail, GitHubLabel } from '../types/index';

const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

type StateFilter = 'open' | 'closed' | 'all';
type SortOption = 'newest' | 'oldest' | 'updated' | 'updated-asc';

// Sort labels are resolved via i18n at render time
const SORT_KEYS: Record<SortOption, string> = {
  newest: 'issues.sortNewest',
  oldest: 'issues.sortOldest',
  updated: 'issues.sortRecentlyUpdated',
  'updated-asc': 'issues.sortLeastUpdated',
};

function timeAgo(dateStr: string, t: (key: string, opts?: Record<string, unknown>) => string): string {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 60) return t('issues.justNow');
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return t('issues.minutesAgo', { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('issues.hoursAgo', { count: hours });
  const days = Math.floor(hours / 24);
  if (days < 30) return t('issues.daysAgo', { count: days });
  const months = Math.floor(days / 30);
  return t('issues.monthsAgo', { count: months });
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

/* ── Generic filter dropdown ── */

function FilterDropdown({ label, value, options, onChange, colorMap }: {
  label: string;
  value: string | null;
  options: string[];
  onChange: (v: string | null) => void;
  colorMap?: Record<string, string>;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  if (options.length === 0) return null;

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(!open)}
        className={`flex items-center gap-1 text-[11px] px-2 py-0.5 rounded transition-colors ${
          value
            ? 'text-content-primary bg-surface-tertiary border border-chrome/40'
            : 'text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/50'
        }`}
      >
        <span className="font-medium">{label}{value ? ':' : ''}</span>
        {value && (
          <>
            {colorMap?.[value] && (
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: `#${colorMap[value]}` }}
              />
            )}
            <span className="max-w-[80px] truncate">{value}</span>
          </>
        )}
        <ChevronDownIcon size={10} />
      </button>
      {open && (
        <div className="absolute top-full left-0 mt-1 z-50 min-w-[160px] max-h-[240px] overflow-y-auto rounded-lg border border-chrome/40 bg-surface-elevated shadow-lg py-1">
          {value && (
            <button
              onClick={() => { onChange(null); setOpen(false); }}
              className="w-full text-left px-3 py-1.5 text-[11px] text-content-tertiary hover:bg-surface-tertiary/50 transition-colors"
            >
              {t('issues.clearFilter')}
            </button>
          )}
          {options.map((opt) => (
            <button
              key={opt}
              onClick={() => { onChange(opt); setOpen(false); }}
              className={`w-full text-left px-3 py-1.5 text-[11px] transition-colors flex items-center gap-1.5 ${
                opt === value
                  ? 'text-content-primary bg-surface-tertiary/60'
                  : 'text-content-secondary hover:bg-surface-tertiary/50'
              }`}
            >
              {colorMap?.[opt] && (
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: `#${colorMap[opt]}` }}
                />
              )}
              <span className="truncate">{opt}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Main component ── */

export function IssuesList() {
  const { t } = useTranslation();
  const selectedProjectId = useKanbanStore((s) => s.selectedProjectId);
  const searchQuery = useKanbanStore((s) => s.searchQuery);
  const issuesCache = useKanbanStore((s) => s.issuesCache);
  const setIssuesCache = useKanbanStore((s) => s.setIssuesCache);
  const selectedIssueNumber = useKanbanStore((s) => s.selectedIssueNumber);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stateFilter, setStateFilter] = useState<StateFilter>('open');
  const [assigneeFilter, setAssigneeFilter] = useState<string | null>(null);
  const [labelFilter, setLabelFilter] = useState<string | null>(null);
  const [milestoneFilter, setMilestoneFilter] = useState<string | null>(null);
  const [authorFilter, setAuthorFilter] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [repoInfo, setRepoInfo] = useState<GitHubRepoInfo | null>(null);
  const [issues, setIssues] = useState<GitHubIssue[]>([]);
  const [githubUsername, setGithubUsername] = useState<string | null>(null);
  const assigneeInitialized = useRef(false);
  const [issueCtxMenu, setIssueCtxMenu] = useState<{ issue: GitHubIssue; x: number; y: number } | null>(null);
  const openNewJobWithPrompt = useKanbanStore((s) => s.openNewJobWithPrompt);

  const fetchIssues = useCallback(async (forceRefresh = false) => {
    if (!selectedProjectId) return;

    const cached = issuesCache[selectedProjectId];
    if (!forceRefresh && cached && Date.now() - cached.fetchedAt < CACHE_TTL) {
      setIssues(cached.issues);
      setRepoInfo(cached.repoInfo);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const info = await window.electronAPI.githubGetRepoInfo(selectedProjectId);
      if (!info) {
        setError(t('issues.notGithub'));
        setLoading(false);
        return;
      }
      setRepoInfo(info);

      const result = await window.electronAPI.githubListIssues(info.owner, info.repo, {
        state: 'all',
        perPage: 100,
      });
      setIssues(result);
      setIssuesCache(selectedProjectId, result, info);
    } catch (err: any) {
      if (err.message?.includes('403')) {
        setError(t('issues.rateLimited'));
      } else if (err.message?.includes('404')) {
        setError(t('issues.repoNotFound'));
      } else {
        setError(t('issues.fetchFailed', { error: err.message || 'Unknown error' }));
      }
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId, issuesCache, setIssuesCache, t]);

  useEffect(() => {
    assigneeInitialized.current = false;
    fetchIssues();
  }, [selectedProjectId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch GitHub username and auto-set assignee filter to "me"
  useEffect(() => {
    window.electronAPI.githubGetUsername().then((username) => {
      if (username) setGithubUsername(username);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (assigneeInitialized.current || !githubUsername || issues.length === 0) return;
    const hasAssignedIssues = issues.some((i) => i.assignees.includes(githubUsername));
    if (hasAssignedIssues) {
      setAssigneeFilter(githubUsername);
    }
    assigneeInitialized.current = true;
  }, [githubUsername, issues]);

  // Derive filter options from all issues
  const filterOptions = useMemo(() => {
    const assignees = new Set<string>();
    const labels = new Map<string, string>(); // name → color
    const milestones = new Set<string>();
    const authors = new Set<string>();

    for (const issue of issues) {
      issue.assignees.forEach((a) => assignees.add(a));
      issue.labels.forEach((l) => labels.set(l.name, l.color));
      if (issue.milestone) milestones.add(issue.milestone);
      authors.add(issue.author);
    }

    return {
      assignees: [...assignees].sort(),
      labels: [...labels.keys()].sort(),
      labelColors: Object.fromEntries(labels),
      milestones: [...milestones].sort(),
      authors: [...authors].sort(),
    };
  }, [issues]);

  const hasActiveFilters = assigneeFilter || labelFilter || milestoneFilter || authorFilter;

  const filteredIssues = useMemo(() => {
    let result = issues;

    if (stateFilter !== 'all') {
      result = result.filter((i) => i.state === stateFilter);
    }
    if (assigneeFilter) {
      result = result.filter((i) => i.assignees.includes(assigneeFilter));
    }
    if (labelFilter) {
      result = result.filter((i) => i.labels.some((l) => l.name === labelFilter));
    }
    if (milestoneFilter) {
      result = result.filter((i) => i.milestone === milestoneFilter);
    }
    if (authorFilter) {
      result = result.filter((i) => i.author === authorFilter);
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter((i) =>
        i.title.toLowerCase().includes(q) ||
        `#${i.number}`.includes(q),
      );
    }

    result = [...result].sort((a, b) => {
      switch (sortBy) {
        case 'newest': return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        case 'oldest': return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        case 'updated': return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
        case 'updated-asc': return new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
        default: return 0;
      }
    });

    return result;
  }, [issues, stateFilter, assigneeFilter, labelFilter, milestoneFilter, authorFilter, searchQuery, sortBy]);

  const openCount = useMemo(() => issues.filter((i) => i.state === 'open').length, [issues]);
  const closedCount = useMemo(() => issues.filter((i) => i.state === 'closed').length, [issues]);

  const clearAllFilters = useCallback(() => {
    setAssigneeFilter(null);
    setLabelFilter(null);
    setMilestoneFilter(null);
    setAuthorFilter(null);
  }, []);

  if (loading && issues.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center text-content-tertiary text-sm">
        <svg className="animate-spin mr-2 h-4 w-4" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
        {t('issues.loadingIssues')}
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex-1 flex items-center justify-center px-8">
        <div className="text-center max-w-sm">
          <p className="text-content-secondary text-sm mb-3">{error}</p>
          <button
            onClick={() => fetchIssues(true)}
            className="text-xs px-3 py-1.5 rounded-md bg-surface-tertiary text-content-secondary hover:text-content-primary transition-colors"
          >
            {t('common.retry')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0">
      {/* Toolbar — full width */}
      <div className="shrink-0 flex items-center justify-between px-4 py-2 border-b border-chrome/30 gap-2">
        <div className="flex items-center gap-1 flex-wrap min-w-0">
          {/* State tabs */}
          <button
            onClick={() => setStateFilter('open')}
            className={`text-xs px-2 py-0.5 rounded font-medium transition-colors ${
              stateFilter === 'open'
                ? 'text-content-primary bg-surface-tertiary'
                : 'text-content-tertiary hover:text-content-secondary'
            }`}
          >
            {t('issues.open')} ({openCount})
          </button>
          <button
            onClick={() => setStateFilter('closed')}
            className={`text-xs px-2 py-0.5 rounded font-medium transition-colors ${
              stateFilter === 'closed'
                ? 'text-content-primary bg-surface-tertiary'
                : 'text-content-tertiary hover:text-content-secondary'
            }`}
          >
            {t('issues.closed')} ({closedCount})
          </button>
          <button
            onClick={() => setStateFilter('all')}
            className={`text-xs px-2 py-0.5 rounded font-medium transition-colors ${
              stateFilter === 'all'
                ? 'text-content-primary bg-surface-tertiary'
                : 'text-content-tertiary hover:text-content-secondary'
            }`}
          >
            {t('issues.all')}
          </button>

          {/* Separator */}
          <div className="w-px h-4 bg-chrome/30 mx-1" />

          {/* Sort */}
          <FilterDropdown
            label={t('issues.sort')}
            value={t(SORT_KEYS[sortBy])}
            options={Object.values(SORT_KEYS).map((k) => t(k))}
            onChange={(v) => {
              const entry = Object.entries(SORT_KEYS).find(([, key]) => t(key) === v);
              if (entry) setSortBy(entry[0] as SortOption);
            }}
          />

          <div className="w-px h-4 bg-chrome/30 mx-1" />

          {/* Filter dropdowns */}
          <FilterDropdown
            label={t('issues.label')}
            value={labelFilter}
            options={filterOptions.labels}
            onChange={setLabelFilter}
            colorMap={filterOptions.labelColors}
          />
          <FilterDropdown
            label={t('issues.assignee')}
            value={assigneeFilter}
            options={filterOptions.assignees}
            onChange={setAssigneeFilter}
          />
          <FilterDropdown
            label={t('issues.milestone')}
            value={milestoneFilter}
            options={filterOptions.milestones}
            onChange={setMilestoneFilter}
          />
          <FilterDropdown
            label={t('issues.author')}
            value={authorFilter}
            options={filterOptions.authors}
            onChange={setAuthorFilter}
          />

          {/* Clear all filters */}
          {hasActiveFilters && (
            <button
              onClick={clearAllFilters}
              className="text-[11px] px-1.5 py-0.5 rounded text-content-tertiary hover:text-content-secondary transition-colors"
              title={t('issues.clearAllFilters')}
            >
              <XIcon size={10} />
            </button>
          )}
        </div>

        <button
          onClick={() => fetchIssues(true)}
          disabled={loading}
          className="text-xs px-2 py-1 rounded text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/50 transition-colors disabled:opacity-40 shrink-0"
          title={t('issues.refreshIssues')}
        >
          <svg className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 12a9 9 0 11-6.219-8.56" />
            <polyline points="21 3 21 9 15 9" />
          </svg>
        </button>
      </div>

      {/* Content area — list + detail side by side */}
      <div className="flex-1 flex min-h-0">
        {/* Issues list */}
        <div className={`${selectedIssueNumber ? 'w-[340px] shrink-0 border-r border-chrome/20' : 'flex-1'} overflow-y-auto`}>
          {filteredIssues.length === 0 ? (
            <div className="flex items-center justify-center h-32 text-content-tertiary text-sm">
              {searchQuery || hasActiveFilters ? t('issues.noMatchingIssues') : t('issues.noIssues')}
            </div>
          ) : (
            <div className="divide-y divide-chrome/20">
              {filteredIssues.map((issue) => (
                <IssueRow key={issue.number} issue={issue} isSelected={issue.number === selectedIssueNumber} onContextMenu={setIssueCtxMenu} />
              ))}
            </div>
          )}
        </div>

        {/* Detail panel */}
        {selectedIssueNumber && repoInfo && (
          <IssueDetailPanel repoInfo={repoInfo} issueNumber={selectedIssueNumber} />
        )}
      </div>

      {/* Issue context menu */}
      {issueCtxMenu && createPortal(
        <div className="fixed inset-0 z-[120]" onClick={() => setIssueCtxMenu(null)}>
          <div
            className="absolute rounded-lg border border-chrome/50 bg-surface-elevated shadow-xl py-1 min-w-[180px] animate-[dialogIn_100ms_ease-out]"
            style={{
              left: Math.min(issueCtxMenu.x, window.innerWidth - 200),
              top: Math.min(issueCtxMenu.y, window.innerHeight - 250),
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Create Job */}
            <button
              onClick={() => {
                const issue = issueCtxMenu.issue;
                const body = issue.body ? `\n\n${issue.body}` : '';
                const prompt = `Issue #${issue.number}: ${issue.title}\n${issue.htmlUrl}${body}`;
                openNewJobWithPrompt(prompt, { number: issue.number, title: issue.title });
                setIssueCtxMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left text-xs text-content-primary hover:bg-surface-tertiary/70 transition-colors flex items-center gap-2"
            >
              {/* Terminal prompt icon */}
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="4 17 10 11 4 5" />
                <line x1="12" y1="19" x2="20" y2="19" />
              </svg>
              {t('issues.createJob')}
            </button>
            {/* Open in GitHub */}
            <button
              onClick={() => {
                window.electronAPI.shellOpenExternal(issueCtxMenu.issue.htmlUrl);
                setIssueCtxMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left text-xs text-content-primary hover:bg-surface-tertiary/70 transition-colors flex items-center gap-2"
            >
              {/* GitHub mark */}
              <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor">
                <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0016 8c0-4.42-3.58-8-8-8z" />
              </svg>
              {t('issues.github')}
            </button>
            <div className="my-1 border-t border-chrome/30" />
            {/* Copy URL */}
            <button
              onClick={() => {
                navigator.clipboard.writeText(issueCtxMenu.issue.htmlUrl);
                setIssueCtxMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left text-xs text-content-primary hover:bg-surface-tertiary/70 transition-colors flex items-center gap-2"
            >
              {/* Link icon */}
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" />
                <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" />
              </svg>
              {t('issues.copyUrl')}
            </button>
            {/* Copy issue number */}
            <button
              onClick={() => {
                navigator.clipboard.writeText(`#${issueCtxMenu.issue.number}`);
                setIssueCtxMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left text-xs text-content-primary hover:bg-surface-tertiary/70 transition-colors flex items-center gap-2"
            >
              {/* Hash icon */}
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="4" y1="9" x2="20" y2="9" />
                <line x1="4" y1="15" x2="20" y2="15" />
                <line x1="10" y1="3" x2="8" y2="21" />
                <line x1="16" y1="3" x2="14" y2="21" />
              </svg>
              {t('issues.copyNumber')}
            </button>
            {/* Copy title */}
            <button
              onClick={() => {
                navigator.clipboard.writeText(issueCtxMenu.issue.title);
                setIssueCtxMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left text-xs text-content-primary hover:bg-surface-tertiary/70 transition-colors flex items-center gap-2"
            >
              {/* Clipboard copy icon */}
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
              </svg>
              {t('issues.copyTitle')}
            </button>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

/* ── Issue row ── */

function IssueRow({ issue, isSelected, onContextMenu }: { issue: GitHubIssue; isSelected: boolean; onContextMenu: (menu: { issue: GitHubIssue; x: number; y: number }) => void }) {
  const { t } = useTranslation();
  const selectIssue = useKanbanStore((s) => s.selectIssue);

  return (
    <div
      className={`px-4 py-2.5 transition-colors cursor-pointer group ${
        isSelected
          ? 'bg-surface-tertiary/60'
          : 'hover:bg-surface-tertiary/30'
      }`}
      onClick={() => selectIssue(issue.number)}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onContextMenu({ issue, x: e.clientX, y: e.clientY });
      }}
    >
      <div className="flex items-start gap-2.5">
        <div className="mt-1 shrink-0">
          {issue.state === 'open' ? (
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" className="text-green-500">
              <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.5" />
              <circle cx="8" cy="8" r="2" fill="currentColor" />
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" className="text-purple-500">
              <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.5" />
              <path d="M5 8l2 2 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <span className={`text-sm font-medium leading-snug transition-colors ${
            isSelected ? 'text-interactive-focus' : 'text-content-primary group-hover:text-interactive-focus'
          }`}>
            {issue.title}
          </span>
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            <span className="text-xs text-content-tertiary">#{issue.number}</span>
            {issue.labels.map((label) => (
              <span
                key={label.name}
                className="text-[10px] px-1.5 py-0.5 rounded-full font-medium leading-none"
                style={{
                  backgroundColor: `#${label.color}25`,
                  color: `#${label.color}`,
                  border: `1px solid #${label.color}40`,
                }}
              >
                {label.name}
              </span>
            ))}
            <span className="text-[11px] text-content-tertiary">
              {t('issues.opened')} {timeAgo(issue.createdAt, t)} {t('issues.by')} {issue.author}
            </span>
            {issue.updatedAt !== issue.createdAt && (
              <span className="text-[10px] text-content-tertiary/60">
                {t('issues.updated')} {timeAgo(issue.updatedAt, t)}
              </span>
            )}
            {issue.assignees.length > 0 && (
              <span className="text-[11px] text-content-tertiary">
                → {issue.assignees.join(', ')}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Issue detail panel ── */

function IssueDetailPanel({ repoInfo, issueNumber }: { repoInfo: GitHubRepoInfo; issueNumber: number }) {
  const { t } = useTranslation();
  const selectIssue = useKanbanStore((s) => s.selectIssue);
  const openNewJobWithPrompt = useKanbanStore((s) => s.openNewJobWithPrompt);
  const [detail, setDetail] = useState<GitHubIssueDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setDetail(null);

    window.electronAPI.githubGetIssue(repoInfo.owner, repoInfo.repo, issueNumber)
      .then((data) => {
        if (!cancelled) {
          setDetail(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || 'Failed to load issue');
          setLoading(false);
        }
      });

    return () => { cancelled = true; };
  }, [repoInfo.owner, repoInfo.repo, issueNumber]);

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0 bg-surface-secondary">
      {/* Header */}
      <div className="shrink-0 border-b border-chrome-subtle/70">
        <div className="flex items-center justify-between px-4 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={() => selectIssue(null)}
              className="p-1 text-content-tertiary hover:text-content-secondary transition-colors rounded shrink-0"
              title={t('common.close')}
            >
              <XIcon size={14} />
            </button>
            {detail && (
              <span className="text-xs text-content-tertiary truncate">
                #{detail.issue.number}
              </span>
            )}
          </div>
          {detail && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => {
                  const issueUrl = detail.issue.htmlUrl;
                  const body = detail.issue.body ? `\n\n${detail.issue.body}` : '';
                  const prompt = `Issue #${detail.issue.number}: ${detail.issue.title}\n${issueUrl}${body}`;
                  openNewJobWithPrompt(prompt, { number: detail.issue.number, title: detail.issue.title });
                }}
                className="flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-md bg-btn-primary text-content-inverted hover:bg-btn-primary-hover transition-colors"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
                Create Job
              </button>
              <button
                onClick={() => window.electronAPI.shellOpenExternal(detail.issue.htmlUrl)}
                className="text-[11px] px-2 py-0.5 rounded text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/50 transition-colors"
                title={t('issues.github')}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="inline-block mr-1 -mt-px">
                  <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6" />
                  <polyline points="15 3 21 3 21 9" />
                  <line x1="10" y1="14" x2="21" y2="3" />
                </svg>
                {t('issues.github')}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex-1 flex items-center justify-center text-content-tertiary text-sm">
          <svg className="animate-spin mr-2 h-4 w-4" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          {t('common.loading')}
        </div>
      ) : error ? (
        <div className="flex-1 flex items-center justify-center px-8">
          <p className="text-content-secondary text-sm">{error}</p>
        </div>
      ) : detail ? (
        <div className="flex-1 overflow-y-auto">
          {/* Issue header */}
          <div className="px-4 pt-4 pb-3">
            <h2 className="text-base font-semibold text-content-primary leading-snug mb-2">
              {detail.issue.title}
            </h2>
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full font-medium ${
                detail.issue.state === 'open'
                  ? 'bg-green-500/15 text-green-500 border border-green-500/30'
                  : 'bg-purple-500/15 text-purple-500 border border-purple-500/30'
              }`}>
                {detail.issue.state === 'open' ? (
                  <svg width="10" height="10" viewBox="0 0 16 16" fill="none">
                    <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.5" />
                    <circle cx="8" cy="8" r="2" fill="currentColor" />
                  </svg>
                ) : (
                  <svg width="10" height="10" viewBox="0 0 16 16" fill="none">
                    <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.5" />
                    <path d="M5 8l2 2 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
                {detail.issue.state === 'open' ? t('issues.open') : t('issues.closed')}
              </span>
              {detail.issue.labels.map((label) => (
                <span
                  key={label.name}
                  className="text-[10px] px-1.5 py-0.5 rounded-full font-medium leading-none"
                  style={{
                    backgroundColor: `#${label.color}25`,
                    color: `#${label.color}`,
                    border: `1px solid #${label.color}40`,
                  }}
                >
                  {label.name}
                </span>
              ))}
            </div>
            <div className="flex items-center gap-3 mt-2 text-[11px] text-content-tertiary flex-wrap">
              <span>
                {t('issues.openedBy')} <span className="text-content-secondary font-medium">{detail.issue.author}</span> {t('issues.on')} {formatDate(detail.issue.createdAt)}
              </span>
              {detail.issue.assignees.length > 0 && (
                <span>
                  {t('issues.assignedTo')} <span className="text-content-secondary font-medium">{detail.issue.assignees.join(', ')}</span>
                </span>
              )}
              {detail.issue.milestone && (
                <span>
                  milestone <span className="text-content-secondary font-medium">{detail.issue.milestone}</span>
                </span>
              )}
            </div>
          </div>

          {/* Issue body */}
          {detail.issue.body && (
            <div className="px-4 pb-4 border-b border-chrome/20">
              <MarkdownRenderer content={detail.issue.body} />
            </div>
          )}

          {/* Comments */}
          {detail.comments.length > 0 && (
            <div className="px-4 pt-3 pb-4">
              <div className="text-[11px] font-medium text-content-tertiary uppercase tracking-wider mb-3">
                {t('issues.comments')} ({detail.comments.length})
              </div>
              <div className="space-y-3">
                {detail.comments.map((comment) => (
                  <CommentCard key={comment.id} comment={comment} />
                ))}
              </div>
            </div>
          )}

          {detail.comments.length === 0 && !detail.issue.body && (
            <div className="flex items-center justify-center h-32 text-content-tertiary text-sm">
              {t('issues.noDescriptionOrComments')}
            </div>
          )}
        </div>
      ) : null}

    </div>
  );
}

/* ── Comment card ── */

function CommentCard({ comment }: { comment: GitHubComment }) {
  const { t } = useTranslation();
  return (
    <div className="rounded-lg border border-chrome-subtle/40 bg-surface-primary overflow-hidden">
      <div className="flex items-center gap-2 px-3 py-1.5 bg-surface-tertiary/30 border-b border-chrome-subtle/30">
        <span className="text-[11px] font-medium text-content-secondary">{comment.author}</span>
        <span className="text-[10px] text-content-tertiary">{timeAgo(comment.createdAt, t)}</span>
      </div>
      <div className="px-3 py-2.5">
        <MarkdownRenderer content={comment.body} />
      </div>
    </div>
  );
}
