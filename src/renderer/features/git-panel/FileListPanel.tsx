import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { ChangedFile, Job } from '../../types/index';

// ---------- Tree data structure ----------

interface TreeNode {
  name: string;
  path: string; // full directory path for folders, file path for files
  children: TreeNode[];
  file?: ChangedFile; // present only for leaf nodes
}

function buildTree(files: ChangedFile[]): TreeNode[] {
  const root: TreeNode = { name: '', path: '', children: [] };

  for (const file of files) {
    const parts = file.path.split('/');
    let current = root;

    for (let i = 0; i < parts.length; i++) {
      const isFile = i === parts.length - 1;
      const partName = parts[i];
      const partPath = parts.slice(0, i + 1).join('/');

      if (isFile) {
        current.children.push({ name: partName, path: file.path, children: [], file });
      } else {
        let folder = current.children.find((c) => !c.file && c.name === partName);
        if (!folder) {
          folder = { name: partName, path: partPath, children: [] };
          current.children.push(folder);
        }
        current = folder;
      }
    }
  }

  // Collapse single-child folder chains (src/renderer -> src/renderer)
  function collapse(node: TreeNode): TreeNode {
    node.children = node.children.map(collapse);
    if (!node.file && node.children.length === 1 && !node.children[0].file) {
      const child = node.children[0];
      return { ...child, name: `${node.name}/${child.name}` };
    }
    return node;
  }

  // Sort: folders first (alphabetically), then files (alphabetically)
  function sortTree(nodes: TreeNode[]): TreeNode[] {
    const folders = nodes.filter((n) => !n.file).sort((a, b) => a.name.localeCompare(b.name));
    const leaves = nodes.filter((n) => n.file).sort((a, b) => a.name.localeCompare(b.name));
    folders.forEach((f) => { f.children = sortTree(f.children); });
    return [...folders, ...leaves];
  }

  const collapsed = root.children.map(collapse);
  return sortTree(collapsed);
}

interface FileListPanelProps {
  files: ChangedFile[];
  loading: boolean;
  stagedFiles: Set<string>;
  selectedFile: string | null;
  jobAttributions: Map<string, Job[]>;
  runningJobs: Job[];
  runningJobFiles: Set<string>;
  onToggleFile: (filePath: string) => void;
  onToggleAll: () => void;
  onSelectFile: (filePath: string | null) => void;
  onDiscardFile: (filePath: string, isUntracked: boolean) => Promise<void>;
  onDiscardAll: () => Promise<void>;
  onRefresh: () => Promise<void>;
}

const STATUS_CONFIG: Record<
  ChangedFile['status'],
  { label: string; color: string; bg: string }
> = {
  modified: { label: 'M', color: 'text-column-development', bg: 'bg-column-development/15' },
  added: { label: 'A', color: 'text-semantic-success', bg: 'bg-semantic-success/15' },
  deleted: { label: 'D', color: 'text-semantic-error', bg: 'bg-semantic-error/15' },
  renamed: { label: 'R', color: 'text-semantic-attention', bg: 'bg-semantic-attention/15' },
  untracked: { label: 'U', color: 'text-content-tertiary', bg: 'bg-surface-tertiary/60' },
};

function StatusBadge({ status }: { status: ChangedFile['status'] }) {
  const config = STATUS_CONFIG[status];
  return (
    <span
      className={`inline-flex items-center justify-center w-[18px] h-[18px] rounded text-[10px] font-bold leading-none shrink-0 ${config.color} ${config.bg}`}
    >
      {config.label}
    </span>
  );
}

// ---------- File row (shared between list & tree) ----------

