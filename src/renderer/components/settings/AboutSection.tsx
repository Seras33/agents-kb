import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckForUpdatesButton } from '../UpdateButton';
import { matchesFilter } from './shared';

interface Props {
  onResetDefaults: () => void;
  onSettingsImported?: (settings: import('../../types/index').AppSettings) => void;
  filter?: string;
}

export function AboutSection({ onResetDefaults, onSettingsImported, filter }: Props) {
  const { t } = useTranslation();
  const [appVersion, setAppVersion] = useState<string>('');

  useEffect(() => {
    window.electronAPI.appGetVersion().then(setAppVersion).catch(() => { });
  }, []);

  const m = (...texts: string[]) => matchesFilter(filter, ...texts);

  const show = {
    version: m('Version', t('settings.about.version'), 'installed version'),
    maintainers: m(
      'Maintainer',
      'Seras33',
      'SignorCrypto',
      'founder',
      'github',
      t('settings.about.maintainersLabel'),
      t('settings.about.maintainersSignorCryptoRole'),
      t('settings.about.maintainersSeras33Role'),
    ),
    updates: m('Updates', t('settings.about.updates'), 'check new versions github'),
    exportImport: m('Export', 'Import', t('settings.about.exportSettings'), t('settings.about.importSettings'), 'backup restore'),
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

        {show.maintainers && (
          <div>
            <div className="text-[13px] text-content-primary">{t('settings.about.maintainersLabel')}</div>
            <div className="mt-0.5 space-y-1 text-[11px] text-content-tertiary">
              <div>
                <a
                  href="https://github.com/SignorCrypto"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-content-secondary hover:text-content-primary underline-offset-2 hover:underline"
                >
                  SignorCrypto
                </a>
                <span className="text-content-tertiary"> — {t('settings.about.maintainersSignorCryptoRole')}</span>
              </div>
              <div>
                <a
                  href="https://github.com/Seras33"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-content-secondary hover:text-content-primary underline-offset-2 hover:underline"
                >
                  Seras33
                </a>
                <span className="text-content-tertiary"> — {t('settings.about.maintainersSeras33Role')}</span>
              </div>
            </div>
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

        {show.exportImport && (
          <>
            <div className="border-t border-chrome-subtle/40" />
            <div>
              <div className="text-[13px] text-content-primary">{t('settings.about.settingsBackup')}</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                {t('settings.about.settingsBackupDescription')}
              </div>
              <div className="flex items-center gap-3 mt-2">
                <button
                  onClick={() => window.electronAPI.settingsExport()}
                  className="text-[11px] text-content-secondary hover:text-content-primary transition-colors"
                >
                  {t('settings.about.exportSettings')}
                </button>
                <span className="text-content-tertiary/40">|</span>
                <button
                  onClick={async () => {
                    const imported = await window.electronAPI.settingsImport();
                    if (imported) onSettingsImported?.(imported);
                  }}
                  className="text-[11px] text-content-secondary hover:text-content-primary transition-colors"
                >
                  {t('settings.about.importSettings')}
                </button>
              </div>
            </div>
          </>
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
