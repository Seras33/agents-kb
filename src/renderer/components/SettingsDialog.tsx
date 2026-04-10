import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useKanbanStore } from '../hooks/useKanbanStore';
import { useSettingsEditor, EDITOR_OPTIONS } from '../hooks/useSettingsEditor';
import { Kbd } from './Kbd';
import { SegmentedPicker } from './SegmentedPicker';
import { CompactSelect } from './CompactSelect';
import { CheckForUpdatesButton } from './UpdateButton';
import type { AccountInfo } from '../types/index';
import { PERMISSION_MODE_CATALOG } from '../types/index';
import { XIcon } from './Icons';
import {
  Toggle,
  SectionHeader,
  Divider,
  CommitPromptEditor,
  ShortcutRow,
  ModifierShortcutRow,
  THEME_OPTIONS,
  COMPLETED_JOB_ACTION_OPTIONS,
  MODIFIER_SHORTCUT_IDS,
} from './settings/shared';

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const setShowAdvancedSettings = useKanbanStore((s) => s.setShowAdvancedSettings);

  const {
    local,
    patchSettings,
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
  } = useSettingsEditor();

  const [appVersion, setAppVersion] = useState<string>('');
  const [accountInfo, setAccountInfo] = useState<AccountInfo | null>(null);

  useEffect(() => {
    window.electronAPI.appGetVersion().then(setAppVersion).catch(() => { });
    window.electronAPI.accountInfo().then((info) => { if (info) setAccountInfo(info); }).catch(() => { });
    const unsub = window.electronAPI.onAccountUpdated(setAccountInfo);
    return unsub;
  }, []);

  // Escape to close (or cancel recording)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (recordingId) {
          setRecordingId(null);
        } else {
          onClose();
        }
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [recordingId, onClose, setRecordingId]);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center"
      onClick={onClose}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-surface-overlay/40 backdrop-blur-[2px]" />

      {/* Dialog */}
      <div
        className="relative w-[520px] rounded-xl border border-chrome/50 bg-surface-elevated shadow-2xl shadow-surface-overlay/20 overflow-hidden animate-[dialogIn_150ms_ease-out] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3">
          <h2 className="text-sm font-semibold text-content-primary">Settings</h2>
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

          {/* Account */}
          {accountInfo && (
            <>
              <SectionHeader label="Account" />

              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[13px] text-content-primary truncate">
                    {accountInfo.email || 'Unknown'}
                  </div>
                  <div className="text-[11px] text-content-tertiary mt-0.5">
                    {[
                      accountInfo.organization,
                      accountInfo.subscriptionType,
                    ].filter(Boolean).join(' \u00B7 ') || 'Personal account'}
                  </div>
                </div>
                {accountInfo.tokenSource && (
                  <span className="text-[10px] font-medium text-content-tertiary bg-surface-tertiary/50 rounded-full px-2 py-0.5 leading-none shrink-0">
                    {accountInfo.tokenSource}
                  </span>
                )}
              </div>

              <Divider />
            </>
          )}

          {/* Appearance */}
          <SectionHeader label="Appearance" />

          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">Theme</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                Select light, dark, or match your system
              </div>
            </div>
            <SegmentedPicker
              options={THEME_OPTIONS}
              value={local.theme}
              onChange={(theme) => patchSettings({ theme })}
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">Preferred Editor</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                {installedEditors
                  ? (() => {
                    const found = EDITOR_OPTIONS.filter((o) => installedEditors[o.value]);
                    return found.length > 0
                      ? `Detected: ${found.map((o) => o.label).join(', ')}`
                      : 'No supported editors detected';
                  })()
                  : 'Detecting installed editors\u2026'}
              </div>
            </div>
            {installedEditors && (() => {
              const available = EDITOR_OPTIONS.filter((o) => installedEditors[o.value]);
              return available.length > 0 ? (
                <SegmentedPicker
                  options={available}
                  value={available.some((o) => o.value === local.preferredEditor) ? local.preferredEditor : available[0].value}
                  onChange={(preferredEditor) => patchSettings({ preferredEditor })}
                />
              ) : null;
            })()}
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">Notifications</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                Show system notifications for job events
              </div>
            </div>
            <Toggle checked={local.notificationsEnabled} onChange={() => patchSettings((current) => ({ ...current, notificationsEnabled: !current.notificationsEnabled }))} />
          </div>

          <Divider />

          <SectionHeader label="Git" />

          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">Completed jobs on commit</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                What to do with completed jobs after committing
              </div>
            </div>
            <SegmentedPicker
              options={COMPLETED_JOB_ACTION_OPTIONS}
              value={local.completedJobAction}
              onChange={(completedJobAction) => patchSettings({ completedJobAction })}
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">Auto-archive completed jobs</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                Automatically archive jobs after a number of days
              </div>
            </div>
            <div className="flex items-center gap-2">
              {local.autoArchiveDays != null && (
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={local.autoArchiveDays}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (!isNaN(val) && val >= 1) patchSettings({ autoArchiveDays: val });
                    }}
                    className="w-12 text-xs text-center rounded border border-chrome bg-surface-elevated px-1 py-0.5 text-content-primary focus:outline-none focus:ring-1 focus:ring-focus-ring/40"
                  />
                  <span className="text-[11px] text-content-tertiary">days</span>
                </div>
              )}
              <Toggle
                checked={local.autoArchiveDays != null}
                onChange={() => patchSettings({ autoArchiveDays: local.autoArchiveDays != null ? null : 7 })}
              />
            </div>
          </div>

          <CommitPromptEditor
            value={local.promptConfigs.commit.prompt}
            onChange={(prompt) => {
              patchSettings((current) => ({
                ...current,
                promptConfigs: {
                  ...current.promptConfigs,
                  commit: {
                    ...current.promptConfigs.commit,
                    prompt,
                  },
                },
              }));
            }}
          />

          <Divider />

          {/* Claude section */}
          <SectionHeader label="Claude" />

          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">Default Model</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                Model for new jobs unless overridden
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
                <div className="text-[13px] text-content-primary">Default Thinking</div>
                <div className="text-[11px] text-content-tertiary mt-0.5">
                  Populated from the selected model&apos;s SDK capabilities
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
                  <div className="text-[12px] text-content-secondary">Effort</div>
                  <div className="text-[11px] text-content-tertiary mt-0.5">
                    Guides depth when thinking is enabled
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
                  ? 'Effort is unavailable while thinking is disabled.'
                  : 'This model does not expose effort levels in the SDK.'}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">Always show model/thinking</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                Display badges on cards even when using defaults
              </div>
            </div>
            <Toggle checked={local.alwaysShowModelEffort} onChange={() => patchSettings((current) => ({ ...current, alwaysShowModelEffort: !current.alwaysShowModelEffort }))} />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">Show token usage</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                Display token counts per phase in job details
              </div>
            </div>
            <Toggle checked={local.showTokenUsage} onChange={() => patchSettings((current) => ({ ...current, showTokenUsage: !current.showTokenUsage }))} />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">Show context usage</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                Display context window fill bar in job details
              </div>
            </div>
            <Toggle checked={local.showContextUsage} onChange={() => patchSettings((current) => ({ ...current, showContextUsage: !current.showContextUsage }))} />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">Show model/thinking in New Job</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                Display model and thinking pickers when creating a job
              </div>
            </div>
            <Toggle checked={local.showModelEffortInNewJob} onChange={() => patchSettings((current) => ({ ...current, showModelEffortInNewJob: !current.showModelEffortInNewJob }))} />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[13px] text-content-primary">Permission Mode</div>
                <div className="text-[11px] text-content-tertiary mt-0.5">
                  How Claude handles permissions during sessions
                </div>
              </div>
              <SegmentedPicker
                options={PERMISSION_MODE_CATALOG}
                value={local.permissionMode}
                onChange={(permissionMode) => patchSettings({ permissionMode })}
              />
            </div>
            {(() => {
              const selected = PERMISSION_MODE_CATALOG.find((m) => m.value === local.permissionMode);
              return selected ? (
                <div className="rounded-md bg-chrome-subtle/30 px-3 py-2 text-[11px] text-content-tertiary leading-relaxed">
                  <span className="text-content-secondary font-medium">{selected.label}</span> — {selected.description}
                </div>
              ) : null;
            })()}

          </div>

          <Divider />

          {/* Keyboard Shortcuts */}
          <SectionHeader label="Keyboard Shortcuts" />

          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">Show shortcut hints</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                Display key combos on buttons
              </div>
            </div>
            <Toggle checked={local.showShortcutHints} onChange={toggleHints} />
          </div>

          <Divider />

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
                />
              ))}
          </div>

          <Divider />

          {/* About */}
          <SectionHeader label="About" />

          {appVersion && (
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[13px] text-content-primary">Version</div>
                <div className="text-[11px] text-content-tertiary mt-0.5">
                  Currently installed version
                </div>
              </div>
              <span className="text-[11px] text-content-secondary font-mono">v{appVersion}</span>
            </div>
          )}

          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">Updates</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                Check for new versions on GitHub
              </div>
            </div>
            <CheckForUpdatesButton />
          </div>

          <Divider />

          {/* Footer */}
          <div className="pt-1 flex items-center justify-between">
            <button
              onClick={resetDefaults}
              className="text-[11px] text-content-tertiary hover:text-content-secondary transition-colors"
            >
              Reset all to defaults
            </button>
            <button
              onClick={() => setShowAdvancedSettings(true)}
              className="text-[11px] text-content-secondary hover:text-content-primary transition-colors flex items-center gap-1"
            >
              Open full settings...
              <Kbd shortcutId="openAdvancedSettings" />
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
