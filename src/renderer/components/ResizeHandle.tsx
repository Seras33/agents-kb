interface ResizeHandleProps {
  onMouseDown: (e: React.MouseEvent) => void;
  side: 'left' | 'right';
}

export function ResizeHandle({ onMouseDown, side }: ResizeHandleProps) {
  return (
    <div
      onMouseDown={onMouseDown}
      className={`w-1 shrink-0 cursor-col-resize group relative hover:bg-accent-primary/30 active:bg-accent-primary/50 transition-colors ${
        side === 'right' ? '-ml-0.5' : '-mr-0.5'
      }`}
      style={{ zIndex: 10 }}
    >
      <div className="absolute inset-y-0 -left-1 -right-1" />
    </div>
  );
}
