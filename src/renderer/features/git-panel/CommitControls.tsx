import { useTranslation } from 'react-i18next';
import { useKanbanStore } from '../../hooks/useKanbanStore';

interface CommitControlsProps {
  commitMessage: string;
  generatingMessage: boolean;
  commitLoading: boolean;
  commitError: string | null;
  stagedCount: number;
  totalCount: number;
  hasRunningDevJobs: boolean;
  onSetCommitMessage: (msg: string) => void;
  onRegenerate: () => void;
  onCommit: () => void;
  onClose: () => void;
}

export function CommitControls({
  commitMessage,
  generatingMessage,
  commitLoading,
  commitError,
  stagedCount,
  totalCount,
  hasRunningDevJobs,
  onSetCommitMessage,
  onRegenerate,
  onCommit,
  onClose,
}: CommitControlsProps) {
  const { t } = useTranslation();
  const settings = useKanbanStore((s) => s.settings);

  return (
    <div className="border-t border-chrome-subtle/50 px-3 py-2.5 bg-surface-tertiary/10">
      {hasRunningDevJobs && (
        <div className="mb-2 rounded-lg border border-semantic-warning/30 bg-semantic-warning/10 px-2 py-1.5 text-[10px] leading-relaxed text-semantic-warning">
          {t('gitPanel.jobRunningBlocked')}
        </div>
      )}

      {settings.completedJobAction === 'delete' && !hasRunningDevJobs && (
        <div className="mb-2 rounded-lg border border-chrome-subtle/70 bg-surface-tertiary/25 px-2 py-1.5 text-[10px] leading-relaxed text-content-secondary">
          {t('gitPanel.jobsRemovedOnCommit')}
        </div>
      )}

      {settings.completedJobAction === 'archive' && !hasRunningDevJobs && (
        <div className="mb-2 rounded-lg border border-chrome-subtle/70 bg-surface-tertiary/25 px-2 py-1.5 text-[10px] leading-relaxed text-content-secondary">
          {t('gitPanel.jobsArchivedOnCommit')}
        </div>
      )}

      {/* Commit message */}
      <div className="mb-2 h-[76px]">
        {generatingMessage ? (
          <div className="flex flex-col gap-2 h-full rounded-lg border border-chrome bg-surface-elevated px-3 py-2 overflow-hidden">
            <div className="flex items-center gap-2 text-xs text-content-tertiary">
              <svg
                className="animate-spin h-3 w-3 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
              >
                <circle cx="12" cy="12" r="10" strokeOpacity="0.25" />
                <path d="M12 2a10 10 0 019.5 7" strokeLinecap="round" />
              </svg>
              <span className="text-[11px]">{t('gitPanel.generatingMessage')}</span>
            </div>
            <div className="flex flex-col gap-1.5 mt-0.5">
              <div className="h-2 w-3/4 rounded bg-surface-tertiary/80 animate-pulse" />
              <div
                className="h-2 w-1/2 rounded bg-surface-tertiary/60 animate-pulse"
                style={{ animationDelay: '150ms' }}
              />
            </div>
          </div>
        ) : (
          <div className="relative h-full">
            <textarea
              value={commitMessage}
              onChange={(e) => onSetCommitMessage(e.target.value)}
              placeholder={t('gitPanel.commitPlaceholder')}
              className="w-full h-full text-xs rounded-lg border border-chrome bg-surface-elevated px-3 py-2 pr-8 text-content-primary placeholder:text-content-tertiary focus:outline-none focus:ring-2 focus:ring-focus-ring/40 resize-none font-mono leading-relaxed"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !hasRunningDevJobs) {
                  e.preventDefault();
                  onCommit();
                }
              }}
            />
            {/* AI generate button */}
            <button
              onClick={onRegenerate}
              disabled={commitLoading}
              className="absolute top-2 right-2 p-1 rounded hover:bg-surface-tertiary/70 text-content-tertiary hover:text-content-secondary transition-colors disabled:opacity-50"
              title={t('gitPanel.generateCommit')}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
                <path d="M7.657 6.247c.11-.33.576-.33.686 0l.645 1.937a2.89 2.89 0 001.828 1.828l1.937.645c.33.11.33.576 0 .686l-1.937.645a2.89 2.89 0 00-1.828 1.828l-.645 1.937a.361.361 0 01-.686 0l-.645-1.937a2.89 2.89 0 00-1.828-1.828l-1.937-.645a.361.361 0 010-.686l1.937-.645a2.89 2.89 0 001.828-1.828l.645-1.937zM13.229 1.2c.055-.165.288-.165.343 0l.322.968a1.45 1.45 0 00.914.914l.969.323c.164.054.164.288 0 .343l-.97.322a1.45 1.45 0 00-.913.914l-.322.969a.182.182 0 01-.344 0l-.322-.97a1.45 1.45 0 00-.914-.913l-.968-.322a.182.182 0 010-.344l.968-.322a1.45 1.45 0 00.914-.914l.322-.968zM3.514.705c.073-.22.384-.22.457 0l.43 1.29a1.93 1.93 0 001.219 1.219l1.29.43c.22.073.22.384 0 .457l-1.29.43a1.93 1.93 0 00-1.22 1.218l-.429 1.29a.241.241 0 01-.457 0l-.43-1.29a1.93 1.93 0 00-1.219-1.218l-1.29-.43a.241.241 0 010-.457l1.29-.43a1.93 1.93 0 001.219-1.218l.43-1.29z" />
              </svg>
            </button>
          </div>
        )}
      </div>

      {/* Actions row */}
      <div className="flex items-center justify-between">
        <span className="text-[10px] text-content-tertiary whitespace-nowrap tabular-nums">
          {t('gitPanel.stagedCount', { staged: stagedCount, total: totalCount })}
        </span>

        <div className="flex items-center gap-1.5">
          <button
            onClick={onClose}
            disabled={commitLoading}
            className="px-3 py-1.5 text-xs rounded border border-chrome text-content-tertiary hover:bg-surface-tertiary/70 transition-colors disabled:opacity-50"
          >
            {t('common.cancel')}
          </button>
          <button
            onClick={onCommit}
            disabled={commitLoading || generatingMessage || !commitMessage.trim() || stagedCount === 0 || hasRunningDevJobs}
            className="px-3 py-1.5 text-xs font-medium rounded bg-btn-primary text-content-inverted hover:bg-btn-primary-hover transition-colors disabled:opacity-50"
          >
            {commitLoading ? t('gitPanel.committing') : t('gitPanel.commit')}
          </button>
        </div>
      </div>

      {commitError && (
        <p className="text-[10px] text-status-error mt-2 bg-status-error/10 rounded px-2 py-1.5 break-words">
          {commitError}
        </p>
      )}
    </div>
  );
}