function FileRow({
  file,
  selectedFile,
  stagedFiles,
  runningJobFiles,
  discardConfirm,
  showPath,
  indent,
  fileRefs,
  onSelectFile,
  onToggleFile,
  onDiscardConfirm,
  handleDiscard,
}: {
  file: ChangedFile;
  selectedFile: string | null;
  stagedFiles: Set<string>;
  runningJobFiles: Set<string>;
  discardConfirm: string | null;
  showPath: boolean;
  indent: number;
  fileRefs: React.MutableRefObject<Map<string, HTMLDivElement>>;
  onSelectFile: (path: string | null) => void;
  onToggleFile: (path: string) => void;
  onDiscardConfirm: (path: string | null) => void;
  handleDiscard: (path: string, isUntracked: boolean) => Promise<void>;
}) {
  const isSelected = selectedFile === file.path;
  const isStaged = stagedFiles.has(file.path);
  const isBeingEdited = runningJobFiles.has(file.path);
  const fileName = file.path.split('/').pop() || file.path;
  const dirPath = file.path.includes('/')
    ? file.path.slice(0, file.path.lastIndexOf('/') + 1)
    : '';

  return (
    <div className="relative group" ref={(el) => { if (el) fileRefs.current.set(file.path, el); else fileRefs.current.delete(file.path); }}>
      <div
        className={`flex items-center gap-2 px-3 py-1.5 cursor-pointer transition-colors ${
          isSelected
            ? 'bg-active-indicator/10 border-l-2 border-active-indicator pl-[10px]'
            : 'border-l-2 border-transparent hover:bg-surface-tertiary/40 pl-[10px]'
        } ${isBeingEdited ? 'bg-semantic-warning/5' : ''}`}
        style={indent > 0 ? { paddingLeft: `${10 + indent * 16}px` } : undefined}
        onClick={() => onSelectFile(file.path)}
      >
        <input
          type="checkbox"
          checked={isStaged}
          onChange={(e) => { e.stopPropagation(); onToggleFile(file.path); }}
          onClick={(e) => e.stopPropagation()}
          className="w-3.5 h-3.5 rounded border-chrome accent-column-development cursor-pointer shrink-0"
        />
        <StatusBadge status={file.status} />
        <div className="flex-1 min-w-0" title={file.path}>
          <div className="flex items-center gap-1.5 text-[11px] font-mono min-w-0">
            <span className="text-content-primary font-medium truncate">{fileName}</span>
            {(file.additions != null || file.deletions != null) && (
              <span className="flex items-center gap-1 shrink-0">
                {file.additions != null && file.additions > 0 && (
                  <span className="text-[10px] tabular-nums text-semantic-success">+{file.additions}</span>
                )}
                {file.deletions != null && file.deletions > 0 && (
                  <span className="text-[10px] tabular-nums text-semantic-error">-{file.deletions}</span>
                )}
              </span>
            )}
          </div>
          {showPath && dirPath && (
            <div className="text-[10px] font-mono text-content-tertiary truncate mt-px">{dirPath}</div>
          )}
        </div>
        {isBeingEdited && (
          <span className="w-1.5 h-1.5 rounded-full bg-semantic-warning animate-pulse shrink-0" title="Being edited by a running job" />
        )}
        <button
          onClick={(e) => { e.stopPropagation(); onDiscardConfirm(file.path); }}
          className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-semantic-error/15 text-content-tertiary hover:text-semantic-error transition-all shrink-0"
          title="Discard changes"
        >
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <path d="M3 5h10M6 5V3.5a1 1 0 011-1h2a1 1 0 011 1V5m1.5 0v8a1.5 1.5 0 01-1.5 1.5H6A1.5 1.5 0 014.5 13V5" />
          </svg>
        </button>
      </div>

      {discardConfirm === file.path && (
        <div className="absolute right-2 top-1 z-10 flex items-center gap-1 bg-surface-elevated border border-chrome/50 rounded-md px-2 py-1 shadow-lg animate-[dialogIn_100ms_ease-out]">
          <span className="text-[10px] text-semantic-error font-medium whitespace-nowrap">
            Discard{file.status === 'untracked' ? ' (delete)' : ''}?
          </span>
          <button
            onClick={(e) => { e.stopPropagation(); handleDiscard(file.path, file.status === 'untracked'); }}
            className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-semantic-error/15 text-semantic-error hover:bg-semantic-error/25 transition-colors"
          >
            Yes
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); onDiscardConfirm(null); }}
            className="px-1.5 py-0.5 text-[10px] rounded text-content-tertiary hover:bg-surface-tertiary/70 transition-colors"
          >
            No
          </button>
        </div>
      )}
    </div>
  );
}

// ---------- Tree view ----------

