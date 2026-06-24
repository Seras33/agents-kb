import type { ShortcutBinding, ThemeMode, CompletedJobAction, Language, UIDensity } from '../../types/index';
import { DEFAULT_SHORTCUTS } from '../../types/index';
import { KbdRaw } from '../Kbd';
import { useState, useRef, useEffect, useCallback } from 'react';
import { Textarea } from '../Input';
import { MODIFIER_SHORTCUT_IDS } from '../../hooks/useSettingsEditor';
import { useTranslation } from 'react-i18next';
import { AdvancedPromptEditor } from '../AdvancedPromptEditor';
import { DEFAULT_COMMIT_PROMPT } from '../../../shared/types';

export const DEFAULT_SHORTCUT_LABELS = new Map(DEFAULT_SHORTCUTS.map((s) => [s.id, s.label]));

/* ─── Toggle ─── */

export function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: () => void; disabled?: boolean }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      disabled={disabled}
      className={`relative w-8 h-[18px] rounded-full transition-colors shrink-0 ${disabled ? 'bg-chrome/20 cursor-not-allowed opacity-50' : checked ? 'bg-btn-primary' : 'bg-chrome/40'
        }`}
    >
      <div
        className={`absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-[14px] left-[2px]' : 'left-[2px]'
          }`}
      />
    </button>
  );
}

/* ─── Setting Row ─── */

export function SettingRow({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between">
      <div>
        <div className="text-[13px] text-content-primary">{title}</div>
        <div className="text-[11px] text-content-tertiary mt-0.5">{description}</div>
      </div>
      {children}
    </div>
  );
}

/* ─── Section Header ─── */

export function SectionHeader({ label }: { label: string }) {
  return (
    <div>
      <span className="text-[10px] font-semibold uppercase tracking-wider text-content-tertiary">
        {label}
      </span>
    </div>
  );
}

/* ─── Divider ─── */

export function Divider() {
  return <div className="border-t border-chrome-subtle/40" />;
}

/* ─── Commit Prompt Editor ─── */

export function CommitPromptEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (prompt: string) => void;
}) {
  const { t } = useTranslation();
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Local state for instant typing feedback; debounce persistence
  const [localValue, setLocalValue] = useState(value);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Sync external value changes (e.g. reset to default)
  useEffect(() => { setLocalValue(value); }, [value]);

  const handleChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const v = e.target.value;
    setLocalValue(v);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => onChange(v), 300);
  }, [onChange]);

  // Flush on unmount
  useEffect(() => () => clearTimeout(timerRef.current), []);

  return (
    <div className="space-y-2">
      <div>
        <div className="text-[13px] text-content-primary">{t('settings.git.commitPrompt')}</div>
        <div className="text-[11px] text-content-tertiary mt-0.5">
          {t('settings.git.commitPromptDescription')}
        </div>
      </div>
      <Textarea
        value={localValue}
        onChange={handleChange}
        rows={3}
        className="text-xs font-mono"
      />
      <div className="flex justify-end">
        <button
          onClick={() => setShowAdvanced(true)}
          className="text-[11px] text-content-tertiary hover:text-interactive-link-hover transition-colors"
        >
          {t('settings.git.openAdvancedEditor')}
        </button>
      </div>
      {showAdvanced && (
        <AdvancedPromptEditor
          value={value}
          onSave={onChange}
          onClose={() => setShowAdvanced(false)}
          title={t('settings.git.commitPrompt')}
          description={t('settings.git.commitPromptDescription')}
          defaultValue={DEFAULT_COMMIT_PROMPT}
        />
      )}
    </div>
  );
}

/* ─── Shortcut Row ─── */

