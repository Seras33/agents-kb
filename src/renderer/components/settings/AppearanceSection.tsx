import { useTranslation } from 'react-i18next';
import type { AppSettings } from '../../types/index';
import { SegmentedPicker } from '../SegmentedPicker';
import { CompactSelect } from '../CompactSelect';
import { Toggle, THEME_OPTION_VALUES, UI_DENSITY_OPTION_VALUES, LANGUAGE_OPTIONS, matchesFilter } from './shared';
import { EDITOR_OPTIONS } from '../../hooks/useSettingsEditor';

interface Props {
  local: AppSettings;
  patchSettings: (updater: Partial<AppSettings> | ((current: AppSettings) => AppSettings)) => void;
  installedEditors: Record<string, boolean> | null;
  filter?: string;
}

export function AppearanceSection({ local, patchSettings, installedEditors, filter }: Props) {
  const { t } = useTranslation();
  const m = (...texts: string[]) => matchesFilter(filter, ...texts);

  const show = {
    theme: m('Theme', t('settings.appearance.theme'), 'light dark system appearance'),
    density: m('Density', t('settings.appearance.density'), 'compact normal comfortable density size zoom'),
    language: m('Language', t('settings.appearance.language'), 'lingua idioma language'),
    editor: m('Preferred Editor', t('settings.appearance.editor'), 'cursor vscode editor IDE'),
    notifications: m('Notifications', t('settings.appearance.notifications'), 'system notifications job events'),
    switchToKanbanOnIssueJob: m('Switch to Kanban', t('settings.appearance.switchToKanbanOnIssueJob'), 'kanban issues tab switch job'),
  };

  if (filter && !Object.values(show).some(Boolean)) return null;

  const themeOptions = THEME_OPTION_VALUES.map((o) => ({ value: o.value, label: t(o.tKey) }));
  const densityOptions = UI_DENSITY_OPTION_VALUES.map((o) => ({ value: o.value, label: t(o.tKey) }));

  return (
    <div className="space-y-6">
      <h3 className="text-sm font-semibold text-content-primary">{t('settings.appearance.title')}</h3>

      <div className="space-y-5">
        {show.theme && (
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">{t('settings.appearance.theme')}</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                {t('settings.appearance.themeDescription')}
              </div>
            </div>
            <SegmentedPicker
              options={themeOptions}
              value={local.theme}
              onChange={(theme) => patchSettings({ theme })}
            />
          </div>
        )}

        {show.density && (
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">{t('settings.appearance.density')}</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                {t('settings.appearance.densityDescription')}
              </div>
            </div>
            <SegmentedPicker
              options={densityOptions}
              value={local.uiDensity ?? 'normal'}
              onChange={(uiDensity) => patchSettings({ uiDensity })}
            />
          </div>
        )}

        {show.language && (
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">{t('settings.appearance.language')}</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                {t('settings.appearance.languageDescription')}
              </div>
            </div>
            <CompactSelect
              options={LANGUAGE_OPTIONS}
              value={local.language ?? 'system'}
              onChange={(language) => patchSettings({ language })}
            />
          </div>
        )}

        {show.editor && (
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">{t('settings.appearance.editor')}</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                {installedEditors
                  ? (() => {
                    const found = EDITOR_OPTIONS.filter((o) => installedEditors[o.value]);
                    return found.length > 0
                      ? t('settings.appearance.editorDetected', { editors: found.map((o) => o.label).join(', ') })
                      : t('settings.appearance.editorNone');
                  })()
                  : t('settings.appearance.editorDetecting')}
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
        )}

        {show.notifications && (
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">{t('settings.appearance.notifications')}</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                {t('settings.appearance.notificationsDescription')}
              </div>
            </div>
            <Toggle checked={local.notificationsEnabled} onChange={() => patchSettings((current) => ({ ...current, notificationsEnabled: !current.notificationsEnabled }))} />
          </div>
        )}

        {show.switchToKanbanOnIssueJob && (
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">{t('settings.appearance.switchToKanbanOnIssueJob')}</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                {t('settings.appearance.switchToKanbanOnIssueJobDescription')}
              </div>
            </div>
            <Toggle checked={local.switchToKanbanOnIssueJob ?? false} onChange={() => patchSettings((current) => ({ ...current, switchToKanbanOnIssueJob: !current.switchToKanbanOnIssueJob }))} />
          </div>
        )}
      </div>
    </div>
  );
}
