import { useEffect, useRef, useState, useMemo, useCallback, memo } from 'react';
import { useTranslation } from 'react-i18next';
import { useKanbanStore } from '../hooks/useKanbanStore';
import { useJobOutput, useJobOutputAnalysis, useIterationOutputs } from '../hooks/useJobOutput';
import type { OutputSection } from '../hooks/useJobOutput';
import { useElectronAPI } from '../hooks/useElectronAPI';
import { SectionList } from './StreamingLog';
import { PlanMarkdown } from './PlanMarkdown';
import { CopyButton } from './CopyButton';
import { XIcon, BotIcon } from './Icons';
import type { FollowUp, JobStepSnapshot } from '../types/index';

/* ─── Timestamp formatting ─── */

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const isYesterday = d.toDateString() === yesterday.toDateString();

  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (isToday) return `Today at ${time}`;
  if (isYesterday) return `Yesterday at ${time}`;
  return `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} at ${time}`;
}

/* ─── Icons ─── */

function RevertIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <path d="M2 6h5M4.5 3.5L2 6l2.5 2.5M10 3v6" />
    </svg>
  );
}

function RedoIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <path d="M10 6H5M7.5 3.5L10 6l-2.5 2.5M2 3v6" />
    </svg>
  );
}

function EditIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8.5 1.5l2 2L4 10H2v-2l6.5-6.5z" />
    </svg>
  );
}

function SpinnerIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className="shrink-0 animate-spin text-content-tertiary">
      <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="28 10" strokeLinecap="round" />
    </svg>
  );
}

/* ─── Prompt Bubble with action buttons ─── */

function PromptBubble({
  label,
  timestamp,
  text,
  canRevert,
  canRedo,
  canEdit,
  isPending,
  onRevert,
  onRedo,
  onEdit,
}: {
  label: string;
  timestamp: string;
  text: string;
  canRevert?: boolean;
  canRedo?: boolean;
  canEdit?: boolean;
  isPending?: boolean;
  onRevert?: () => void;
  onRedo?: () => void;
  onEdit?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="group/prompt flex gap-2.5 justify-end">
      <div className="flex-1 min-w-0 flex flex-col items-end">
        <div className="flex items-center gap-1 mb-1">
          {/* Action buttons — visible on hover */}
          {isPending && <SpinnerIcon size={12} />}

          {!isPending && canEdit && onEdit && (
            <button
              onClick={onEdit}
              className="p-1 rounded text-content-tertiary/40 hover:text-btn-primary hover:bg-btn-primary/10 opacity-0 group-hover/prompt:opacity-100 transition-all"
              title={t('conversation.editAndResend')}
            >
              <EditIcon />
            </button>
          )}

          {!isPending && canRevert && onRevert && (
            <button
              onClick={onRevert}
              className="p-1 rounded text-content-tertiary/40 hover:text-semantic-error hover:bg-semantic-error-bg/10 opacity-0 group-hover/prompt:opacity-100 transition-all"
              title={t('conversation.revertChanges')}
            >
              <RevertIcon />
            </button>
          )}

          {!isPending && canRedo && onRedo && (
            <button
              onClick={onRedo}
              className="p-1 rounded text-content-tertiary/40 hover:text-semantic-success hover:bg-semantic-success-bg/10 opacity-0 group-hover/prompt:opacity-100 transition-all"
              title={t('conversation.redoStep')}
            >
              <RedoIcon />
            </button>
          )}

          <CopyButton text={text} className="opacity-0 group-hover/prompt:opacity-100 transition-opacity" />
          <span className="text-[10px] font-semibold text-content-tertiary">{label}</span>
          <span className="text-[10px] text-content-tertiary/50">{timestamp}</span>
        </div>
        <div className="max-w-[85%] rounded-xl rounded-tr-sm bg-btn-primary/10 border border-btn-primary/15 px-3.5 py-2.5">
          <p className="text-[12.5px] leading-relaxed text-content-primary whitespace-pre-wrap break-words">
            {text}
          </p>
        </div>
      </div>

      {/* Avatar */}
      <div className="w-6 h-6 rounded-full bg-btn-primary flex items-center justify-center shrink-0 mt-0.5">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" className="text-content-inverted">
          <path d="M12 12c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zm0 2c-3.33 0-10 1.67-10 5v2h20v-2c0-3.33-6.67-5-10-5z" />
        </svg>
      </div>
    </div>
  );
}

