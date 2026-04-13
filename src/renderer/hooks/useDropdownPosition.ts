import { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import type { RefObject } from 'react';

const MENU_MAX_CAP_PX = 280;
const VIEWPORT_PADDING = 8;
const GAP_PX = 4;
const MIN_OPEN_SPACE = 72;

export const Z_DROPDOWN_MENU = 150;

export interface MenuStyle {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

interface UseDropdownPositionOpts {
  open: boolean;
  triggerRef: RefObject<HTMLElement | null>;
  menuRef: RefObject<HTMLElement | null>;
  containerRef: RefObject<HTMLElement | null>;
  minWidth?: number;
  onClose: () => void;
}

export function useDropdownPosition({
  open,
  triggerRef,
  menuRef,
  containerRef,
  minWidth = 130,
  onClose,
}: UseDropdownPositionOpts) {
  const [menuStyle, setMenuStyle] = useState<MenuStyle | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current?.getBoundingClientRect();
    if (!trigger) return;

    const menuWidth = Math.max(trigger.width, minWidth);
    let left = trigger.left;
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
      setMenuStyle({ top: trigger.bottom + GAP_PX, left, width: menuWidth, maxHeight });
    } else {
      const maxHeight = Math.min(MENU_MAX_CAP_PX, Math.max(MIN_OPEN_SPACE, spaceAbove - GAP_PX));
      setMenuStyle({ bottom: window.innerHeight - trigger.top + GAP_PX, left, width: menuWidth, maxHeight });
    }
  }, [triggerRef, minWidth]);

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
  }, [open, updateMenuPosition, menuRef]);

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

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      const t = e.target as Node;
      if (containerRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      onCloseRef.current();
    };
    document.addEventListener('mousedown', handler, true);
    return () => document.removeEventListener('mousedown', handler, true);
  }, [open, containerRef, menuRef]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [open]);

  return { menuStyle };
}