export function ShortcutRow({
  shortcut,
  isRecording,
  onToggle,
  onStartRecording,
  onCancelRecording,
  onReset,
}: {
  shortcut: ShortcutBinding;
  isRecording: boolean;
  onToggle: () => void;
  onStartRecording: () => void;
  onCancelRecording: () => void;
  onReset?: () => void;
}) {
  const { t } = useTranslation();
  const label = DEFAULT_SHORTCUT_LABELS.get(shortcut.id) ?? shortcut.label;
  const defaultBinding = DEFAULT_SHORTCUTS.find((s) => s.id === shortcut.id);
  const isModified = defaultBinding && shortcut.keys !== defaultBinding.keys;

  return (
    <div
      className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${isRecording
        ? 'bg-focus-ring/8 ring-1 ring-focus-ring/30'
        : 'hover:bg-surface-tertiary/40'
        }`}
    >
      <Toggle checked={shortcut.enabled} onChange={onToggle} />

      <span
        className={`flex-1 text-[13px] transition-colors ${shortcut.enabled ? 'text-content-primary' : 'text-content-tertiary'
          }`}
      >
        {label}
      </span>

      {onReset && isModified && !isRecording && (
        <button
          onClick={onReset}
          className="text-[10px] text-content-tertiary hover:text-content-secondary transition-colors px-1.5 py-0.5 rounded hover:bg-surface-tertiary/60"
          title={t('settings.shortcuts.resetTo', { keys: defaultBinding.keys })}
        >
          {t('common.reset')}
        </button>
      )}

      {isRecording ? (
        <button
          onClick={onCancelRecording}
          className="relative px-2.5 py-1 rounded-md border border-focus-ring/50 bg-focus-ring/8 min-w-[72px] flex items-center justify-center"
        >
          <span className="text-[10px] text-content-secondary animate-pulse">
            {t('settings.shortcuts.pressKeys')}
          </span>
        </button>
      ) : (
        <button
          onClick={onStartRecording}
          disabled={!shortcut.enabled}
          className={`group relative px-2.5 py-1 rounded-md border min-w-[72px] flex items-center justify-center transition-all ${shortcut.enabled
            ? 'border-chrome/60 bg-surface-tertiary/40 hover:border-chrome-focus/60 hover:bg-surface-tertiary/80 cursor-pointer'
            : 'border-chrome/30 bg-surface-tertiary/20 opacity-40 cursor-not-allowed'
            }`}
          title={shortcut.enabled ? t('settings.shortcuts.clickToRebind') : ''}
        >
          <KbdRaw keys={shortcut.keys} />
        </button>
      )}
    </div>
  );
}

/* ─── Modifier Shortcut Row ─── */

export function ModifierShortcutRow({
  shortcut,
  isRecording,
  onToggle,
  onStartRecording,
  onCancelRecording,
  onReset,
}: {
  shortcut: ShortcutBinding;
  isRecording: boolean;
  onToggle: () => void;
  onStartRecording: () => void;
  onCancelRecording: () => void;
  onReset?: () => void;
}) {
  const { t } = useTranslation();
  const label = DEFAULT_SHORTCUT_LABELS.get(shortcut.id) ?? shortcut.label;
  const defaultBinding = DEFAULT_SHORTCUTS.find((s) => s.id === shortcut.id);
  const isModified = defaultBinding && shortcut.keys !== defaultBinding.keys;

  return (
    <div
      className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${isRecording
        ? 'bg-focus-ring/8 ring-1 ring-focus-ring/30'
        : 'hover:bg-surface-tertiary/40'
        }`}
    >
      <Toggle checked={shortcut.enabled} onChange={onToggle} />

      <span
        className={`flex-1 text-[13px] transition-colors ${shortcut.enabled ? 'text-content-primary' : 'text-content-tertiary'
          }`}
      >
        {label}
      </span>

      {onReset && isModified && !isRecording && (
        <button
          onClick={onReset}
          className="text-[10px] text-content-tertiary hover:text-content-secondary transition-colors px-1.5 py-0.5 rounded hover:bg-surface-tertiary/60"
          title={t('settings.shortcuts.resetTo', { keys: defaultBinding.keys })}
        >
          {t('common.reset')}
        </button>
      )}

      {isRecording ? (
        <button
          onClick={onCancelRecording}
          className="relative px-2.5 py-1 rounded-md border border-focus-ring/50 bg-focus-ring/8 min-w-[72px] flex items-center justify-center"
        >
          <span className="text-[10px] text-content-secondary animate-pulse">
            {t('settings.shortcuts.pressKeys')}
          </span>
        </button>
      ) : (
        <button
          onClick={onStartRecording}
          disabled={!shortcut.enabled}
          className={`group relative px-2.5 py-1 rounded-md border min-w-[72px] flex items-center justify-center transition-all ${shortcut.enabled
            ? 'border-chrome/60 bg-surface-tertiary/40 hover:border-chrome-focus/60 hover:bg-surface-tertiary/80 cursor-pointer'
            : 'border-chrome/30 bg-surface-tertiary/20 opacity-40 cursor-not-allowed'
            }`}
          title={shortcut.enabled ? t('settings.shortcuts.clickToRebind') : ''}
        >
          <span className="inline-flex items-center gap-px text-[10px] leading-none font-normal tracking-wide">
            <KbdRaw keys={shortcut.keys} />
            <kbd className="font-sans not-italic ml-px">1-9</kbd>
          </span>
        </button>
      )}
    </div>
  );
}

/* ─── Search Filter ─── */

export function matchesFilter(filter: string | undefined, ...texts: string[]): boolean {
  if (!filter) return true;
  const q = filter.toLowerCase();
  return texts.some((t) => t.toLowerCase().includes(q));
}

/* ─── Picker Options (use translation keys) ─── */

export const THEME_OPTION_VALUES: { value: ThemeMode; tKey: string }[] = [
  { value: 'system', tKey: 'common.system' },
  { value: 'light', tKey: 'common.light' },
  { value: 'dark', tKey: 'common.dark' },
];

export const COMPLETED_JOB_ACTION_OPTION_VALUES: { value: CompletedJobAction; tKey: string }[] = [
  { value: 'none', tKey: 'common.nothing' },
  { value: 'archive', tKey: 'common.archive' },
  { value: 'delete', tKey: 'common.delete' },
];

export const UI_DENSITY_OPTION_VALUES: { value: UIDensity; tKey: string }[] = [
  { value: 'compact', tKey: 'common.compact' },
  { value: 'normal', tKey: 'common.normal' },
  { value: 'comfortable', tKey: 'common.comfortable' },
];

export const LANGUAGE_OPTIONS: { value: Language; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'en', label: 'English' },
  { value: 'it', label: 'Italiano' },
  { value: 'es', label: 'Español' },
];

/** @deprecated Use THEME_OPTION_VALUES with t() instead */
export const THEME_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

/** @deprecated Use COMPLETED_JOB_ACTION_OPTION_VALUES with t() instead */
export const COMPLETED_JOB_ACTION_OPTIONS: { value: CompletedJobAction; label: string }[] = [
  { value: 'none', label: 'Nothing' },
  { value: 'archive', label: 'Archive' },
  { value: 'delete', label: 'Delete' },
];

/* ─── Helper: check if a shortcut is a modifier-only shortcut ─── */
export { MODIFIER_SHORTCUT_IDS };
