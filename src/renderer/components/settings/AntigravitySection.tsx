import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { AppSettings } from '../../types/index';
import { toAntigravityModelOptions } from '../../types/index';
import { CompactSelect } from '../CompactSelect';
import { Toggle, matchesFilter } from './shared';

interface Props {
  local: AppSettings;
  patchSettings: (updater: Partial<AppSettings> | ((current: AppSettings) => AppSettings)) => void;
  filter?: string;
}

export function AntigravitySection({ local, patchSettings, filter }: Props) {
  const { t } = useTranslation();
  const m = (...texts: string[]) => matchesFilter(filter, ...texts);
  const antigravityModel = local.providerSettings?.antigravityModel || 'auto';
  const modelOptions = useMemo(() => toAntigravityModelOptions(antigravityModel), [antigravityModel]);

  const show = {
    model: m('Model', t('settings.antigravity.model'), 'antigravity gemini model'),
    tokenUsage: m('Show token usage', t('settings.claude.showTokenUsage'), 'antigravity token counts'),
    contextUsage: m('Show context usage', t('settings.claude.showContextUsage'), 'antigravity context window'),
  };

  if (filter && !Object.values(show).some(Boolean)) return null;

  return (
    <div className="space-y-6">
      <h3 className="text-sm font-semibold text-content-primary">{t('settings.antigravity.heading')}</h3>

      <div className="space-y-5">
        {show.model && (
          <div className="space-y-1">
            <div className="text-[13px] text-content-primary">{t('settings.antigravity.model')}</div>
            <div className="text-[11px] text-content-tertiary mt-0.5 mb-2">
              {t('settings.antigravity.modelDescription')}{' '}
              <a
                href="https://antigravity.google/docs/cli-overview"
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent-primary hover:underline"
              >
                {t('settings.cursor.documentation')}
              </a>
            </div>
            <CompactSelect
              options={modelOptions}
              value={antigravityModel}
              onChange={(value) => {
                patchSettings((current) => ({
                  ...current,
                  providerSettings: {
                    ...current.providerSettings,
                    antigravityModel: value === 'auto' ? undefined : value,
                  },
                }));
              }}
            />
          </div>
        )}

        {show.tokenUsage && (
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">{t('settings.claude.showTokenUsage')}</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                {t('settings.claude.showTokenUsageDescription')}
              </div>
            </div>
            <Toggle checked={local.showTokenUsage} onChange={() => patchSettings((current) => ({ ...current, showTokenUsage: !current.showTokenUsage }))} />
          </div>
        )}

        {show.contextUsage && (
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">{t('settings.claude.showContextUsage')}</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                {t('settings.claude.showContextUsageDescription')}
              </div>
            </div>
            <Toggle checked={local.showContextUsage} onChange={() => patchSettings((current) => ({ ...current, showContextUsage: !current.showContextUsage }))} />
          </div>
        )}
      </div>
    </div>
  );
}
