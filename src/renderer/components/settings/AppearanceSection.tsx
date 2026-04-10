import type { AppSettings } from '../../types/index';
import { SegmentedPicker } from '../SegmentedPicker';
import { Toggle, THEME_OPTIONS } from './shared';
import { EDITOR_OPTIONS } from '../../hooks/useSettingsEditor';

interface Props {
  local: AppSettings;
  patchSettings: (updater: Partial<AppSettings> | ((current: AppSettings) => AppSettings)) => void;
  installedEditors: Record<string, boolean> | null;
}

export function AppearanceSection({ local, patchSettings, installedEditors }: Props) {
  return (
    <div className="space-y-6">
      <h3 className="text-sm font-semibold text-content-primary">Appearance</h3>

      <div className="space-y-5">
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
      </div>
    </div>
  );
}
