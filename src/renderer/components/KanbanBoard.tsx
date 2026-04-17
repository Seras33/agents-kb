import { useMemo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useKanbanStore } from '../hooks/useKanbanStore';
import { KanbanColumn } from './KanbanColumn';
import type { KanbanColumn as ColumnType } from '../types/index';
import type { Job, JobSortField } from '../types/index';

const columnIds: ColumnType[] = ['planning', 'development', 'done'];

function getEndDate(j: Job): string {
  return j.completedAt ?? j.erroredAt ?? j.createdAt;
}

function sortJobs(jobs: Job[], field: JobSortField, asc: boolean): Job[] {
  const sorted = [...jobs].sort((a, b) => {
    let cmp: number;
    switch (field) {
      case 'completedAt':
        cmp = getEndDate(a).localeCompare(getEndDate(b));
        break;
      case 'createdAt':
        cmp = a.createdAt.localeCompare(b.createdAt);
        break;
      case 'title': {
        const tA = (a.title ?? a.prompt).toLowerCase();
        const tB = (b.title ?? b.prompt).toLowerCase();
        cmp = tA.localeCompare(tB);
        break;
      }
    }
    return asc ? cmp : -cmp;
  });
  return sorted;
}

/**
 * Reorder jobs so every dependent immediately follows its predecessor when
 * both live in the same column. Chains recurse depth-first so A←B←C renders as
 * A, B, C. Jobs whose predecessor is in another column (or has no predecessor)
 * remain as roots in their current sorted order.
 */
function groupChains(sorted: Job[]): Job[] {
  const inColumn = new Set(sorted.map((j) => j.id));
  const byPred = new Map<string, Job[]>();
  const roots: Job[] = [];
  for (const j of sorted) {
    if (j.dependsOnJobId && inColumn.has(j.dependsOnJobId)) {
      const list = byPred.get(j.dependsOnJobId);
      if (list) list.push(j);
      else byPred.set(j.dependsOnJobId, [j]);
    } else {
      roots.push(j);
    }
  }
  const out: Job[] = [];
  const walk = (j: Job) => {
    out.push(j);
    const children = byPred.get(j.id);
    if (children) children.forEach(walk);
  };
  roots.forEach(walk);
  return out;
}

export function KanbanBoard() {
  const { t } = useTranslation();
  const jobs = useKanbanStore((s) => s.jobs);
  const selectedProjectId = useKanbanStore((s) => s.selectedProjectId);
  const selectedWorktreeId = useKanbanStore((s) => s.selectedWorktreeId);
  const searchQuery = useKanbanStore((s) => s.searchQuery);
  const selectJob = useKanbanStore((s) => s.selectJob);
  const showArchived = useKanbanStore((s) => s.showArchivedJobs);
  const jobSortField = useKanbanStore((s) => s.jobSortField);
  const jobSortAsc = useKanbanStore((s) => s.jobSortAsc);

  const filteredJobs = useMemo(
    () => {
      let result = jobs;
      if (selectedProjectId) {
        result = result.filter((j) => j.projectId === selectedProjectId);
        if (selectedWorktreeId) result = result.filter((j) => j.worktreeId === selectedWorktreeId);
      }
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        result = result.filter((j) =>
          (j.title && j.title.toLowerCase().includes(q)) ||
          j.prompt.toLowerCase().includes(q) ||
          (j.branch && j.branch.toLowerCase().includes(q)),
        );
      }
      return result;
    },
    [jobs, selectedProjectId, selectedWorktreeId, searchQuery],
  );

  const sort = useCallback(
    (list: Job[]) => groupChains(sortJobs(list, jobSortField, jobSortAsc)),
    [jobSortField, jobSortAsc],
  );

  // Archived jobs are hidden from all columns by default
  const planningJobs = useMemo(() => sort(filteredJobs.filter((j) => j.column === 'planning' && !j.archivedAt)), [filteredJobs, sort]);
  const developmentJobs = useMemo(() => sort(filteredJobs.filter((j) => j.column === 'development' && !j.archivedAt)), [filteredJobs, sort]);
  const activeDoneJobs = useMemo(() => sort(filteredJobs.filter((j) => j.column === 'done' && !j.archivedAt)), [filteredJobs, sort]);
  const archivedJobs = useMemo(() => sort(filteredJobs.filter((j) => !!j.archivedAt)), [filteredJobs, sort]);

  // When "Show archived" is active, archived jobs appear in the Done column
  const doneJobs = useMemo(
    () => showArchived ? [...activeDoneJobs, ...archivedJobs] : activeDoneJobs,
    [showArchived, activeDoneJobs, archivedJobs],
  );

  const columnJobs = useMemo(() => ({
    planning: planningJobs,
    development: developmentJobs,
    done: doneJobs,
  }), [planningJobs, developmentJobs, doneJobs]);

  return (
    <div
      className="flex-1 flex gap-4 px-4 pt-1.5 overflow-x-auto min-w-0"
      onClick={(e) => {
        if (e.target === e.currentTarget) selectJob(null);
      }}
    >
      {columnIds.map((id) => (
        <KanbanColumn
          key={id}
          column={id}
          label={t(`kanban.columns.${id}`)}
          jobs={columnJobs[id]}
          archivableJobs={id === 'done' ? activeDoneJobs : undefined}
        />
      ))}
    </div>
  );
}