/* ─── Edit Prompt Bubble ─── */

function EditPromptBubble({
  originalText,
  onSubmit,
  onCancel,
}: {
  originalText: string;
  onSubmit: (text: string) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [editText, setEditText] = useState(originalText);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const ta = textareaRef.current;
    if (ta) {
      ta.focus();
      ta.setSelectionRange(ta.value.length, ta.value.length);
      ta.style.height = 'auto';
      ta.style.height = `${ta.scrollHeight}px`;
    }
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      if (editText.trim()) onSubmit(editText.trim());
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
    }
  };

  return (
    <div className="flex gap-2.5 justify-end">
      <div className="flex-1 min-w-0 flex flex-col items-end">
        <div className="max-w-[85%] w-full rounded-xl rounded-tr-sm bg-btn-primary/10 border border-btn-primary/30 px-3.5 py-2.5">
          <textarea
            ref={textareaRef}
            value={editText}
            onChange={(e) => {
              setEditText(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${e.target.scrollHeight}px`;
            }}
            onKeyDown={handleKeyDown}
            className="w-full text-[12.5px] leading-relaxed text-content-primary bg-transparent resize-none outline-none"
            rows={1}
          />
          <div className="flex items-center justify-end gap-2 mt-2 pt-2 border-t border-btn-primary/15">
            <button
              onClick={onCancel}
              className="px-2.5 py-1 text-[10px] font-medium text-content-tertiary hover:text-content-secondary rounded transition-colors"
            >
              {t('common.cancel')}
            </button>
            <button
              onClick={() => { if (editText.trim()) onSubmit(editText.trim()); }}
              disabled={!editText.trim()}
              className="px-2.5 py-1 text-[10px] font-medium text-content-inverted bg-btn-primary hover:bg-btn-primary-hover rounded disabled:opacity-40 transition-colors"
            >
              {t('conversation.sendAndRerun')}
            </button>
            <span className="text-[9px] text-content-tertiary/50">⌘↵</span>
          </div>
        </div>
      </div>

      {/* Avatar */}
      <div className="w-6 h-6 rounded-full bg-btn-primary flex items-center justify-center shrink-0 mt-0.5">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" className="text-content-inverted">
          <path d="M12 12c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zm0 2c-3.33 0-10 1.67-10 5v2h20v-2c0-3.33-6.67-5-10-5z" />
        </svg>
      </div>
    </div>
  );
}

/* ─── Response Bubble ─── */

function ResponseBubble({ text }: { text: string }) {
  const { t } = useTranslation();
  if (!text) return null;
  return (
    <div className="group/resp flex gap-2.5">
      <div className="w-6 h-6 rounded-full bg-surface-tertiary flex items-center justify-center shrink-0 mt-0.5">
        <BotIcon size={13} className="text-content-tertiary" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 mb-1">
          <span className="text-[10px] font-semibold text-content-tertiary">{t('common.agent')}</span>
          <CopyButton text={text} className="opacity-0 group-hover/resp:opacity-100 transition-opacity" />
        </div>
        <div className="rounded-xl rounded-tl-sm bg-surface-tertiary/30 border border-chrome-subtle/25 px-3.5 py-2.5">
          <div className="text-[12px] leading-[1.7] text-content-secondary">
            <PlanMarkdown content={text} />
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── Iteration Streaming Log ─── */

const VISIBLE_SECTIONS = 100;

const IterationStreamingLog = memo(function IterationStreamingLog({
  jobId,
  iterationIndex,
  entries,
}: {
  jobId: string;
  iterationIndex: number;
  entries: import('../types/index').OutputEntry[];
}) {
  const { t } = useTranslation();
  const [showAll, setShowAll] = useState(false);
  const syntheticKey = `${jobId}-iter-${iterationIndex}`;
  const { sections } = useJobOutputAnalysis(syntheticKey, entries);

  const hiddenCount = showAll ? 0 : Math.max(0, sections.length - VISIBLE_SECTIONS);
  const visibleSections = showAll ? sections : sections.slice(hiddenCount);

  if (sections.length === 0) return null;

  return (
    <div className="bg-surface-terminal rounded-lg p-3 font-mono text-xs leading-relaxed max-h-[60vh] overflow-y-auto">
      {hiddenCount > 0 && (
        <button
          onClick={() => setShowAll(true)}
          className="w-full text-center text-[10px] text-content-tertiary hover:text-content-secondary py-1 mb-2 transition-colors"
        >
          {t('conversation.showEarlierSections', { count: hiddenCount })}
        </button>
      )}
      <SectionList sections={visibleSections} />
    </div>
  );
});

/* ─── Checkpoint Info (files changed, no action buttons) ─── */

function CheckpointInfo({ stepSnapshot }: { stepSnapshot?: JobStepSnapshot }) {
  const { t } = useTranslation();
  if (!stepSnapshot || stepSnapshot.files.length === 0) return null;
  const filesCount = stepSnapshot.files.length;
  const isReverted = !!stepSnapshot.rejectedAt;

  return (
    <div className={`flex items-center gap-2 px-3 py-1.5 rounded border text-[10px] ${
      isReverted
        ? 'border-semantic-error/15 bg-semantic-error-bg/5 text-content-tertiary'
        : 'border-chrome-subtle/20 bg-surface-tertiary/10 text-content-tertiary'
    }`}>
      <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round">
        <path d="M6 1v10M1 6h10" />
      </svg>
      <span>{t('common.filesChanged', { count: filesCount })}</span>
    </div>
  );
}

/* ─── Iteration Section ─── */

function IterationSection({
  jobId,
  iterationIndex,
  prompt,
  title,
  timestamp,
  summaryText,
  entries,
  stepSnapshot,
  isReverted,
  canRevert,
  canRedo,
  canEdit,
  isPending,
  isEditing,
  onRevert,
  onRedo,
  onEdit,
  onEditSubmit,
  onEditCancel,
}: {
  jobId: string;
  iterationIndex: number;
  prompt: string;
  title?: string;
  timestamp: string;
  summaryText?: string;
  entries: import('../types/index').OutputEntry[];
  stepSnapshot?: JobStepSnapshot;
  isReverted: boolean;
  canRevert: boolean;
  canRedo: boolean;
  canEdit: boolean;
  isPending: boolean;
  isEditing: boolean;
  onRevert: () => void;
  onRedo: () => void;
  onEdit: () => void;
  onEditSubmit: (text: string) => void;
  onEditCancel: () => void;
}) {
  const { t } = useTranslation();
  const [logExpanded, setLogExpanded] = useState(false);
  const toolCount = useMemo(
    () => entries.filter(e => e.type === 'tool-use' && e.toolName && e.content === '').length,
    [entries],
  );

  return (
    <div className={`space-y-4 ${isReverted ? 'opacity-50' : ''}`}>
      {/* User prompt — with action buttons or edit mode */}
      {isEditing ? (
        <EditPromptBubble
          originalText={prompt}
          onSubmit={onEditSubmit}
          onCancel={onEditCancel}
        />
      ) : (
        <PromptBubble
          label={iterationIndex === 0 ? t('common.you') : (title || t('conversation.followUpNumber', { index: iterationIndex }))}
          timestamp={formatTimestamp(timestamp)}
          text={prompt}
          canRevert={canRevert}
          canRedo={canRedo}
          canEdit={canEdit}
          isPending={isPending}
          onRevert={onRevert}
          onRedo={onRedo}
          onEdit={onEdit}
        />
      )}

      {/* Collapsible streaming log */}
      {entries.length > 0 && !isEditing && (
        <div>
          <button
            onClick={() => setLogExpanded(!logExpanded)}
            className="flex items-center gap-2 text-[10px] text-content-tertiary hover:text-content-secondary transition-colors px-1 py-0.5"
          >
            <span className="text-[9px]">{logExpanded ? '\u25BC' : '\u25B6'}</span>
            <span>
              {toolCount > 0 ? t('conversation.toolCalls', { count: toolCount }) : t('conversation.activityLog')}
              {' \u00B7 '}{entries.length} entries
            </span>
          </button>
          {logExpanded && (
            <div className="mt-2">
              <IterationStreamingLog jobId={jobId} iterationIndex={iterationIndex} entries={entries} />
            </div>
          )}
        </div>
      )}

      {/* Agent response */}
      {summaryText && !isEditing && <ResponseBubble text={summaryText} />}

      {/* Files changed info */}
      {!isEditing && <CheckpointInfo stepSnapshot={stepSnapshot} />}
    </div>
  );
}

/* ─── Main Component ─── */

export function JobConversationView() {
  const { t } = useTranslation();
  const promptHistoryJobId = useKanbanStore((s) => s.promptHistoryJobId);
  const setPromptHistoryJobId = useKanbanStore((s) => s.setPromptHistoryJobId);
  const jobs = useKanbanStore((s) => s.jobs);
  const dialogRef = useRef<HTMLDivElement>(null);
  const api = useElectronAPI();
  const [pendingAction, setPendingAction] = useState<{ stepOrder: number; type: 'revert' | 'redo' } | null>(null);
  const [editingStep, setEditingStep] = useState<number | null>(null);

  const job = jobs.find((j) => j.id === promptHistoryJobId);
  const outputLog = useJobOutput(promptHistoryJobId || '');
  const iterationOutputs = useIterationOutputs(outputLog);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingStep !== null) {
          setEditingStep(null);
        } else {
          setPromptHistoryJobId(null);
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [setPromptHistoryJobId, editingStep]);

  const handleRevert = useCallback(async (stepOrder: number) => {
    if (!promptHistoryJobId) return;
    const label = stepOrder === 0 ? t('conversation.originalState') : t('conversation.beforeFollowUp', { index: stepOrder });
    const confirmed = window.confirm(
      t('conversation.revertConfirm', { label }),
    );
    if (!confirmed) return;
    setPendingAction({ stepOrder, type: 'revert' });
    try {
      const result = await api.jobsRestoreCheckpoint(promptHistoryJobId, stepOrder);
      if (!result.success) {
        window.alert(result.error || t('conversation.failedRestore'));
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t('conversation.failedRestore');
      window.alert(message);
    } finally {
      setPendingAction(null);
    }
  }, [api, promptHistoryJobId, t]);

  const handleRedo = useCallback(async (stepOrder: number) => {
    if (!promptHistoryJobId) return;
    setPendingAction({ stepOrder, type: 'redo' });
    try {
      const result = await api.jobsRedoCheckpoint(promptHistoryJobId, stepOrder);
      if (!result.success) {
        window.alert(result.error || t('conversation.failedRedo'));
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t('conversation.failedRedo');
      window.alert(message);
    } finally {
      setPendingAction(null);
    }
  }, [api, promptHistoryJobId, t]);

  const handleEditSubmit = useCallback(async (stepOrder: number, newText: string) => {
    if (!promptHistoryJobId) return;
    setEditingStep(null);

    // First revert to before this step
    setPendingAction({ stepOrder, type: 'revert' });
    try {
      const revertResult = await api.jobsRestoreCheckpoint(promptHistoryJobId, stepOrder);
      if (!revertResult.success) {
        window.alert(revertResult.error || t('conversation.failedRevert'));
        setPendingAction(null);
        return;
      }

      // Then send as a new follow-up with the modified text
      await api.jobsFollowUp(promptHistoryJobId, newText);

      // Close the dialog since the job is now running again
      setPromptHistoryJobId(null);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t('conversation.failedEditResend');
      window.alert(message);
    } finally {
      setPendingAction(null);
    }
  }, [api, promptHistoryJobId, setPromptHistoryJobId, t]);

  if (!job) return null;

  const followUps = job.followUps || [];
  const stepSnapshots = job.stepSnapshots || [];
  const isCompleted = job.status === 'completed';

  // Map step snapshots by order for quick lookup
  const stepByOrder = new Map(stepSnapshots.map(s => [s.order, s]));

  // Find first reverted step for sequential redo constraint
  const firstRevertedOrder = stepSnapshots
    .filter(s => s.rejectedAt)
    .sort((a, b) => a.order - b.order)[0]?.order;

  // Build the original response text
  const originalResponse = followUps.length > 0 ? job.originalSummaryText : job.summaryText;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div
        className="absolute inset-0 bg-surface-overlay/60 backdrop-blur-[3px]"
        onClick={() => { if (editingStep === null) setPromptHistoryJobId(null); }}
      />

      <div
        ref={dialogRef}
        className="relative bg-surface-elevated rounded-2xl shadow-2xl border border-chrome/40 w-full max-w-3xl mx-4 max-h-[90vh] flex flex-col overflow-hidden"
        style={{ animation: 'dialogIn 0.2s ease-out' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-chrome-subtle/30">
          <div className="min-w-0 pr-6">
            <h2 className="text-[13px] font-semibold text-content-primary truncate">
              {job.title || t('conversation.title')}
            </h2>
            <p className="text-[10px] text-content-tertiary mt-0.5">
              {t('conversation.turns', { count: 1 + followUps.filter(f => !f.rolledBack).length })} &middot; {formatTimestamp(job.createdAt)}
            </p>
          </div>
          <button
            onClick={() => setPromptHistoryJobId(null)}
            className="absolute top-3 right-3.5 w-7 h-7 flex items-center justify-center rounded-lg text-content-tertiary hover:text-content-primary hover:bg-surface-tertiary/60 transition-colors"
          >
            <XIcon size={14} />
          </button>
        </div>

        {/* Conversation thread */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          {/* Original iteration */}
          <IterationSection
            jobId={job.id}
            iterationIndex={0}
            prompt={job.prompt}
            title={job.title}
            timestamp={job.createdAt}
            summaryText={originalResponse || ''}
            entries={iterationOutputs[0]?.entries || []}
            stepSnapshot={stepByOrder.get(0)}
            isReverted={!!stepByOrder.get(0)?.rejectedAt}
            canRevert={isCompleted && !!stepByOrder.get(0) && !stepByOrder.get(0)!.rejectedAt}
            canRedo={isCompleted && !!stepByOrder.get(0)?.rejectedAt && firstRevertedOrder === 0}
            canEdit={isCompleted && !!stepByOrder.get(0)}
            isPending={pendingAction?.stepOrder === 0}
            isEditing={editingStep === 0}
            onRevert={() => handleRevert(0)}
            onRedo={() => handleRedo(0)}
            onEdit={() => setEditingStep(0)}
            onEditSubmit={(text) => handleEditSubmit(0, text)}
            onEditCancel={() => setEditingStep(null)}
          />

          {/* Follow-up iterations */}
          {followUps.map((f, i) => {
            const stepOrder = i + 1;
            const step = stepByOrder.get(stepOrder);
            const isReverted = !!f.rolledBack;
            const iterOutput = iterationOutputs[stepOrder];

            // Get the summary for this follow-up
            let summaryText = f.summaryText || '';
            if (!summaryText && i === followUps.length - 1) {
              summaryText = job.summaryText || '';
            }

            return (
              <div key={i} className="pt-4 border-t border-chrome-subtle/15">
                <IterationSection
                  jobId={job.id}
                  iterationIndex={stepOrder}
                  prompt={f.prompt}
                  title={f.title}
                  timestamp={f.timestamp}
                  summaryText={summaryText}
                  entries={iterOutput?.entries || []}
                  stepSnapshot={step}
                  isReverted={isReverted}
                  canRevert={isCompleted && !!step && !step.rejectedAt}
                  canRedo={isCompleted && !!step?.rejectedAt && firstRevertedOrder === stepOrder}
                  canEdit={isCompleted && !!step}
                  isPending={pendingAction?.stepOrder === stepOrder}
                  isEditing={editingStep === stepOrder}
                  onRevert={() => handleRevert(stepOrder)}
                  onRedo={() => handleRedo(stepOrder)}
                  onEdit={() => setEditingStep(stepOrder)}
                  onEditSubmit={(text) => handleEditSubmit(stepOrder, text)}
                  onEditCancel={() => setEditingStep(null)}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
