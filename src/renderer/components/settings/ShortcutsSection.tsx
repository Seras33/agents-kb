import { useCallback } from 'react';
import type { AppSettings } from '../../types/index';
import { DEFAULT_SHORTCUTS } from '../../types/index';
import { Toggle, ShortcutRow, ModifierShortcutRow, MODIFIER_SHORTCUT_IDS } from './shared';

interface Props {
  local: AppSettings;
  patchSettings: (updater: Partial<AppSettings> | ((current: AppSettings) => AppSettings)) => void;
  recordingId: string | null;
  setRecordingId: (id: string | null) => void;
  toggleShortcut: (id: string) => void;
  toggleHints: () => void;
}

export function ShortcutsSection({
  local,
  patchSettings,
  recordingId,
  setRecordingId,
  toggleShortcut,
  toggleHints,
}: Props) {
  const handleExport = useCallback(async () => {
    await window.electronAPI.shortcutsExport(local.shortcuts);
  }, [local.shortcuts]);

  const handleImport = useCallback(async () => {
    const imported = await window.electronAPI.shortcutsImport();
    if (!imported) return;

    // Merge with defaults: keep imported bindings, add any missing shortcuts from defaults
    const importedMap = new Map(imported.map((s) => [s.id, s]));
    const merged = DEFAULT_SHORTCUTS.map((def) => {
      const imp = importedMap.get(def.id);
      return imp ? { ...def, keys: imp.keys, enabled: imp.enabled } : { ...def };
    });
    // Also keep any extra shortcuts from import that aren't in defaults
    for (const imp of imported) {
      if (!merged.some((s) => s.id === imp.id)) {
        merged.push(imp);
      }
    }
    patchSettings({ shortcuts: merged });
  }, [patchSettings]);

  const handleResetAll = useCallback(() => {
    patchSettings({ shortcuts: structuredClone(DEFAULT_SHORTCUTS) });
    setRecordingId(null);
  }, [patchSettings, setRecordingId]);

  const handleResetOne = useCallback((id: string) => {
    const def = DEFAULT_SHORTCUTS.find((s) => s.id === id);
    if (!def) return;
    patchSettings((current) => ({
      ...current,
      shortcuts: current.shortcuts.map((s) =>
        s.id === id ? { ...s, keys: def.keys } : s,
      ),
    }));
  }, [patchSettings]);

  return (
    <div className="space-y-6">
      <h3 className="text-sm font-semibold text-content-primary">Keyboard Shortcuts</h3>

      <div className="flex items-center justify-between">
        <div>
          <div className="text-[13px] text-content-primary">Show shortcut hints</div>
          <div className="text-[11px] text-content-tertiary mt-0.5">
            Display key combos on buttons
          </div>
        </div>
        <Toggle checked={local.showShortcutHints} onChange={toggleHints} />
      </div>

      {/* Toolbar */}
      <div className="flex items-center gap-2">
        <button
          onClick={handleExport}
          className="text-[11px] px-3 py-1.5 rounded-md border border-chrome/50 bg-surface-elevated text-content-secondary hover:text-content-primary hover:bg-surface-tertiary/60 transition-colors"
        >
          Export JSON
        </button>
        <button
          onClick={handleImport}
          className="text-[11px] px-3 py-1.5 rounded-md border border-chrome/50 bg-surface-elevated text-content-secondary hover:text-content-primary hover:bg-surface-tertiary/60 transition-colors"
        >
          Import JSON
        </button>
        <button
          onClick={handleResetAll}
          className="text-[11px] px-3 py-1.5 rounded-md border border-chrome/50 bg-surface-elevated text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/60 transition-colors ml-auto"
        >
          Reset All to Defaults
        </button>
      </div>

      {/* Shortcut list */}
      <div className="space-y-1">
        {local.shortcuts
          .filter((s) => !MODIFIER_SHORTCUT_IDS.has(s.id))
          .map((shortcut) => (
            <ShortcutRow
              key={shortcut.id}
              shortcut={shortcut}
              isRecording={recordingId === shortcut.id}
              onToggle={() => toggleShortcut(shortcut.id)}
              onStartRecording={() => setRecordingId(shortcut.id)}
              onCancelRecording={() => setRecordingId(null)}
              onReset={() => handleResetOne(shortcut.id)}
            />
          ))}
        {local.shortcuts
          .filter((s) => MODIFIER_SHORTCUT_IDS.has(s.id))
          .map((shortcut) => (
            <ModifierShortcutRow
              key={shortcut.id}
              shortcut={shortcut}
              isRecording={recordingId === shortcut.id}
              onToggle={() => toggleShortcut(shortcut.id)}
              onStartRecording={() => setRecordingId(shortcut.id)}
              onCancelRecording={() => setRecordingId(null)}
              onReset={() => handleResetOne(shortcut.id)}
            />
          ))}
      </div>
    </div>
  );
}
