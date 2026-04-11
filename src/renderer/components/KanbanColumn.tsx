import { useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useKanbanStore } from '../hooks/useKanbanStore';
import { useElectronAPI } from '../hooks/useElectronAPI';
import { JobCard } from './JobCard';
import { StageIcon } from './StageIcon';
import type { Job, KanbanColumn as ColumnType } from '../types/index';

interface KanbanColumnProps {
  column: ColumnType;
  label: string;
  jobs: Job[];
  /** Non-archived jobs in Done column (used for "Archive all" button) */
  archivableJobs?: Job[];
}

export function KanbanColumn({ column, label, jobs, archivableJobs }: KanbanColumnProps) {
  const { t } = useTranslation();
  const api = useElectronAPI();
  const selectJob = useKanbanStore((s) => s.selectJob);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isArchiving, setIsArchiving] = useState(false);
  const isDevelopmentColumn = column === 'development';

  const handleArchiveAll = useCallback(async () => {
    if (!archivableJobs?.length || isArchiving) return;
    setIsArchiving(true);
    try {
      for (const job of archivableJobs) {
        await api.jobsArchive(job.id);
        useKanbanStore.getState().patchJob(job.id, { archivedAt: new Date().toISOString() });
      }
    } catch {
      // ignore
    } finally {
      setIsArchiving(false);
    }
  }, [archivableJobs, isArchiving, api]);

  const handleEmptyClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) selectJob(null);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsDragOver(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const jobId = e.dataTransfer.getData('text/plain');
    if (jobId) {
      try {
        const updated = await api.jobsAcceptPlan(jobId);
        if (updated) {
          useKanbanStore.getState().updateJob(updated);
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to start development';
        window.alert(message);
      }
    }
  };

  return (
    <div className="flex-1 min-w-[280px] flex flex-col" onClick={handleEmptyClick}>
      {/* Column header */}
      <div className="flex items-center gap-2 px-2 pb-3">
        <StageIcon stage={column} size={14} className="shrink-0 text-content-tertiary" />
        <h2 className="text-sm font-semibold text-content-secondary">
          {label}
        </h2>
        <span className="text-xs text-content-tertiary bg-surface-tertiary px-1.5 py-0.5 rounded-full">
          {jobs.length}
        </span>
        {archivableJobs && archivableJobs.length > 0 && (
          <button
            onClick={handleArchiveAll}
            disabled={isArchiving}
            title={t('kanban.archiveAllDone')}
            className="ml-auto p-1 rounded text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary transition-colors disabled:opacity-50"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="21 8 21 21 3 21 3 8" />
              <rect x="1" y="3" width="22" height="5" />
              <line x1="10" y1="12" x2="14" y2="12" />
            </svg>
          </button>
        )}
      </div>

      {/* Cards */}
      <div
        className={`flex-1 overflow-y-auto space-y-2 px-1 pt-1 pb-4 rounded-lg transition-colors ${
          isDragOver ? 'ring-2 ring-interactive-focus ring-inset bg-surface-tertiary/30' : ''
        }`}
        onClick={handleEmptyClick}
        onDragOver={isDevelopmentColumn ? handleDragOver : undefined}
        onDragLeave={isDevelopmentColumn ? handleDragLeave : undefined}
        onDrop={isDevelopmentColumn ? handleDrop : undefined}
      >
        {jobs.map((job) => (
          <JobCard key={job.id} job={job} />
        ))}
        {jobs.length === 0 && (
          <div className="text-xs text-content-tertiary text-center py-8">
            {isDragOver ? t('kanban.dropToStart') : t('kanban.noJobs')}
          </div>
        )}
      </div>
    </div>
  );
}
