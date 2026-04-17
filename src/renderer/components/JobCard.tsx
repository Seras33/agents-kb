import { useState, useRef, useEffect, useCallback, memo } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useKanbanStore } from '../hooks/useKanbanStore';
import { NotificationBadge } from './NotificationBadge';
import { formatDuration, useNow } from '../utils/duration';
import type { Job, JobStatus, FollowUp, KanbanColumn } from '../types/index';
import { getProjectColor, getWorktreeColor, getThinkingDisplay, normalizeEffortForThinking } from '../types/index';
import { BrainIcon } from './Icons';
import { StageIcon, getStageShortLabel } from './StageIcon';

interface JobCardProps {
  job: Job;
  /** Indent depth in the same-column dependency chain (0 = root). */
  depth?: number;
  /** True when this job's predecessor is also in the same column (so we draw a connector). */
  hasSameColumnPredecessor?: boolean;
  /** True when this job is the last dependent of its predecessor (connector bottom stub only). */
  isLastChild?: boolean;
  /** Count of direct dependents living in the same column. */
  sameColumnDependentCount?: number;
  /** Whether this predecessor's sub-chain is collapsed. */
  collapsed?: boolean;
  /** Toggle collapse on the predecessor. Undefined when there are no same-column dependents. */
  onToggleCollapse?: () => void;
}

const statusKeys: Record<JobStatus, string> = {
  'running': 'jobCard.status.running',
  'waiting-input': 'jobCard.status.needsInput',
  'plan-ready': 'jobCard.status.planReady',
  'completed': 'jobCard.status.done',
  'error': 'jobCard.status.error',
  'rejected': 'jobCard.status.rejected',
  'blocked': 'jobCard.status.blocked',
  'paused': 'jobCard.status.paused',
};

const statusColors: Record<JobStatus, string> = {
  'running': 'text-status-running',
  'waiting-input': 'text-status-waiting',
  'plan-ready': 'text-status-plan-ready',
  'completed': 'text-status-completed',
  'error': 'text-status-error',
  'rejected': 'text-status-error',
  'blocked': 'text-content-tertiary',
  'paused': 'text-amber-500',
};

