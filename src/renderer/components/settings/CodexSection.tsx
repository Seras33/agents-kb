import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { AppSettings } from '../../types/index';
import { toCodexModelOptions } from '../../types/index';
import { CompactSelect } from '../CompactSelect';
import { Toggle, matchesFilter } from './shared';

interface Props {
  local: AppSettings;
  patchSettings: (updater: Partial<AppSettings> | ((current: AppSettings) => AppSettings)) => void;
  filter?: string;
}

export function CodexSection({ local, patchSettings, filter }: Props) {
  const { t } = useTranslation();
  const m = (...texts: string[]) => matchesFilter(filter, ...texts);
  const codexModel = local.providerSettings?.codexModel || 'auto';
  const modelOptions = useMemo(() => toCodexModelOptions(codexModel), [codexModel]);

  const show = {
    model: m('Model', t('settings.codex.model'), 'codex model gpt'),
    tokenUsage: m('Show token usage', t('settings.claude.showTokenUsage'), 'codex token counts'),
    contextUsage: m('Show context usage', t('settings.claude.showContextUsage'), 'codex context window'),
  };

  if (filter && !Object.values(show).some(Boolean)) return null;

  return (
    <div className="space-y-6">
      <h3 className="text-sm font-semibold text-content-primary">{t('settings.codex.heading')}</h3>

      <div className="space-y-5">
        {show.model && (
          <div className="space-y-1">
            <div className="text-[13px] text-content-primary">{t('settings.codex.model')}</div>
            <div className="text-[11px] text-content-tertiary mt-0.5 mb-2">
              {t('settings.codex.modelDescription')}{' '}
              <a
                href="https://developers.openai.com/codex/cli/reference"
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent-primary hover:underline"
              >
                {t('settings.cursor.documentation')}
              </a>
            </div>
            <CompactSelect
              options={modelOptions}
              value={codexModel}
              onChange={(value) => {
                patchSettings((current) => ({
                  ...current,
                  providerSettings: {
                    ...current.providerSettings,
                    codexModel: value === 'auto' ? undefined : value,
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