function TreeView({
  nodes,
  selectedFile,
  stagedFiles,
  runningJobFiles,
  discardConfirm,
  collapsedFolders,
  fileRefs,
  onSelectFile,
  onToggleFile,
  onToggleFolder,
  onDiscardConfirm,
  handleDiscard,
  depth = 0,
}: {
  nodes: TreeNode[];
  selectedFile: string | null;
  stagedFiles: Set<string>;
  runningJobFiles: Set<string>;
  discardConfirm: string | null;
  collapsedFolders: Set<string>;
  fileRefs: React.MutableRefObject<Map<string, HTMLDivElement>>;
  onSelectFile: (path: string | null) => void;
  onToggleFile: (path: string) => void;
  onToggleFolder: (path: string) => void;
  onDiscardConfirm: (path: string | null) => void;
  handleDiscard: (path: string, isUntracked: boolean) => Promise<void>;
  depth?: number;
}) {
  return (
    <>
      {nodes.map((node) => {
        if (node.file) {
          return (
            <FileRow
              key={node.file.path}
              file={node.file}
              selectedFile={selectedFile}
              stagedFiles={stagedFiles}
              runningJobFiles={runningJobFiles}
              discardConfirm={discardConfirm}
              showPath={false}
              indent={depth}
              fileRefs={fileRefs}
              onSelectFile={onSelectFile}
              onToggleFile={onToggleFile}
              onDiscardConfirm={onDiscardConfirm}
              handleDiscard={handleDiscard}
            />
          );
        }

        const isCollapsed = collapsedFolders.has(node.path);

        return (
          <div key={node.path}>
            <div
              className="flex items-center gap-1.5 px-3 py-1 cursor-pointer hover:bg-surface-tertiary/40 transition-colors"
              style={{ paddingLeft: `${10 + depth * 16}px` }}
              onClick={() => onToggleFolder(node.path)}
            >
              {/* Chevron */}
              <svg
                width="10"
                height="10"
                viewBox="0 0 16 16"
                fill="currentColor"
                className={`shrink-0 text-content-tertiary transition-transform duration-150 ${isCollapsed ? '' : 'rotate-90'}`}
              >
                <path d="M6 4l4 4-4 4" />
              </svg>
              {/* Folder icon */}
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" className="shrink-0 text-semantic-attention">
                {isCollapsed ? (
                  <path d="M1.5 3.5A1 1 0 012.5 2.5h3.29a1 1 0 01.7.29l1.42 1.42a1 1 0 00.7.29H13.5a1 1 0 011 1v7a1 1 0 01-1 1h-11a1 1 0 01-1-1v-9z" fill="currentColor" opacity="0.7" />
                ) : (
                  <path d="M1.5 3.5A1 1 0 012.5 2.5h3.29a1 1 0 01.7.29l1.42 1.42a1 1 0 00.7.29H13.5a1 1 0 011 1v7a1 1 0 01-1 1h-11a1 1 0 01-1-1v-9z" stroke="currentColor" strokeWidth="1" fill="currentColor" opacity="0.25" />
                )}
              </svg>
              <span className="text-[11px] font-mono text-content-secondary font-medium truncate">{node.name}</span>
              {/* Status dot */}
              <span className="w-1.5 h-1.5 rounded-full bg-column-development shrink-0 ml-auto" />
            </div>
            {!isCollapsed && (
              <TreeView
                nodes={node.children}
                selectedFile={selectedFile}
                stagedFiles={stagedFiles}
                runningJobFiles={runningJobFiles}
                discardConfirm={discardConfirm}
                collapsedFolders={collapsedFolders}
                fileRefs={fileRefs}
                onSelectFile={onSelectFile}
                onToggleFile={onToggleFile}
                onToggleFolder={onToggleFolder}
                onDiscardConfirm={onDiscardConfirm}
                handleDiscard={handleDiscard}
                depth={depth + 1}
              />
            )}
          </div>
        );
      })}
    </>
  );
}