export const JobCard = memo(function JobCard({
  job,
  depth = 0,
  hasSameColumnPredecessor = false,
  isLastChild = false,
  sameColumnDependentCount = 0,
  collapsed = false,
  onToggleCollapse,
}: JobCardProps) {
  const { t } = useTranslation();
  const selectJob = useKanbanStore((s) => s.selectJob);
  const openNewJobQueuedAfter = useKanbanStore((s) => s.openNewJobQueuedAfter);
  const isSelected = useKanbanStore((s) => s.selectedJobId === job.id);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(null);
  const canQueueAfter = job.column !== 'done' && !job.archivedAt;
  const predecessorTitle = useKanbanStore((s) => {
    if ((job.status !== 'blocked' && job.status !== 'paused') || !job.dependsOnJobId) return null;
    const p = s.jobs.find((j) => j.id === job.dependsOnJobId);
    const raw = p?.title || p?.prompt;
    return raw ? raw.slice(0, 72) : null;
  });
  const dependentCount = useKanbanStore((s) =>
    s.jobs.filter((j) => j.dependsOnJobId === job.id && (j.status === 'blocked' || j.status === 'paused')).length,
  );
  const firstDependentId = useKanbanStore((s) => {
    if (dependentCount === 0) return null;
    const d = s.jobs.find((j) => j.dependsOnJobId === job.id && (j.status === 'blocked' || j.status === 'paused'));
    return d?.id ?? null;
  });
  const hasCrossColumnPredecessor =
    !!job.dependsOnJobId && !hasSameColumnPredecessor && !!predecessorTitle;
  const hasCrossColumnDependents = dependentCount > sameColumnDependentCount;
  const project = useKanbanStore((s) => s.projects.find((p) => p.id === job.projectId));
  const projectColor = getProjectColor(project?.color);
  const worktreeIndex = job.worktreeId
    ? (project?.worktrees?.findIndex((w) => w.id === job.worktreeId) ?? -1)
    : -1;
  const worktreeColor = worktreeIndex >= 0 ? getWorktreeColor(worktreeIndex) : null;
  const [expanded, setExpanded] = useState(false);
  const [isClamped, setIsClamped] = useState(false);
  const promptRef = useRef<HTMLDivElement>(null);
  const isActive = job.status === 'running' || job.status === 'waiting-input';
  const now = useNow(isActive ? 1000 : 0);

  useEffect(() => {
    const el = promptRef.current;
    if (!el) return;

    const check = () => setIsClamped(el.scrollHeight > el.clientHeight);
    check();

    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [job.prompt, job.title, expanded]);

  const needsAttention = job.status === 'waiting-input' || job.status === 'plan-ready';
  const hasRevertedSteps = job.followUps?.some((f) => f.rolledBack) ?? false;
  const canDrag = job.column === 'planning' && job.status === 'plan-ready';

  const handleClick = useCallback(() => {
    selectJob(isSelected ? null : job.id);
  }, [selectJob, isSelected, job.id]);

  const toggleExpanded = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setExpanded(prev => !prev);
  }, []);

  const handleDragStart = useCallback((e: React.DragEvent) => {
    e.dataTransfer.setData('text/plain', job.id);
    e.dataTransfer.effectAllowed = 'move';
  }, [job.id]);

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    if (!canQueueAfter) return;
    e.preventDefault();
    e.stopPropagation();
    setCtxMenu({ x: e.clientX, y: e.clientY });
  }, [canQueueAfter]);

  const indentPx = depth > 0 ? 16 + (depth - 1) * 12 : 0;

  const card = (
    <div
      className={`
        w-full text-left rounded-lg border-l-[3px] transition-all cursor-pointer
        ${isSelected
          ? 'bg-selected-bg ring-1 ring-selected-border'
          : 'bg-surface-elevated hover:bg-surface-tertiary/40'
        }
        ${job.archivedAt ? 'opacity-50' : ''}
        ${canDrag ? 'cursor-grab active:cursor-grabbing' : ''}
      `}
      style={{
        borderLeftColor: projectColor,
        ...((job.status === 'blocked' || job.status === 'paused') && job.dependsOnJobId ? { borderLeftStyle: 'dashed' } : {}),
      }}
      draggable={canDrag}
      onDragStart={canDrag ? handleDragStart : undefined}
      onClick={handleClick}
      onContextMenu={handleContextMenu}
    >
      <div className="px-3 py-2.5">
        {/* Top row: project + branch + status */}
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-1.5 min-w-0">
            {project && (
              <span className="flex items-center gap-1 min-w-0">

                <span className="text-[9px] font-semibold text-content-tertiary uppercase tracking-[0.08em] truncate">
                  {project.name}
                </span>
              </span>
            )}
            {job.branch && (
              <span
                className={`flex items-center gap-0.5 text-[9px] font-medium rounded px-1 py-px max-w-[100px]`}
                style={{ backgroundColor: (worktreeColor || projectColor) + '22', color: worktreeColor || projectColor }}
                title={job.worktreeId ? `Worktree: ${job.branch}` : job.branch}
              >
                {job.worktreeId ? (
                  <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                    <path d="M8 2v5" />
                    <path d="M8 7L4 12" />
                    <path d="M8 7l4 5" />
                    <circle cx="4" cy="13" r="1.5" />
                    <circle cx="12" cy="13" r="1.5" />
                    <circle cx="8" cy="1" r="1" />
                  </svg>
                ) : (
                  <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                    <line x1="6" y1="3" x2="6" y2="13" />
                    <circle cx="6" cy="3" r="2" />
                    <circle cx="12" cy="5" r="2" />
                    <path d="M12 7c0 3-2 4-6 6" />
                  </svg>
                )}
                <span className="truncate">{job.branch}</span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 ml-auto shrink-0 whitespace-nowrap">
            {/* {job.status === 'running' && (
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-active-ping opacity-75" />
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-active-indicator" />
              </span>
            )} */}
            {hasRevertedSteps && (
              <span className="text-semantic-error/70" title={t('jobCard.hasRevertedSteps')}>
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                  <path d="M2 6h5M4.5 3.5L2 6l2.5 2.5" />
                </svg>
              </span>
            )}
            <span className={`text-[10px] font-semibold uppercase tracking-wide ${job.status === "running" ? "animate-pulse" : ""} ${statusColors[job.status]}`}>
              {job.archivedAt ? t('jobCard.archived') : t(statusKeys[job.status])}
            </span>
            {needsAttention && <NotificationBadge />}
          </div>
        </div>

        {/* Prompt timeline */}
        {job.followUps && job.followUps.length > 0 ? (
          <CardTimeline prompt={job.prompt} jobTitle={job.title} followUps={job.followUps} expanded={expanded} promptRef={promptRef} isActive={isActive} />
        ) : (
          <div ref={promptRef}>
            {job.title ? (
              <>
                <div className={`text-[13px] leading-snug font-semibold text-content-primary ${expanded ? '' : 'line-clamp-2'}`}>
                  {job.title}
                </div>
                {expanded && (
                  <div className="text-[12px] leading-snug text-content-tertiary mt-1 whitespace-pre-wrap break-words">
                    {job.prompt}
                  </div>
                )}
              </>
            ) : (
              <div className={`text-[13px] leading-snug font-medium text-content-primary whitespace-pre-wrap break-words ${expanded ? '' : 'line-clamp-2'}`}>
                {job.prompt}
              </div>
            )}
          </div>
        )}

        {/* Expand/collapse */}
        {(isClamped || expanded) && (
          <button
            onClick={toggleExpanded}
            className="text-[10px] text-interactive-link hover:text-interactive-link-hover mt-0.5"
          >
            {expanded ? t('jobCard.less') : t('jobCard.more')}
          </button>
        )}

        {(job.status === 'blocked' || job.status === 'paused') && predecessorTitle && (
          <div
            className={`flex items-center gap-1.5 mt-1.5 ${hasCrossColumnPredecessor ? 'cursor-pointer hover:text-content-secondary' : ''}`}
            title={predecessorTitle}
            onClick={
              hasCrossColumnPredecessor
                ? (e) => {
                    e.stopPropagation();
                    if (job.dependsOnJobId) selectJob(job.dependsOnJobId);
                  }
                : undefined
            }
          >
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-content-tertiary">
              <path d="M10 2a2.5 2.5 0 0 1 0 5H6a2.5 2.5 0 0 0 0 5h4" />
              <circle cx="4" cy="4.5" r="1.5" />
              <circle cx="12" cy="11.5" r="1.5" />
            </svg>
            <span className={`text-[10px] truncate ${hasCrossColumnPredecessor ? 'text-interactive-link' : 'text-content-tertiary'}`}>
              {t('jobCard.waitingOn', { title: predecessorTitle })}
            </span>
          </div>
        )}

        {dependentCount > 0 && (
          <div
            className={`flex items-center gap-1.5 mt-1.5 ${onToggleCollapse || (hasCrossColumnDependents && firstDependentId) ? 'cursor-pointer hover:text-content-secondary' : ''}`}
            onClick={
              onToggleCollapse
                ? (e) => {
                    e.stopPropagation();
                    onToggleCollapse();
                  }
                : hasCrossColumnDependents && firstDependentId
                ? (e) => {
                    e.stopPropagation();
                    selectJob(firstDependentId);
                  }
                : undefined
            }
            title={onToggleCollapse ? t('jobCard.toggleChain') : undefined}
          >
            {onToggleCollapse ? (
              <svg
                width="12"
                height="12"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={`shrink-0 text-content-tertiary transition-transform ${collapsed ? '' : 'rotate-90'}`}
              >
                <path d="M6 4l4 4-4 4" />
              </svg>
            ) : (
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-content-tertiary">
                <path d="M10 2a2.5 2.5 0 0 1 0 5H6a2.5 2.5 0 0 0 0 5h4" />
                <circle cx="4" cy="4.5" r="1.5" />
                <circle cx="12" cy="11.5" r="1.5" />
              </svg>
            )}
            <span className={`text-[10px] ${hasCrossColumnDependents && !onToggleCollapse ? 'text-interactive-link' : 'text-content-tertiary'}`}>
              {t('jobCard.blocksOthers', { count: dependentCount })}
            </span>
          </div>
        )}

        {/* Phase timers */}
        <PhaseDurations job={job} now={now} />
      </div>
    </div>
  );

  const contextMenu = ctxMenu && createPortal(
    <div className="fixed inset-0 z-[120]" onClick={() => setCtxMenu(null)} onContextMenu={(e) => { e.preventDefault(); setCtxMenu(null); }}>
      <div
        className="absolute min-w-[180px] rounded-lg border border-chrome/60 bg-surface-elevated shadow-2xl py-1"
        style={{ left: ctxMenu.x, top: ctxMenu.y }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="w-full text-left px-3 py-1.5 text-xs text-content-primary hover:bg-surface-tertiary/60 transition-colors flex items-center gap-2"
          onClick={() => {
            setCtxMenu(null);
            openNewJobQueuedAfter(job);
          }}
        >
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-content-tertiary">
            <path d="M10 2a2.5 2.5 0 0 1 0 5H6a2.5 2.5 0 0 0 0 5h4" />
            <circle cx="4" cy="4.5" r="1.5" />
            <circle cx="12" cy="11.5" r="1.5" />
          </svg>
          {t('jobCard.queueAfter')}
        </button>
      </div>
    </div>,
    document.body,
  );

  if (depth === 0) return <>{card}{contextMenu}</>;

  return (
    <div className="relative" style={{ paddingLeft: indentPx }}>
      {hasSameColumnPredecessor && (
        <>
          <span
            aria-hidden
            className="absolute border-l border-surface-tertiary"
            style={{
              left: indentPx - 8,
              top: -8,
              bottom: isLastChild ? '50%' : -8,
            }}
          />
          <span
            aria-hidden
            className="absolute border-t border-surface-tertiary"
            style={{
              left: indentPx - 8,
              width: 8,
              top: '50%',
            }}
          />
        </>
      )}
      {card}
      {contextMenu}
    </div>
  );
});

function getEffectivePausedMs(job: Job, now: number): number {
  let paused = job.totalPausedMs || 0;
  if ((job.status === 'waiting-input' || job.status === 'plan-ready') && job.waitingStartedAt) {
    paused += now - new Date(job.waitingStartedAt).getTime();
  }
  return paused;
}

function getBadge(catalog: { value: string; badge: string }[], value: string): string {
  return catalog.find((o) => o.value === value)?.badge || '';
}

function PhaseDurations({ job, now }: { job: Job; now: number }) {
  const settings = useKanbanStore((s) => s.settings);
  const availableModels = useKanbanStore((s) => s.availableModels);
  const pausedMs = getEffectivePausedMs(job, now);
  const phases: { stage: Extract<KanbanColumn, 'planning' | 'development'>; value: string; active: boolean }[] = [];

  const errorEnd = job.erroredAt ? new Date(job.erroredAt).getTime() : null;

  if (job.planningStartedAt) {
    const isLive = job.column === 'planning' && !job.planningEndedAt && job.status !== 'plan-ready' && job.status !== 'error';
    const end = job.planningEndedAt
      ? new Date(job.planningEndedAt).getTime()
      : (job.status === 'error' && job.column === 'planning' ? errorEnd : (job.column === 'planning' ? now : null));
    const phasePaused = job.column === 'planning' ? pausedMs : (job.totalPausedMs || 0);
    if (end) {
      phases.push({
        stage: 'planning',
        value: formatDuration(new Date(job.planningStartedAt).getTime() - (job.planningElapsedMs || 0), end, phasePaused),
        active: isLive,
      });
    }
  }

  if (job.developmentStartedAt) {
    const isLive = job.column === 'development' && !job.completedAt && job.status !== 'error';
    const end = job.completedAt
      ? new Date(job.completedAt).getTime()
      : (job.status === 'error' && job.column === 'development' ? errorEnd : (job.column === 'development' ? now : null));
    // Subtract planning pauses so only dev pauses count
    const phasePaused = job.column === 'development'
      ? Math.max(0, pausedMs - (job.planningPausedMs || 0))
      : Math.max(0, (job.totalPausedMs || 0) - (job.planningPausedMs || 0));
    if (end) {
      phases.push({
        stage: 'development',
        value: formatDuration(new Date(job.developmentStartedAt).getTime() - (job.developmentElapsedMs || 0), end, phasePaused),
        active: isLive,
      });
    }
  }

  // Determine model/thinking badges
  const effectiveModel = job.model || settings.defaultModel;
  const effectiveThinkingMode = job.thinkingMode || settings.defaultThinkingMode;
  const modelEntry = availableModels.find((o) => o.value === effectiveModel);
  const defaultModelEntry = availableModels.find((o) => o.value === settings.defaultModel);
  const effectiveEffort = normalizeEffortForThinking(
    modelEntry,
    effectiveThinkingMode,
    job.effort || settings.defaultEffort,
  );
  const defaultEffort = normalizeEffortForThinking(
    defaultModelEntry,
    settings.defaultThinkingMode,
    settings.defaultEffort,
  );
  const showBadges = settings.alwaysShowModelEffort
    || effectiveModel !== settings.defaultModel
    || effectiveThinkingMode !== settings.defaultThinkingMode
    || effectiveEffort !== defaultEffort;
  const modelLabel = modelEntry?.label || (settings.alwaysShowModelEffort ? defaultModelEntry?.label || '' : '');
  const thinkingDisplay = getThinkingDisplay(modelEntry, effectiveThinkingMode, effectiveEffort);
  const resolvedThinkingMode = effectiveThinkingMode ?? 'sdkDefault';
  const showThinking = resolvedThinkingMode !== 'disabled';

  if (phases.length === 0 && !showBadges) return null;

  return (
    <div className="mt-2 pt-1.5 border-t border-chrome-subtle/40 space-y-1.5">
      {showBadges && (modelLabel || showThinking) && (
        <div className="flex items-center gap-2 min-w-0">
          {modelLabel && (
            <span className="text-[9px] font-bold tracking-[0.08em] text-content-tertiary uppercase truncate" title={`Model: ${modelLabel}`}>
              {modelLabel}
            </span>
          )}
          {showThinking && thinkingDisplay.effortLabel && (
            <span
              className="flex items-center gap-1.5 text-content-tertiary min-w-0"
              title={`Thinking: ${thinkingDisplay.modeLabel}${thinkingDisplay.effortLabel ? ` · ${thinkingDisplay.effortLabel}` : ''}`}
            >
              <BrainIcon size={10} className="shrink-0 opacity-60" />
              <span className="text-[9px] font-bold tracking-[0.08em] uppercase truncate">
                {thinkingDisplay.effortLabel}
              </span>
            </span>
          )}
        </div>
      )}
      {phases.length > 0 && (
        <div className="flex items-center gap-3">
          {phases.map((p) => (
            <div key={p.stage} className="flex items-center gap-1.5">
              <StageIcon
                stage={p.stage}
                size={11}
                className={`shrink-0 ${p.active ? 'animate-pulse text-content-secondary' : 'text-content-tertiary'}`}
              />
              <span className="text-[9px] font-bold tracking-[0.1em] text-content-tertiary uppercase">
                {getStageShortLabel(p.stage)}
              </span>
              <span className="text-[11px] font-mono font-semibold text-content-secondary tabular-nums leading-none">
                {p.value}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CardTimeline({
  prompt,
  jobTitle,
  followUps,
  expanded,
  promptRef,
  isActive,
}: {
  prompt: string;
  jobTitle?: string;
  followUps: FollowUp[];
  expanded: boolean;
  promptRef: React.RefObject<HTMLDivElement | null>;
  isActive: boolean;
}) {
  return (
    <div ref={promptRef}>
      {/* Original title — styled identically to non-followup cards */}
      {jobTitle ? (
        <div className={`text-[13px] leading-snug font-semibold text-content-primary ${expanded ? '' : 'line-clamp-2'}`}>
          {jobTitle}
        </div>
      ) : (
        <div className={`text-[13px] leading-snug font-medium text-content-primary whitespace-pre-wrap break-words ${expanded ? '' : 'line-clamp-2'}`}>
          {prompt}
        </div>
      )}
      {expanded && jobTitle && (
        <div className="text-[12px] leading-snug text-content-tertiary mt-0.5 whitespace-pre-wrap break-words">
          {prompt}
        </div>
      )}

      {/* Follow-ups */}
      <div className="mt-1.5 pt-1.5 border-t border-chrome-subtle/30 space-y-0.5">
        {followUps.map((f, i) => {
          const isLast = i === followUps.length - 1;
          const isCurrent = isLast && isActive;
          const isRolledBack = !!f.rolledBack;
          return (
            <div key={i} className={`flex items-center gap-1.5 text-[11px] leading-snug ${isRolledBack ? 'opacity-50' : ''} ${isCurrent ? 'text-content-primary' : 'text-content-secondary'}`}>
              {isCurrent ? (
                <svg width="10" height="10" viewBox="0 0 16 16" className="shrink-0 animate-spin text-content-tertiary">
                  <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="28 10" strokeLinecap="round" />
                </svg>
              ) : isRolledBack ? (
                <span className="text-semantic-error/60 shrink-0 text-[10px] w-[10px] text-center">&times;</span>
              ) : (
                <span className="text-content-tertiary/60 shrink-0 text-[10px] w-[10px] text-center">+</span>
              )}
              <span className={`truncate ${isCurrent ? 'font-medium' : ''} ${isRolledBack ? 'line-through text-content-tertiary' : ''}`}>{f.title || f.prompt}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
