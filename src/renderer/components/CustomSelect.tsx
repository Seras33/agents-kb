import { useState, useRef, useCallback, useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useDropdownPosition, Z_DROPDOWN_MENU } from '../hooks/useDropdownPosition';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  disabled?: boolean;
  icon?: ReactNode;
  isAction?: boolean;
}

export interface SelectOptGroup<T extends string = string> {
  label: string;
  options: SelectOption<T>[];
}

export type SelectItem<T extends string = string> = SelectOption<T> | SelectOptGroup<T>;

export interface CustomSelectProps<T extends string = string> {
  items: SelectItem<T>[];
  value: T;
  onChange: (value: T) => void;
  placeholder?: string;
  disabled?: boolean;
  size?: 'md' | 'sm' | 'xs';
  triggerIcon?: ReactNode;
  className?: string;
  fullWidth?: boolean;
  /** Minimum width for the dropdown menu (default: 130) */
  dropdownMinWidth?: number;
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function isOptGroup<T extends string>(item: SelectItem<T>): item is SelectOptGroup<T> {
  return 'options' in item && Array.isArray((item as SelectOptGroup<T>).options);
}

function flatOptions<T extends string>(items: SelectItem<T>[]): SelectOption<T>[] {
  const out: SelectOption<T>[] = [];
  for (const item of items) {
    if (isOptGroup(item)) out.push(...item.options);
    else out.push(item);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/*  Size config                                                        */
/* ------------------------------------------------------------------ */

const sizeConfig = {
  md: {
    trigger: 'text-sm py-2 px-3 pr-10',
    item: 'text-sm py-1.5 px-3',
    chevronSize: 14,
    chevronRight: 'right-3',
  },
  sm: {
    trigger: 'text-xs py-1.5 px-3 pr-10',
    item: 'text-xs py-1.5 px-3',
    chevronSize: 12,
    chevronRight: 'right-3',
  },
  xs: {
    trigger: 'text-[11px] py-0.5 pl-3 pr-6',
    item: 'text-[11px] py-1 px-3',
    chevronSize: 8,
    chevronRight: 'right-1.5',
  },
} as const;

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export function CustomSelect<T extends string = string>({
  items,
  value,
  onChange,
  placeholder,
  disabled = false,
  size = 'md',
  triggerIcon,
  className,
  fullWidth = true,
  dropdownMinWidth,
}: CustomSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const cfg = sizeConfig[size];
  const all = flatOptions(items);
  const selected = all.find((o) => o.value === value);

  const { menuStyle } = useDropdownPosition({
    open,
    triggerRef,
    menuRef,
    containerRef,
    ...(dropdownMinWidth !== undefined ? { minWidth: dropdownMinWidth } : {}),
    onClose: () => setOpen(false),
  });

  // Reset highlight when opening
  useEffect(() => {
    if (open) {
      const idx = all.findIndex((o) => o.value === value && !o.disabled);
      setHighlightIdx(idx >= 0 ? idx : 0);
    }
  }, [open]);

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (disabled) return;

      if (!open) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setOpen(true);
          return;
        }
        return;
      }

      switch (e.key) {
        case 'ArrowDown': {
          e.preventDefault();
          let next = highlightIdx;
          do { next = (next + 1) % all.length; } while (all[next].disabled && next !== highlightIdx);
          setHighlightIdx(next);
          break;
        }
        case 'ArrowUp': {
          e.preventDefault();
          let prev = highlightIdx;
          do { prev = (prev - 1 + all.length) % all.length; } while (all[prev].disabled && prev !== highlightIdx);
          setHighlightIdx(prev);
          break;
        }
        case 'Home': {
          e.preventDefault();
          const first = all.findIndex((o) => !o.disabled);
          if (first >= 0) setHighlightIdx(first);
          break;
        }
        case 'End': {
          e.preventDefault();
          for (let i = all.length - 1; i >= 0; i--) {
            if (!all[i].disabled) { setHighlightIdx(i); break; }
          }
          break;
        }
        case 'Enter':
        case ' ': {
          e.preventDefault();
          const opt = all[highlightIdx];
          if (opt && !opt.disabled) {
            onChange(opt.value);
            setOpen(false);
            triggerRef.current?.focus();
          }
          break;
        }
        case 'Tab': {
          setOpen(false);
          break;
        }
      }
    },
    [open, disabled, highlightIdx, all, onChange],
  );

  // Scroll highlighted item into view
  useEffect(() => {
    if (!open || highlightIdx < 0) return;
    const menu = menuRef.current;
    if (!menu) return;
    const items = menu.querySelectorAll('[data-option-idx]');
    const el = items[highlightIdx] as HTMLElement | undefined;
    el?.scrollIntoView({ block: 'nearest' });
  }, [open, highlightIdx]);

  /* ---------------------------------------------------------------- */
  /*  Render menu items                                                */
  /* ---------------------------------------------------------------- */

  let optionIdx = 0;
  let seenAction = false;

  function renderOption(opt: SelectOption<T>) {
    const idx = optionIdx++;
    const isActive = opt.value === value;
    const isHighlighted = idx === highlightIdx;
    const showActionSep = opt.isAction && !seenAction;
    if (opt.isAction) seenAction = true;

    return (
      <div key={`${opt.value}-${idx}`}>
        {showActionSep && (
          <div className="border-t border-chrome/30 my-0.5" />
        )}
        <button
          type="button"
          data-option-idx={idx}
          disabled={opt.disabled}
          onClick={() => {
            if (opt.disabled) return;
            onChange(opt.value);
            setOpen(false);
            triggerRef.current?.focus();
          }}
          onMouseEnter={() => setHighlightIdx(idx)}
          role="option"
          aria-selected={isActive}
          aria-disabled={opt.disabled}
          className={`
            w-full flex items-center gap-2 ${cfg.item} text-left
            transition-colors duration-75
            ${opt.disabled
              ? 'text-content-tertiary cursor-default'
              : opt.isAction
                ? isHighlighted
                  ? 'text-content-secondary bg-surface-tertiary/50'
                  : 'text-content-tertiary'
                : isHighlighted
                  ? 'text-content-primary bg-surface-tertiary/50'
                  : isActive
                    ? 'text-content-primary bg-selected-bg/60'
                    : 'text-content-secondary hover:text-content-primary'
            }
          `}
        >
          {opt.icon && <span className="shrink-0">{opt.icon}</span>}
          <span className="truncate flex-1">{opt.label}</span>
          {isActive && !opt.isAction && (
            <svg
              className="w-[10px] h-[10px] shrink-0 ml-1"
              viewBox="0 0 10 10"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M2 5.5L4 7.5L8 3" />
            </svg>
          )}
        </button>
      </div>
    );
  }

  function renderItems() {
    optionIdx = 0;
    seenAction = false;
    return items.map((item, i) => {
      if (isOptGroup(item)) {
        return (
          <div key={`group-${i}`} role="group" aria-label={item.label}>
            <div className="text-[10px] uppercase tracking-wider text-content-tertiary font-medium px-3 pt-2 pb-1">
              {item.label}
            </div>
            {item.options.map((opt) => renderOption(opt))}
          </div>
        );
      }
      return renderOption(item);
    });
  }

  /* ---------------------------------------------------------------- */
  /*  Portal menu                                                      */
  /* ---------------------------------------------------------------- */

  const menuNode =
    open &&
    menuStyle &&
    createPortal(
      <div
        ref={menuRef}
        role="listbox"
        style={{
          position: 'fixed',
          zIndex: Z_DROPDOWN_MENU,
          left: menuStyle.left,
          width: menuStyle.width,
          maxHeight: menuStyle.maxHeight,
          ...(menuStyle.top !== undefined ? { top: menuStyle.top } : {}),
          ...(menuStyle.bottom !== undefined ? { bottom: menuStyle.bottom } : {}),
        }}
        className={`
          py-1 rounded-lg border border-chrome/50
          bg-surface-elevated shadow-lg shadow-surface-overlay/12
          animate-[dialogIn_100ms_ease-out] overflow-y-auto overscroll-contain
        `}
      >
        {renderItems()}
      </div>,
      document.body,
    );

  /* ---------------------------------------------------------------- */
  /*  Trigger                                                          */
  /* ---------------------------------------------------------------- */

  const displayLabel = selected?.label ?? placeholder ?? '';

  return (
    <div ref={containerRef} className={`relative ${fullWidth ? 'w-full' : 'shrink-0'} ${className ?? ''}`}>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        disabled={disabled}
        onClick={() => { if (!disabled) setOpen((o) => !o); }}
        onKeyDown={handleKeyDown}
        className={`
          ${fullWidth ? 'w-full' : ''} ${cfg.trigger}
          rounded-lg border border-chrome bg-surface-elevated
          text-left transition-colors
          focus:outline-none focus:ring-2 focus:ring-focus-ring/40
          disabled:opacity-50 disabled:cursor-not-allowed
          ${!selected && placeholder ? 'text-content-tertiary' : 'text-content-primary'}
        `}
      >
        <span className="flex items-center gap-2 truncate">
          {triggerIcon && <span className="shrink-0">{triggerIcon}</span>}
          <span className="truncate">{displayLabel}</span>
        </span>
      </button>
      {/* Chevron */}
      <svg
        className={`pointer-events-none absolute ${cfg.chevronRight} top-1/2 -translate-y-1/2 text-content-secondary transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        width={cfg.chevronSize}
        height={cfg.chevronSize}
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 6l4 4 4-4" />
      </svg>
      {menuNode}
    </div>
  );
}
