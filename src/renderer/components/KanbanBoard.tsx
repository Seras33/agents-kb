import { useMemo } from 'react';
import { useKanbanStore } from '../hooks/useKanbanStore';
import { KanbanColumn } from './KanbanColumn';
import type { KanbanColumn as ColumnType } from '../types/index';

const columns: { id: ColumnType; label: string }[] = [
  { id: 'planning', label: 'Planning' },
  { id: 'development', label: 'Development' },
  { id: 'done', label: 'Done' },
];

export function KanbanBoard() {
  const jobs = useKanbanStore((s) => s.jobs);
  const selectedProjectId = useKanbanStore((s) => s.selectedProjectId);
  const selectedWorktreeId = useKanbanStore((s) => s.selectedWorktreeId);
  const searchQuery = useKanbanStore((s) => s.searchQuery);
  const selectJob = useKanbanStore((s) => s.selectJob);
  const showArchived = useKanbanStore((s) => s.showArchivedJobs);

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

  // Archived jobs are hidden from all columns by default
  const planningJobs = useMemo(() => filteredJobs.filter((j) => j.column === 'planning' && !j.archivedAt), [filteredJobs]);
  const developmentJobs = useMemo(() => filteredJobs.filter((j) => j.column === 'development' && !j.archivedAt), [filteredJobs]);
  const activeDoneJobs = useMemo(() => filteredJobs.filter((j) => j.column === 'done' && !j.archivedAt), [filteredJobs]);
  const archivedJobs = useMemo(() => filteredJobs.filter((j) => !!j.archivedAt), [filteredJobs]);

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
      {columns.map((col) => (
        <KanbanColumn
          key={col.id}
          column={col.id}
          label={col.label}
          jobs={columnJobs[col.id]}
          archivableJobs={col.id === 'done' ? activeDoneJobs : undefined}
        />
      ))}
    </div>
  );
}