export function FileListPanel({
  files,
  loading,
  stagedFiles,
  selectedFile,
  jobAttributions,
  runningJobs,
  runningJobFiles,
  onToggleFile,
  onToggleAll,
  onSelectFile,
  onDiscardFile,
  onDiscardAll,
  onRefresh,
}: FileListPanelProps) {
  const { t } = useTranslation();
  const [discardConfirm, setDiscardConfirm] = useState<string | null>(null);
  const [discardAllConfirm, setDiscardAllConfirm] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'tree'>('tree');
  const [collapsedFolders, setCollapsedFolders] = useState<Set<string>>(new Set());
  const fileRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const tree = useMemo(() => buildTree(files), [files]);

  const toggleFolder = useCallback((folderPath: string) => {
    setCollapsedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderPath)) next.delete(folderPath);
      else next.add(folderPath);
      return next;
    });
  }, []);

  // Auto-scroll the selected file into view in the left panel
  useEffect(() => {
    if (!selectedFile) return;
    const el = fileRefs.current.get(selectedFile);
    el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [selectedFile]);

  const handleDiscard = useCallback(
    async (filePath: string, isUntracked: boolean) => {
      await onDiscardFile(filePath, isUntracked);
      setDiscardConfirm(null);
    },
    [onDiscardFile],
  );

  const allStaged = files.length > 0 && stagedFiles.size === files.length;
  const someStaged = stagedFiles.size > 0 && stagedFiles.size < files.length;

  const statusCounts = files.reduce(
    (acc, f) => {
      acc[f.status] = (acc[f.status] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  return (
    <div className="relative flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-chrome-subtle/50 bg-surface-tertiary/20">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold text-content-primary">
            {t('gitPanel.files')}
          </span>
          <span className="text-[10px] text-content-tertiary tabular-nums">
            {files.length}
          </span>
        </div>
        <div className="flex items-center gap-1">
          {/* View mode toggle */}
          <button
            onClick={() => setViewMode(viewMode === 'list' ? 'tree' : 'list')}
            className={`p-1 rounded transition-colors ${
              viewMode === 'tree'
                ? 'bg-active-indicator/15 text-active-indicator'
                : 'hover:bg-surface-tertiary/70 text-content-tertiary hover:text-content-secondary'
            }`}
            title={viewMode === 'list' ? t('gitPanel.treeView', 'Tree view') : t('gitPanel.listView', 'List view')}
          >
            {viewMode === 'list' ? (
              /* Tree icon */
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                <path d="M4 3v10M4 6h3M4 10h3M9 5h4M9 9h4" />
              </svg>
            ) : (
              /* List icon */
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                <path d="M3 4h10M3 8h10M3 12h10" />
              </svg>
            )}
          </button>
          <button
            onClick={() => setDiscardAllConfirm(true)}
            disabled={files.length === 0}
            className="p-1 rounded hover:bg-semantic-error/15 text-content-tertiary hover:text-semantic-error transition-colors disabled:opacity-30 disabled:pointer-events-none"
            title={t('gitPanel.discardAll')}
          >
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <path d="M3 5h10M6 5V3.5a1 1 0 011-1h2a1 1 0 011 1V5m1.5 0v8a1.5 1.5 0 01-1.5 1.5H6A1.5 1.5 0 014.5 13V5" />
            </svg>
          </button>
          <button
            onClick={onRefresh}
            className="p-1 rounded hover:bg-surface-tertiary/70 text-content-tertiary hover:text-content-secondary transition-colors"
            title={t('gitPanel.refreshFiles')}
          >
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <path d="M2.5 8a5.5 5.5 0 019.3-4M13.5 8a5.5 5.5 0 01-9.3 4" />
              <path d="M12 1.5v3h-3M4 11.5v3h3" />
            </svg>
          </button>
        </div>
      </div>

      {/* Running job warning */}
      {runningJobs.length > 0 && (
        <div className="px-3 py-2 bg-semantic-warning/8 border-b border-semantic-warning/20">
          <div className="flex items-center gap-1.5 text-semantic-warning">
            <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" className="shrink-0">
              <path d="M8 1L1 14h14L8 1zm0 4.5v4m0 1.5v1" />
            </svg>
            <span className="text-[10px] font-medium">
              {t('gitPanel.runningJobs', { count: runningJobs.length })}
            </span>
          </div>
          {runningJobFiles.size > 0 && (
            <div className="mt-1 text-[9px] text-semantic-warning/70 pl-[18px]">
              {t('gitPanel.editing', { files: Array.from(runningJobFiles).slice(0, 3).map(f => f.split('/').pop()).join(', ') })}
              {runningJobFiles.size > 3 && ` ${t('gitPanel.editingMore', { count: runningJobFiles.size - 3 })}`}
            </div>
          )}
        </div>
      )}

      {/* Select all */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-chrome-subtle/30">
        <label className="flex items-center gap-2 cursor-pointer group">
          <input
            type="checkbox"
            checked={allStaged}
            ref={(el) => {
              if (el) el.indeterminate = someStaged;
            }}
            onChange={onToggleAll}
            className="w-3.5 h-3.5 rounded border-chrome accent-column-development cursor-pointer"
          />
          <span className="text-[10px] text-content-tertiary group-hover:text-content-secondary transition-colors select-none">
            {allStaged ? t('gitPanel.deselectAll') : t('gitPanel.selectAll')}
          </span>
        </label>
        {/* Status summary */}
        <div className="flex items-center gap-1.5 ml-auto">
          {statusCounts.modified && (
            <span className="text-[9px] text-column-development tabular-nums">{statusCounts.modified}M</span>
          )}
          {statusCounts.added && (
            <span className="text-[9px] text-semantic-success tabular-nums">{statusCounts.added}A</span>
          )}
          {statusCounts.deleted && (
            <span className="text-[9px] text-semantic-error tabular-nums">{statusCounts.deleted}D</span>
          )}
          {statusCounts.untracked && (
            <span className="text-[9px] text-content-tertiary tabular-nums">{statusCounts.untracked}U</span>
          )}
        </div>
      </div>

      {/* File list */}
      <div className="flex-1 overflow-y-auto min-h-0">
        {loading ? (
          <div className="px-3 py-2 space-y-1">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="flex items-center gap-2 py-1.5 pl-[10px]" style={{ animationDelay: `${i * 50}ms` }}>
                <div className="w-3.5 h-3.5 rounded bg-surface-tertiary/60 animate-pulse shrink-0" />
                <div className="w-[18px] h-[18px] rounded bg-surface-tertiary/50 animate-pulse shrink-0" />
                <div className="flex-1 min-w-0 flex flex-col gap-1">
                  <div
                    className="h-2.5 rounded bg-surface-tertiary/50 animate-pulse"
                    style={{ width: `${55 + (i * 17) % 35}%`, animationDelay: `${i * 50}ms` }}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : files.length === 0 ? (
          <div className="text-xs text-content-tertiary text-center py-8">
            {t('gitPanel.noChangedFiles')}
          </div>
        ) : viewMode === 'list' ? (
          /* ---- Flat list view ---- */
          files.map((file) => (
            <FileRow
              key={file.path}
              file={file}
              selectedFile={selectedFile}
              stagedFiles={stagedFiles}
              runningJobFiles={runningJobFiles}
              discardConfirm={discardConfirm}
              showPath
              indent={0}
              fileRefs={fileRefs}
              onSelectFile={onSelectFile}
              onToggleFile={onToggleFile}
              onDiscardConfirm={setDiscardConfirm}
              handleDiscard={handleDiscard}
            />
          ))
        ) : (
          /* ---- Tree view ---- */
          <TreeView
            nodes={tree}
            selectedFile={selectedFile}
            stagedFiles={stagedFiles}
            runningJobFiles={runningJobFiles}
            discardConfirm={discardConfirm}
            collapsedFolders={collapsedFolders}
            fileRefs={fileRefs}
            onSelectFile={onSelectFile}
            onToggleFile={onToggleFile}
            onToggleFolder={toggleFolder}
            onDiscardConfirm={setDiscardConfirm}
            handleDiscard={handleDiscard}
          />
        )}
      </div>

      {/* Discard all confirmation overlay */}
      {discardAllConfirm && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-surface-primary/80 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3 p-4 bg-surface-elevated border border-chrome/50 rounded-lg shadow-lg animate-[dialogIn_100ms_ease-out]">
            <div className="flex items-center gap-2 text-semantic-error">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                <path d="M8 1L1 14h14L8 1zm0 4.5v4m0 1.5v1" />
              </svg>
              <span className="text-xs font-semibold">Discard all changes?</span>
            </div>
            <p className="text-[10px] text-content-tertiary text-center max-w-[200px]">
              This will permanently discard all {files.length} changed file{files.length !== 1 ? 's' : ''}. This cannot be undone.
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setDiscardAllConfirm(false)}
                className="px-3 py-1 text-[11px] rounded text-content-secondary hover:bg-surface-tertiary/70 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  setDiscardAllConfirm(false);
                  await onDiscardAll();
                }}
                className="px-3 py-1 text-[11px] font-medium rounded bg-semantic-error/15 text-semantic-error hover:bg-semantic-error/25 transition-colors"
              >
                Discard All
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
