import { useTranslation } from 'react-i18next';
import type { AppSettings } from '../../types/index';
import { Toggle } from './shared';

interface Props {
  local: AppSettings;
  patchSettings: (updater: Partial<AppSettings> | ((current: AppSettings) => AppSettings)) => void;
}

export function CodexSection({ local, patchSettings }: Props) {
  const { t } = useTranslation();

  return (
    <div className="space-y-6">
      <h3 className="text-sm font-semibold text-content-primary">{t('settings.codex.heading')}</h3>

      <div className="space-y-5">
        <div className="rounded-md bg-surface-tertiary/40 px-3 py-2 text-[11px] leading-relaxed text-content-tertiary">
          {t('settings.codex.placeholder')}
        </div>

        <div className="flex items-center justify-between">
          <div>
            <div className="text-[13px] text-content-primary">{t('settings.claude.showTokenUsage')}</div>
            <div className="text-[11px] text-content-tertiary mt-0.5">
              {t('settings.claude.showTokenUsageDescription')}
            </div>
          </div>
          <Toggle checked={local.showTokenUsage} onChange={() => patchSettings((current) => ({ ...current, showTokenUsage: !current.showTokenUsage }))} />
        </div>

        <div className="flex items-center justify-between">
          <div>
            <div className="text-[13px] text-content-primary">{t('settings.claude.showContextUsage')}</div>
            <div className="text-[11px] text-content-tertiary mt-0.5">
              {t('settings.claude.showContextUsageDescription')}
            </div>
          </div>
          <Toggle checked={local.showContextUsage} onChange={() => patchSettings((current) => ({ ...current, showContextUsage: !current.showContextUsage }))} />
        </div>
      </div>
    </div>
  );
}
