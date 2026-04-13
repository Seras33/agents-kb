import { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';

interface CompactSelectOption<T extends string> {
  value: T;
  label: string;
  description?: string;
}

interface CompactSelectProps<T extends string> {
  options: CompactSelectOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

const MENU_MAX_CAP_PX = 280;
const VIEWPORT_PADDING = 8;
const GAP_PX = 4;
const MIN_OPEN_SPACE = 72;
const Z_MENU = 80;

export function CompactSelect<T extends string>({
  options,
  value,
  onChange,
}: CompactSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const [menuStyle, setMenuStyle] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
    maxHeight: number;
  } | null>(null);

  const selected = options.find((o) => o.value === value);
  const hasDescriptions = options.some((o) => o.description);

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current?.getBoundingClientRect();
    if (!trigger) return;

    const minWidth = hasDescriptions ? 240 : 130;
    const menuWidth = Math.max(trigger.width, minWidth);
    let left = trigger.right - menuWidth;
    left = Math.max(
      VIEWPORT_PADDING,
      Math.min(left, window.innerWidth - menuWidth - VIEWPORT_PADDING),
    );

    const spaceBelow = window.innerHeight - trigger.bottom - VIEWPORT_PADDING;
    const spaceAbove = trigger.top - VIEWPORT_PADDING;

    const openDown =
      spaceBelow >= MIN_OPEN_SPACE &&
      (spaceBelow >= spaceAbove || spaceBelow >= MENU_MAX_CAP_PX * 0.45);

    if (openDown) {
      const maxHeight = Math.min(MENU_MAX_CAP_PX, Math.max(MIN_OPEN_SPACE, spaceBelow - GAP_PX));
      setMenuStyle({
        top: trigger.bottom + GAP_PX,
        left,
        width: menuWidth,
        maxHeight,
      });
    } else {
      const maxHeight = Math.min(MENU_MAX_CAP_PX, Math.max(MIN_OPEN_SPACE, spaceAbove - GAP_PX));
      setMenuStyle({
        bottom: window.innerHeight - trigger.top + GAP_PX,
        left,
        width: menuWidth,
        maxHeight,
      });
    }
  }, [hasDescriptions]);

  useLayoutEffect(() => {
    if (!open) {
      setMenuStyle(null);
      return;
    }
    updateMenuPosition();
    const menu = menuRef.current;
    if (menu) {
      const ro = new ResizeObserver(() => updateMenuPosition());
      ro.observe(menu);
      return () => ro.disconnect();
    }
  }, [open, options.length, hasDescriptions, updateMenuPosition]);

  useEffect(() => {
    if (!open) return;
    const onResizeOrScroll = () => updateMenuPosition();
    window.addEventListener('resize', onResizeOrScroll);
    window.addEventListener('scroll', onResizeOrScroll, true);
    return () => {
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll, true);
    };
  }, [open, updateMenuPosition]);

  // Close on outside click (menu is portaled — check trigger + menu)
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      const t = e.target as Node;
      if (
        containerRef.current?.contains(t) ||
        menuRef.current?.contains(t)
      ) {
        return;
      }
      setOpen(false);
    };
    document.addEventListener('mousedown', handler, true);
    return () => document.removeEventListener('mousedown', handler, true);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [open]);

  const menuNode =
    open &&
    menuStyle &&
    createPortal(
      <div
        ref={menuRef}
        style={{
          position: 'fixed',
          zIndex: Z_MENU,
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
        {options.map((opt) => {
          const isActive = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                onChange(opt.value);
                setOpen(false);
              }}
              className={`
                  w-full flex items-center justify-between px-3 py-[6px] text-left
                  transition-colors duration-75
                  ${isActive
                    ? 'text-content-primary bg-selected-bg/60'
                    : 'text-content-secondary hover:text-content-primary hover:bg-surface-tertiary/50'
                  }
                `}
            >
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className={`text-[12px] leading-none ${isActive ? 'font-medium' : ''}`}>
                  {opt.label}
                </span>
                {opt.description && (
                  <span className="text-[10px] leading-tight text-content-tertiary truncate">
                    {opt.description}
                  </span>
                )}
              </div>
              {isActive && (
                <svg
                  className="w-[10px] h-[10px] shrink-0 ml-3"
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
          );
        })}
      </div>,
      document.body,
    );

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`
          flex items-center gap-1.5 pl-3 pr-2 py-[5px] rounded-lg border text-[12px] font-medium
          transition-all duration-100
          ${open
            ? 'border-chrome-focus/70 bg-surface-tertiary/60 text-content-primary shadow-sm'
            : 'border-chrome/50 bg-surface-tertiary/25 text-content-secondary hover:border-chrome/80 hover:bg-surface-tertiary/45 hover:text-content-primary'
          }
        `}
      >
        <span className="leading-none">{selected?.label ?? value}</span>
        <svg
          className={`w-3 h-3 opacity-40 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          viewBox="0 0 12 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 4.5L6 7.5L9 4.5" />
        </svg>
      </button>
      {menuNode}
    </div>
  );
}
