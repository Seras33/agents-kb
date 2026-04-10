import { useRef, useCallback, useState } from 'react';
import { useKanbanStore } from '../hooks/useKanbanStore';
import { useShortcut } from '../hooks/useShortcut';
import { SearchIcon, XIcon } from './Icons';

export function SearchInput() {
  const inputRef = useRef<HTMLInputElement>(null);
  const searchQuery = useKanbanStore((s) => s.searchQuery);
  const setSearchQuery = useKanbanStore((s) => s.setSearchQuery);
  const [expanded, setExpanded] = useState(false);

  const isOpen = expanded || searchQuery.length > 0;

  const focusSearch = useCallback(() => {
    setExpanded(true);
    // Wait for render then focus
    requestAnimationFrame(() => inputRef.current?.focus());
  }, []);

  const close = useCallback(() => {
    setSearchQuery('');
    setExpanded(false);
    inputRef.current?.blur();
  }, [setSearchQuery]);

  useShortcut('searchJobs', focusSearch);

  if (!isOpen) {
    return (
      <button
        onClick={focusSearch}
        className="w-7 h-7 flex items-center justify-center rounded-md text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/50 transition-colors"
        title="Search jobs (⌘F)"
      >
        <SearchIcon size={14} />
      </button>
    );
  }

  return (
    <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-surface-tertiary/60 border border-chrome/40 focus-within:border-interactive-focus transition-colors">
      <SearchIcon size={12} className="text-content-tertiary shrink-0" />
      <input
        ref={inputRef}
        type="text"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') close();
        }}
        onBlur={() => {
          if (!searchQuery) setExpanded(false);
        }}
        placeholder="Search jobs..."
        autoFocus
        className="bg-transparent text-xs text-content-primary placeholder:text-content-tertiary outline-none w-36"
      />
      {searchQuery && (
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
