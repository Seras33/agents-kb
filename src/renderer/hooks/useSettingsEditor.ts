import { useState, useEffect, useCallback, useRef } from 'react';
import { useKanbanStore } from './useKanbanStore';
import { useElectronAPI } from './useElectronAPI';
import type { AppSettings } from '../types/index';
import { DEFAULT_SETTINGS, getPreferredDefaultModel, normalizeEffortForThinking, getEffortOptionsForThinking, getThinkingModeOptionsForModel } from '../types/index';

const MODIFIER_SHORTCUT_IDS = new Set(['switchTerminalTab']);
const MODIFIER_KEYS = new Set(['mod', 'shift', 'alt']);

/** Convert a KeyboardEvent into a shortcut string like "mod+shift+k" */
export function eventToKeys(e: KeyboardEvent): string | null {
  const hasMod = e.metaKey || e.ctrlKey;
  const hasShift = e.shiftKey;
  const hasAlt = e.altKey;
  if (!hasMod && !hasShift && !hasAlt) return null;

  const ignore = new Set(['Meta', 'Control', 'Shift', 'Alt', 'CapsLock']);
  if (ignore.has(e.key)) return null;

  const parts: string[] = [];
  if (hasMod) parts.push('mod');
  if (hasShift) parts.push('shift');
  if (hasAlt) parts.push('alt');
  parts.push(e.key.toLowerCase());
  return parts.join('+');
}

/** Strip trailing non-modifier key from a shortcut string, keeping only modifier prefix. */
export function stripToModifiers(keys: string): string {
  const parts = keys.toLowerCase().split('+');
  const modifiers = parts.filter((p) => MODIFIER_KEYS.has(p));
  return modifiers.length > 0 ? modifiers.join('+') : keys;
}

export { MODIFIER_SHORTCUT_IDS };

export type PreferredEditor = 'auto' | 'cursor' | 'vscode';

export const EDITOR_OPTIONS: { value: PreferredEditor; label: string }[] = [
  { value: 'cursor', label: 'Cursor' },
  { value: 'vscode', label: 'VS Code' },
];

export function useSettingsEditor() {
  const settings = useKanbanStore((s) => s.settings);
  const setSettings = useKanbanStore((s) => s.setSettings);
  const availableModels = useKanbanStore((s) => s.availableModels);
  const installedEditors = useKanbanStore((s) => s.installedEditors);
  const api = useElectronAPI();

  const [local, setLocal] = useState<AppSettings>(() => structuredClone(settings));
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const localRef = useRef(local);
  const saveQueueRef = useRef(Promise.resolve());

  const defaultModelOption = availableModels.find((m) => m.value === local.defaultModel);
  const thinkingModeOptions = getThinkingModeOptionsForModel(defaultModelOption);
  const effortOptions = getEffortOptionsForThinking(defaultModelOption, local.defaultThinkingMode);
  const normalizedDefaultEffort = normalizeEffortForThinking(
    defaultModelOption,
    local.defaultThinkingMode,
    local.defaultEffort,
  );

  useEffect(() => {
    localRef.current = local;
  }, [local]);

  // Persist changes
  const persistSettings = useCallback(
    (next: AppSettings) => {
      localRef.current = next;
      setLocal(next);
      setSettings(next);
      saveQueueRef.current = saveQueueRef.current
        .catch(() => undefined)
        .then(() => api.settingsUpdate(next))
        .then(() => undefined);
    },
    [api, setSettings],
  );

  const patchSettings = useCallback(
    (updater: Partial<AppSettings> | ((current: AppSettings) => AppSettings)) => {
      const current = localRef.current;
      const next = typeof updater === 'function'
        ? updater(current)
        : { ...current, ...updater };
      persistSettings(next);
    },
    [persistSettings],
  );

  // Normalize effort when model/thinking changes
  useEffect(() => {
    if (normalizedDefaultEffort !== local.defaultEffort) {
      patchSettings({ defaultEffort: normalizedDefaultEffort });
    }
  }, [local.defaultEffort, normalizedDefaultEffort, patchSettings]);

  // Fall back to the first installed editor if the current preference is unavailable
  useEffect(() => {
    if (!installedEditors) return;
    const preferred = local.preferredEditor;
    const isAvailable = preferred && preferred !== 'auto' && installedEditors[preferred];
    if (!isAvailable) {
      const firstInstalled = EDITOR_OPTIONS.find((o) => installedEditors[o.value]);
      if (firstInstalled) {
        patchSettings({ preferredEditor: firstInstalled.value });
      }
    }
  }, [installedEditors]); // eslint-disable-line react-hooks/exhaustive-deps

  // Key recorder — notify main process to stop intercepting shortcuts while recording
  useEffect(() => {
    if (!recordingId) return;

    window.electronAPI.shortcutRecordingSet(true);

    const isModifierShortcut = MODIFIER_SHORTCUT_IDS.has(recordingId);

    const handler = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const keys = eventToKeys(e);
      if (!keys) return;

      const finalKeys = isModifierShortcut ? stripToModifiers(keys) : keys;

      patchSettings((current) => ({
        ...current,
        shortcuts: current.shortcuts.map((s) =>
          s.id === recordingId ? { ...s, keys: finalKeys } : s,
        ),
      }));
      setRecordingId(null);
    };

    window.addEventListener('keydown', handler, true);
    return () => {
      window.removeEventListener('keydown', handler, true);
      window.electronAPI.shortcutRecordingSet(false);
    };
  }, [patchSettings, recordingId]);

  const toggleHints = useCallback(() => {
    patchSettings((current) => ({ ...current, showShortcutHints: !current.showShortcutHints }));
  }, [patchSettings]);

  const toggleShortcut = useCallback((id: string) => {
    patchSettings((current) => ({
      ...current,
      shortcuts: current.shortcuts.map((s) =>
        s.id === id ? { ...s, enabled: !s.enabled } : s,
      ),
    }));
  }, [patchSettings]);

  const resetDefaults = useCallback(() => {
    const fresh = structuredClone(DEFAULT_SETTINGS);
    fresh.defaultModel = getPreferredDefaultModel(availableModels, fresh.defaultModel);
    persistSettings(fresh);
    setRecordingId(null);
  }, [availableModels, persistSettings]);

  return {
    local,
    patchSettings,
    persistSettings,
    resetDefaults,
    recordingId,
    setRecordingId,
    toggleHints,
    toggleShortcut,
    availableModels,
    installedEditors,
    defaultModelOption,
    thinkingModeOptions,
    effortOptions,
    normalizedDefaultEffort,
  };
}
