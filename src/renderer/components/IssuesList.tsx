import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { useKanbanStore } from '../hooks/useKanbanStore';
import { MarkdownRenderer } from './MarkdownRenderer';
import { XIcon, ChevronDownIcon } from './Icons';
import type { GitHubIssue, GitHubRepoInfo, GitHubComment, GitHubIssueDetail, GitHubLabel } from '../types/index';

const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

type StateFilter = 'open' | 'closed' | 'all';

function timeAgo(dateStr: string): string {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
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
              Clear filter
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
  const [repoInfo, setRepoInfo] = useState<GitHubRepoInfo | null>(null);
  const [issues, setIssues] = useState<GitHubIssue[]>([]);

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
        setError('This project is not hosted on GitHub or has no remote configured.');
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
        setError('GitHub API rate limit exceeded. Try again later.');
      } else if (err.message?.includes('404')) {
        setError('Repository not found or private. Run "gh auth login" in a terminal to authenticate.');
      } else {
        setError(`Failed to fetch issues: ${err.message || 'Unknown error'}`);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId, issuesCache, setIssuesCache]);

  useEffect(() => {
    fetchIssues();
  }, [selectedProjectId]); // eslint-disable-line react-hooks/exhaustive-deps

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

    return result;
  }, [issues, stateFilter, assigneeFilter, labelFilter, milestoneFilter, authorFilter, searchQuery]);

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
        Loading issues...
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
            Retry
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
            Open ({openCount})
          </button>
          <button
            onClick={() => setStateFilter('closed')}
            className={`text-xs px-2 py-0.5 rounded font-medium transition-colors ${
              stateFilter === 'closed'
                ? 'text-content-primary bg-surface-tertiary'
                : 'text-content-tertiary hover:text-content-secondary'
            }`}
          >
            Closed ({closedCount})
          </button>
          <button
            onClick={() => setStateFilter('all')}
            className={`text-xs px-2 py-0.5 rounded font-medium transition-colors ${
              stateFilter === 'all'
                ? 'text-content-primary bg-surface-tertiary'
                : 'text-content-tertiary hover:text-content-secondary'
            }`}
          >
            All
          </button>

          {/* Separator */}
          <div className="w-px h-4 bg-chrome/30 mx-1" />

          {/* Filter dropdowns */}
          <FilterDropdown
            label="Label"
            value={labelFilter}
            options={filterOptions.labels}
            onChange={setLabelFilter}
            colorMap={filterOptions.labelColors}
          />
          <FilterDropdown
            label="Assignee"
            value={assigneeFilter}
            options={filterOptions.assignees}
            onChange={setAssigneeFilter}
          />
          <FilterDropdown
            label="Milestone"
            value={milestoneFilter}
            options={filterOptions.milestones}
            onChange={setMilestoneFilter}
          />
          <FilterDropdown
            label="Author"
            value={authorFilter}
            options={filterOptions.authors}
            onChange={setAuthorFilter}
          />

          {/* Clear all filters */}
          {hasActiveFilters && (
            <button
              onClick={clearAllFilters}
              className="text-[11px] px-1.5 py-0.5 rounded text-content-tertiary hover:text-content-secondary transition-colors"
              title="Clear all filters"
            >
              <XIcon size={10} />
            </button>
          )}
        </div>

        <button
          onClick={() => fetchIssues(true)}
          disabled={loading}
          className="text-xs px-2 py-1 rounded text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/50 transition-colors disabled:opacity-40 shrink-0"
          title="Refresh issues"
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
              {searchQuery || hasActiveFilters ? 'No issues match your filters' : 'No issues'}
            </div>
          ) : (
            <div className="divide-y divide-chrome/20">
              {filteredIssues.map((issue) => (
                <IssueRow key={issue.number} issue={issue} isSelected={issue.number === selectedIssueNumber} />
              ))}
            </div>
          )}
        </div>

        {/* Detail panel */}
        {selectedIssueNumber && repoInfo && (
          <IssueDetailPanel repoInfo={repoInfo} issueNumber={selectedIssueNumber} />
        )}
      </div>
    </div>
  );
}

/* ── Issue row ── */

function IssueRow({ issue, isSelected }: { issue: GitHubIssue; isSelected: boolean }) {
  const selectIssue = useKanbanStore((s) => s.selectIssue);

  return (
    <div
      className={`px-4 py-2.5 transition-colors cursor-pointer group ${
        isSelected
          ? 'bg-surface-tertiary/60'
          : 'hover:bg-surface-tertiary/30'
      }`}
      onClick={() => selectIssue(issue.number)}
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
              opened {timeAgo(issue.createdAt)} by {issue.author}
            </span>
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
  const selectIssue = useKanbanStore((s) => s.selectIssue);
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
              title="Close"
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
            <button
              onClick={() => window.electronAPI.shellOpenExternal(detail.issue.htmlUrl)}
              className="text-[11px] px-2 py-0.5 rounded text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/50 transition-colors shrink-0"
              title="Open on GitHub"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="inline-block mr-1 -mt-px">
                <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6" />
                <polyline points="15 3 21 3 21 9" />
                <line x1="10" y1="14" x2="21" y2="3" />
              </svg>
              GitHub
            </button>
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
          Loading...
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
                {detail.issue.state === 'open' ? 'Open' : 'Closed'}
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
                opened by <span className="text-content-secondary font-medium">{detail.issue.author}</span> on {formatDate(detail.issue.createdAt)}
              </span>
              {detail.issue.assignees.length > 0 && (
                <span>
                  assigned to <span className="text-content-secondary font-medium">{detail.issue.assignees.join(', ')}</span>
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
                Comments ({detail.comments.length})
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
              No description or comments
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

/* ── Comment card ── */

function CommentCard({ comment }: { comment: GitHubComment }) {
  return (
    <div className="rounded-lg border border-chrome-subtle/40 bg-surface-primary overflow-hidden">
      <div className="flex items-center gap-2 px-3 py-1.5 bg-surface-tertiary/30 border-b border-chrome-subtle/30">
        <span className="text-[11px] font-medium text-content-secondary">{comment.author}</span>
        <span className="text-[10px] text-content-tertiary">{timeAgo(comment.createdAt)}</span>
      </div>
      <div className="px-3 py-2.5">
        <MarkdownRenderer content={comment.body} />
      </div>
    </div>
  );
}
