import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckForUpdatesButton } from '../UpdateButton';
import { matchesFilter } from './shared';

interface Props {
  onResetDefaults: () => void;
  filter?: string;
}

export function AboutSection({ onResetDefaults, filter }: Props) {
  const { t } = useTranslation();
  const [appVersion, setAppVersion] = useState<string>('');

  useEffect(() => {
    window.electronAPI.appGetVersion().then(setAppVersion).catch(() => { });
  }, []);

  const m = (...texts: string[]) => matchesFilter(filter, ...texts);

  const show = {
    version: m('Version', t('settings.about.version'), 'installed version'),
    updates: m('Updates', t('settings.about.updates'), 'check new versions github'),
    reset: m('Reset all settings', t('settings.about.resetSettings'), 'defaults reset'),
  };

  if (filter && !Object.values(show).some(Boolean)) return null;

  return (
    <div className="space-y-6">
      <h3 className="text-sm font-semibold text-content-primary">{t('settings.about.title')}</h3>

      <div className="space-y-5">
        {show.version && appVersion && (
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">{t('settings.about.version')}</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                {t('settings.about.versionDescription')}
              </div>
            </div>
            <span className="text-[11px] text-content-secondary font-mono">v{appVersion}</span>
          </div>
        )}

        {show.updates && (
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">{t('settings.about.updates')}</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                {t('settings.about.updatesDescription')}
              </div>
            </div>
            <CheckForUpdatesButton />
          </div>
        )}

        {show.reset && !filter && (
          <>
            <div className="border-t border-chrome-subtle/40" />
            <div>
              <button
                onClick={onResetDefaults}
                className="text-[11px] text-content-tertiary hover:text-content-secondary transition-colors"
              >
                {t('settings.about.resetSettings')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
