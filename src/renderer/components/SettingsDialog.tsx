import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { createPortal } from 'react-dom';
import { useKanbanStore } from '../hooks/useKanbanStore';
import { useSettingsEditor, EDITOR_OPTIONS } from '../hooks/useSettingsEditor';
import { Kbd } from './Kbd';
import { SegmentedPicker } from './SegmentedPicker';
import { CompactSelect } from './CompactSelect';
import type { AccountInfo } from '../types/index';
import { PERMISSION_MODE_CATALOG } from '../types/index';
import { XIcon } from './Icons';
import { Toggle, THEME_OPTIONS } from './settings/shared';

function permissionLabelKeyFor(value: string): string {
  switch (value) {
    case 'auto': return 'settings.claude.permissionAuto';
    case 'bypassPermissions': return 'settings.claude.permissionSkipAll';
    default: return 'settings.claude.permissionDefault';
  }
}
function permissionDescriptionKeyFor(value: string): string {
  switch (value) {
    case 'auto': return 'settings.claude.permissionAutoDescription';
    case 'bypassPermissions': return 'settings.claude.permissionSkipAllDescription';
    default: return 'settings.claude.permissionDefaultDescription';
  }
}

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const setShowAdvancedSettings = useKanbanStore((s) => s.setShowAdvancedSettings);

  const {
    local,
    patchSettings,
    availableModels,
    thinkingModeOptions,
    effortOptions,
    normalizedDefaultEffort,
  } = useSettingsEditor();

  // Escape to close
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center"
      onClick={onClose}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-surface-overlay/40 backdrop-blur-[2px]" />

      {/* Dialog */}
      <div
        className="relative w-[480px] rounded-xl border border-chrome/50 bg-surface-elevated shadow-2xl shadow-surface-overlay/20 overflow-hidden animate-[dialogIn_150ms_ease-out] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3">
          <h2 className="text-sm font-semibold text-content-primary">{t('settings.quickSettings')}</h2>
          <button
            onClick={onClose}
            className="p-1 rounded text-content-tertiary hover:text-content-primary hover:bg-surface-tertiary/70 transition-colors"
            aria-label="Close"
          >
            <XIcon size={12} />
          </button>
        </div>

        <div className="border-t border-chrome-subtle/70" />

        {/* Content */}
        <div className="px-5 py-4 space-y-5 overflow-y-auto max-h-[60vh]">

          {/* Theme */}
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">{t('settings.appearance.theme')}</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                {t('settings.appearance.themeDescription')}
              </div>
            </div>
            <SegmentedPicker
              options={THEME_OPTIONS}
              value={local.theme}
              onChange={(theme) => patchSettings({ theme })}
            />
          </div>

          <div className="border-t border-chrome-subtle/40" />

          {/* Model + Thinking/Effort */}
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">{t('settings.claude.defaultModel')}</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                {t('settings.claude.defaultModelDescription')}
              </div>
            </div>
            <CompactSelect
              options={availableModels}
              value={local.defaultModel}
              onChange={(defaultModel) => patchSettings({ defaultModel })}
            />
          </div>

          <div className="rounded-lg border border-chrome-subtle/50 bg-surface-secondary/70 px-3 py-3 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[13px] text-content-primary">{t('settings.claude.defaultThinking')}</div>
                <div className="text-[11px] text-content-tertiary mt-0.5">
                  {t('settings.claude.defaultThinkingDescription')}
                </div>
              </div>
              <CompactSelect
                options={thinkingModeOptions}
                value={local.defaultThinkingMode}
                onChange={(defaultThinkingMode) => patchSettings({ defaultThinkingMode })}
              />
            </div>

            {effortOptions.length > 0 ? (
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-[12px] text-content-secondary">{t('settings.claude.effort')}</div>
                  <div className="text-[11px] text-content-tertiary mt-0.5">
                    {t('settings.claude.effortDescription')}
                  </div>
                </div>
                <CompactSelect
                  options={effortOptions}
                  value={normalizedDefaultEffort ?? effortOptions[0]?.value ?? ''}
                  onChange={(defaultEffort) => patchSettings({ defaultEffort })}
                />
              </div>
            ) : (
              <div className="rounded-md bg-surface-tertiary/40 px-3 py-2 text-[11px] leading-relaxed text-content-tertiary">
                {local.defaultThinkingMode === 'disabled'
                  ? t('settings.claude.effortDisabledThinking')
                  : t('settings.claude.effortNoSdk')}
              </div>
            )}
          </div>

          <div className="border-t border-chrome-subtle/40" />

          {/* Permission Mode */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[13px] text-content-primary">{t('settings.claude.permissionMode')}</div>
                <div className="text-[11px] text-content-tertiary mt-0.5">
                  {t('settings.claude.permissionModeDescription')}
                </div>
              </div>
              <SegmentedPicker
                options={PERMISSION_MODE_CATALOG.map((o) => ({
                  ...o,
                  label: t(permissionLabelKeyFor(o.value)),
                  description: t(permissionDescriptionKeyFor(o.value)),
                }))}
                value={local.permissionMode}
                onChange={(permissionMode) => patchSettings({ permissionMode })}
              />
            </div>
            {(() => {
              const selected = PERMISSION_MODE_CATALOG.find((m) => m.value === local.permissionMode);
              if (!selected) return null;
              const label = t(permissionLabelKeyFor(selected.value));
              const description = t(permissionDescriptionKeyFor(selected.value));
              return (
                <div className="rounded-md bg-chrome-subtle/30 px-3 py-2 text-[11px] text-content-tertiary leading-relaxed">
                  <span className="text-content-secondary font-medium">{label}</span> — {description}
                </div>
              );
            })()}
          </div>

          <div className="border-t border-chrome-subtle/40" />

          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary flex items-center gap-2">
                {t('settings.claude.cavemanMode')}
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-accent-primary/20 text-accent-primary border border-accent-primary/30">
                  {t('settings.claude.cavemanModeShort')}
                </span>
              </div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                {t('settings.claude.cavemanModeDescription')}
              </div>
            </div>
          </div>

          <div className="border-t border-chrome-subtle/40" />

          {/* Footer */}
          <div className="flex items-center justify-end">
            <button
              onClick={() => setShowAdvancedSettings(true)}
              className="text-[11px] text-content-secondary hover:text-content-primary transition-colors flex items-center gap-1"
            >
              {t('settings.allSettings')}
              <Kbd shortcutId="openAdvancedSettings" />
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
