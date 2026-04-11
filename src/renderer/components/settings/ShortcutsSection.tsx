import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import type { AppSettings } from '../../types/index';
import { DEFAULT_SHORTCUTS } from '../../types/index';
import { Toggle, ShortcutRow, ModifierShortcutRow, MODIFIER_SHORTCUT_IDS, matchesFilter, DEFAULT_SHORTCUT_LABELS } from './shared';

interface Props {
  local: AppSettings;
  patchSettings: (updater: Partial<AppSettings> | ((current: AppSettings) => AppSettings)) => void;
  recordingId: string | null;
  setRecordingId: (id: string | null) => void;
  toggleShortcut: (id: string) => void;
  toggleHints: () => void;
  filter?: string;
}

export function ShortcutsSection({
  local,
  patchSettings,
  recordingId,
  setRecordingId,
  toggleShortcut,
  toggleHints,
  filter,
}: Props) {
  const { t } = useTranslation();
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

  const m = (...texts: string[]) => matchesFilter(filter, ...texts);

  const showHints = m('Show shortcut hints', t('settings.shortcuts.showHints'), 'key combos buttons keyboard');

  // Filter individual shortcuts
  const filteredShortcuts = filter
    ? local.shortcuts.filter((s) => {
        const label = DEFAULT_SHORTCUT_LABELS.get(s.id) ?? s.label;
        return m(label, s.keys, 'shortcut keyboard');
      })
    : local.shortcuts;

  if (filter && !showHints && filteredShortcuts.length === 0) return null;

  return (
    <div className="space-y-6">
      <h3 className="text-sm font-semibold text-content-primary">{t('settings.shortcuts.title')}</h3>

      {showHints && (
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[13px] text-content-primary">{t('settings.shortcuts.showHints')}</div>
            <div className="text-[11px] text-content-tertiary mt-0.5">
              {t('settings.shortcuts.showHintsDescription')}
            </div>
          </div>
          <Toggle checked={local.showShortcutHints} onChange={toggleHints} />
        </div>
      )}

      {/* Toolbar */}
      {!filter && (
        <div className="flex items-center gap-2">
          <button
            onClick={handleExport}
            className="text-[11px] px-3 py-1.5 rounded-md border border-chrome/50 bg-surface-elevated text-content-secondary hover:text-content-primary hover:bg-surface-tertiary/60 transition-colors"
          >
            {t('settings.shortcuts.exportJson')}
          </button>
          <button
            onClick={handleImport}
            className="text-[11px] px-3 py-1.5 rounded-md border border-chrome/50 bg-surface-elevated text-content-secondary hover:text-content-primary hover:bg-surface-tertiary/60 transition-colors"
          >
            {t('settings.shortcuts.importJson')}
          </button>
          <button
            onClick={handleResetAll}
            className="text-[11px] px-3 py-1.5 rounded-md border border-chrome/50 bg-surface-elevated text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/60 transition-colors ml-auto"
          >
            {t('settings.shortcuts.resetAll')}
          </button>
        </div>
      )}

      {/* Shortcut list */}
      <div className="space-y-1">
        {filteredShortcuts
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
        {filteredShortcuts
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
