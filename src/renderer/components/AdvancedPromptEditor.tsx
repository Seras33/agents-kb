import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { XIcon } from './Icons';
import { useElectronAPI } from '../hooks/useElectronAPI';

interface AdvancedPromptEditorProps {
  value: string;
  onSave: (newValue: string) => void;
  onClose: () => void;
  title?: string;
  description?: string;
  defaultValue?: string;
}

export function AdvancedPromptEditor({
  value,
  onSave,
  onClose,
  title,
  description,
  defaultValue,
}: AdvancedPromptEditorProps) {
  const { t } = useTranslation();
  const api = useElectronAPI();
  const [content, setContent] = useState(value);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const isDirty = content !== value;

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isDirty) {
          if (window.confirm(t('settings.git.unsavedChangesConfirm'))) onClose();
        } else {
          onClose();
        }
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [onClose, isDirty, t]);

  const handleSave = () => {
    onSave(content);
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 's') {
      e.preventDefault();
      if (isDirty) handleSave();
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const ta = textareaRef.current;
      if (!ta) return;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const val = ta.value;
      setContent(val.substring(0, start) + '  ' + val.substring(end));
      requestAnimationFrame(() => {
        ta.selectionStart = ta.selectionEnd = start + 2;
      });
    }
  };

  const handleImportFile = async () => {
    const imported = await api.promptImportFile();
    if (imported) setContent(imported);
  };

  const handleBackdropClick = () => {
    if (isDirty) {
      if (window.confirm(t('settings.git.unsavedChangesConfirm'))) onClose();
    } else {
      onClose();
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center"
      onClick={handleBackdropClick}
    >
      <div className="absolute inset-0 bg-surface-overlay/40 backdrop-blur-[2px]" />

      <div
        className="relative w-[620px] h-[520px] rounded-xl border border-chrome/50 bg-surface-elevated shadow-2xl shadow-surface-overlay/20 overflow-hidden animate-[dialogIn_150ms_ease-out] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3 shrink-0">
          <div>
            <h3 className="text-sm font-semibold text-content-primary">
              {title || t('settings.git.commitPrompt')}
            </h3>
            {description && (
              <p className="text-[11px] text-content-tertiary mt-0.5">{description}</p>
            )}
          </div>
          <button
            onClick={handleBackdropClick}
            className="p-1 rounded text-content-tertiary hover:text-content-primary hover:bg-surface-tertiary/70 transition-colors"
            aria-label="Close"
          >
            <XIcon size={12} />
          </button>
        </div>

        {/* Toolbar */}
        <div className="flex items-center gap-2 px-5 pb-3 shrink-0">
          <button
            onClick={handleImportFile}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md border border-chrome/60 bg-surface-tertiary/40 text-content-secondary hover:bg-surface-tertiary/80 hover:border-chrome-focus/60 transition-colors"
          >
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 10v3a1 1 0 01-1 1H3a1 1 0 01-1-1v-3" />
              <polyline points="8 2 8 10" />
              <polyline points="4 6 8 2 12 6" />
            </svg>
            {t('settings.git.importFile')}
          </button>
          {defaultValue && content !== defaultValue && (
            <button
              onClick={() => setContent(defaultValue)}
              className="px-2.5 py-1 text-[11px] font-medium rounded-md text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/60 transition-colors"
            >
              {t('settings.git.resetToDefault')}
            </button>
          )}
        </div>

        {/* Textarea */}
        <div className="flex-1 min-h-0 px-5">
          <textarea
            ref={textareaRef}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            className="w-full h-full resize-none rounded-lg border border-chrome bg-surface-elevated text-content-primary text-[13px] leading-relaxed font-mono p-4 outline-none focus:ring-2 focus:ring-focus-ring/40 placeholder:text-content-tertiary/50"
            placeholder={t('settings.git.commitPromptDescription')}
          />
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 shrink-0">
          <span className="text-[10px] text-content-tertiary">
            {content.length} {t('settings.git.characters')}
          </span>
          <div className="flex items-center gap-2">
            {isDirty && (
              <button
                onClick={() => setContent(value)}
                className="px-2.5 py-1 text-[11px] font-medium rounded text-content-tertiary hover:text-content-primary hover:bg-surface-tertiary/70 transition-colors"
              >
                {t('claudeMd.discard')}
              </button>
            )}
            <button
              onClick={handleSave}
              disabled={!isDirty}
              className="px-3 py-1 text-[11px] font-medium rounded-md bg-btn-primary text-content-inverted hover:bg-btn-primary-hover transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {t('common.save')}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
