import { useTranslation } from 'react-i18next';
import { createPortal } from 'react-dom';
import { XIcon } from './Icons';

interface WhatsNewToastProps {
  version: string;
  onView: () => void;
  onDismiss: () => void;
}

export function WhatsNewToast({ version, onView, onDismiss }: WhatsNewToastProps) {
  const { t } = useTranslation();

  return createPortal(
    <div className="fixed bottom-4 right-4 z-[90] animate-[toastSlideIn_300ms_ease-out]">
      <div className="w-[300px] rounded-lg border border-chrome/50 bg-surface-elevated shadow-xl shadow-surface-overlay/15 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 pt-3 pb-1">
          <div className="flex items-center gap-2">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" className="text-content-tertiary shrink-0">
              <path d="M8 1l1.796 4.94L15 6.584l-3.75 3.324L12.292 15 8 12.4 3.708 15l1.042-5.092L1 6.584l5.204-.644L8 1z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
            </svg>
            <span className="text-xs font-semibold text-content-primary">
              {t('whatsNew.title', { version })}
            </span>
          </div>
          <button
            onClick={onDismiss}
            className="p-0.5 rounded text-content-tertiary hover:text-content-primary hover:bg-surface-tertiary/70 transition-colors"
            aria-label="Dismiss"
          >
            <XIcon size={10} />
          </button>
        </div>

        {/* Body */}
        <p className="px-3.5 pb-2.5 text-[11px] text-content-secondary leading-relaxed">
          {t('whatsNew.toastBody')}
        </p>

        {/* Action */}
        <div className="border-t border-chrome-subtle/70 px-3.5 py-2 flex justify-end">
          <button
            onClick={onView}
            className="text-[11px] px-3 py-1 rounded-md bg-btn-primary text-content-inverted font-medium hover:bg-btn-primary-hover transition-colors"
          >
            {t('whatsNew.viewNotes')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
