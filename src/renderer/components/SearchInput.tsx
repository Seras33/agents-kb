import { useRef, useState, useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useKanbanStore } from '../hooks/useKanbanStore';
import { useShortcut } from '../hooks/useShortcut';
import { SearchIcon, XIcon } from './Icons';

export function SearchInput() {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const setSearchQuery = useKanbanStore((s) => s.setSearchQuery);
  const activeTab = useKanbanStore((s) => s.activeTab);

  // Local state for instant input feedback; debounce store updates
  const [localQuery, setLocalQuery] = useState('');
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    timerRef.current = setTimeout(() => setSearchQuery(localQuery), 150);
    return () => clearTimeout(timerRef.current);
  }, [localQuery, setSearchQuery]);

  const focusSearch = useCallback(() => {
    requestAnimationFrame(() => inputRef.current?.focus());
  }, []);

  const close = useCallback(() => {
    setLocalQuery('');
    setSearchQuery('');
    clearTimeout(timerRef.current);
    inputRef.current?.blur();
  }, [setSearchQuery]);

  useShortcut('searchJobs', focusSearch);

  return (
    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface-tertiary/40 border border-chrome/30 focus-within:border-interactive-focus focus-within:bg-surface-tertiary/60 transition-colors w-56">
      <SearchIcon size={12} className="text-content-tertiary shrink-0" />
      <input
        ref={inputRef}
        type="text"
        value={localQuery}
        onChange={(e) => setLocalQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') close();
        }}
        placeholder={activeTab === 'issues' ? t('kanban.searchIssues') : t('kanban.searchJobs')}
        className="bg-transparent text-xs text-content-primary placeholder:text-content-tertiary outline-none flex-1 min-w-0"
      />
      {localQuery && (
        <button
          onClick={close}
          className="w-4 h-4 flex items-center justify-center rounded text-content-tertiary hover:text-content-primary transition-colors"
        >
          <XIcon size={10} />
        </button>
      )}
    </div>
  );
}
