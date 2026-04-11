import { useState, useRef, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { createPortal } from 'react-dom';
import { useKanbanStore } from '../../hooks/useKanbanStore';
import { useShortcut } from '../../hooks/useShortcut';
import { ProjectSelect } from '../../components/ProjectSelect';
import { Input } from '../../components/Input';
import { Kbd } from '../../components/Kbd';

interface AddTerminalDialogProps {
  defaultProjectId: string | null;
  defaultWorktreeId?: string | null;
  pane?: 'left' | 'right' | null;
  onClose: () => void;
}

export function AddTerminalPopover({ defaultProjectId, defaultWorktreeId, pane, onClose }: AddTerminalDialogProps) {
  const { t } = useTranslation();
  const projects = useKanbanStore((s) => s.projects);
  const terminalTabs = useKanbanStore((s) => s.terminalTabs);
  const addTerminalTab = useKanbanStore((s) => s.addTerminalTab);
  const addTerminalTabToPane = useKanbanStore((s) => s.addTerminalTabToPane);

  const [projectId, setProjectId] = useState<string>(defaultProjectId ?? projects[0]?.id ?? '');
  const [worktreeId, setWorktreeId] = useState<string>(defaultWorktreeId ?? '');
  const [name, setName] = useState('');
  const nameInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const projectSelectRef = useRef<HTMLSelectElement>(null);

  // Get worktrees for selected project
  const selectedProject = projects.find((p) => p.id === projectId);
  const worktrees = selectedProject?.worktrees ?? [];

  // Reset worktree and default name when project changes
  const initialProjectRef = useRef(projectId);
  useEffect(() => {
    // Keep the defaultWorktreeId on the initial project; reset on manual project change
    if (projectId === initialProjectRef.current && defaultWorktreeId) {
      setWorktreeId(defaultWorktreeId);
    } else {
      setWorktreeId('');
    }
    const count = terminalTabs.filter((t) => t.projectId === projectId).length + 1;
    setName(`Terminal ${count}`);
  }, [projectId, terminalTabs, defaultWorktreeId]);

  // Focus and select name input on mount
  useEffect(() => {
    const t = setTimeout(() => nameInputRef.current?.select(), 50);
    return () => clearTimeout(t);
  }, []);

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [onClose]);

  const handleSubmit = useCallback(
    () => {
      if (!projectId || !name.trim()) return;
      const wId = worktreeId || undefined;
      if (pane) {
        addTerminalTabToPane(projectId, name.trim(), pane, wId);
      } else {
        addTerminalTab(projectId, name.trim(), wId);
      }
      onClose();
    },
    [projectId, name, worktreeId, pane, addTerminalTab, addTerminalTabToPane, onClose],
  );

  useShortcut('submitForm', handleSubmit, {
    ref: dialogRef,
    enabled: !!projectId && !!name.trim(),
  });

  useShortcut('focusProject', useCallback(() => {
    projectSelectRef.current?.focus();
    projectSelectRef.current?.showPicker?.();
  }, []), { ref: dialogRef, enabled: projects.length > 0 });

  if (projects.length === 0) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-surface-overlay/40 backdrop-blur-[2px]" />
      <div
        ref={dialogRef}
        className="relative w-80 p-6 rounded-xl border border-chrome/50 bg-surface-elevated shadow-2xl animate-[dialogIn_150ms_ease-out]"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-semibold mb-4">{t('terminal.newTerminal')}</h2>

        {/* Project selector */}
        <div className="mb-4">
          <label className="flex items-center justify-between text-xs font-medium text-content-secondary uppercase tracking-wider mb-1.5">
            {t('terminal.project')}
            <Kbd shortcutId="focusProject" />
          </label>
          <ProjectSelect
            ref={projectSelectRef}
            projects={projects}
            value={projectId}
            onChange={setProjectId}
          />
        </div>

        {/* Worktree selector (only if project has worktrees) */}
        {worktrees.length > 0 && (
          <div className="mb-4">
            <label className="block text-xs font-medium text-content-secondary uppercase tracking-wider mb-1.5">
              {t('terminal.worktree')}
            </label>
            <div className="relative">
              <select
                value={worktreeId}
                onChange={(e) => setWorktreeId(e.target.value)}
                className="w-full appearance-none pl-3 pr-10 py-2 text-sm rounded-lg border border-chrome bg-surface-elevated focus:outline-none focus:ring-2 focus:ring-focus-ring/40"
              >
                <option value="">{t('terminal.mainDirectory')}</option>
                {worktrees.map((wt) => (
                  <option key={wt.id} value={wt.id}>
                    {wt.label || wt.branch}
                  </option>
                ))}
              </select>
              <svg
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-content-secondary"
                width="14"
                height="14"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 6l4 4 4-4" />
              </svg>
            </div>
          </div>
        )}

        {/* Name input */}
        <div className="mb-4">
          <label className="block text-xs font-medium text-content-secondary uppercase tracking-wider mb-1.5">
            {t('terminal.name')}
          </label>
          <Input
            ref={nameInputRef}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('terminal.terminalName')}
            autoFocus
          />
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm rounded-lg border border-chrome hover:bg-surface-tertiary transition-colors"
          >
            {t('common.cancel')}
          </button>
          <button
            onClick={handleSubmit}
            disabled={!projectId || !name.trim()}
            className="px-4 py-2 text-sm rounded-lg bg-btn-primary text-content-inverted font-medium hover:bg-btn-primary-hover disabled:opacity-40 transition-colors"
          >
            {t('common.create')}<Kbd shortcutId="submitForm" />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
