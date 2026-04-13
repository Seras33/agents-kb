import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AppSettings } from '../../types/index';
import { CURSOR_MODEL_CATALOG } from '../../types/index';
import { CompactSelect } from '../CompactSelect';
import { Toggle, matchesFilter } from './shared';

interface Props {
  local: AppSettings;
  patchSettings: (updater: Partial<AppSettings> | ((current: AppSettings) => AppSettings)) => void;
  filter?: string;
}

export function CursorSection({ local, patchSettings, filter }: Props) {
  const { t } = useTranslation();
  const m = (...texts: string[]) => matchesFilter(filter, ...texts);
  const cursorModel = local.providerSettings?.cursorModel || 'auto';
  const cursorApiKey = local.providerSettings?.cursorApiKey || '';
  const [showKey, setShowKey] = useState(false);

  const show = {
    apiKey: m('API Key', t('settings.cursor.apiKey'), 'cursor key authentication'),
    model: m('Model', t('settings.cursor.model'), 'cursor model'),
    tokenUsage: m('Show token usage', t('settings.claude.showTokenUsage'), 'token counts'),
    contextUsage: m('Show context usage', t('settings.claude.showContextUsage'), 'context window'),
  };

  if (filter && !Object.values(show).some(Boolean)) return null;

  return (
    <div className="space-y-6">
      <h3 className="text-sm font-semibold text-content-primary">{t('settings.cursor.heading')}</h3>

      <div className="space-y-5">
        {/* API Key */}
        {show.apiKey && (
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[13px] text-content-primary">{t('settings.cursor.apiKey')}</div>
                <div className="text-[11px] text-content-tertiary mt-0.5">
                  {t('settings.cursor.apiKeyDescription')}{' '}
                  <a
                    href="https://cursor.com/docs/cli/reference/authentication"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-accent-primary hover:underline"
                  >
                    {t('settings.cursor.documentation')}
                  </a>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type={showKey ? 'text' : 'password'}
                value={cursorApiKey}
                onChange={(e) => {
                  const value = e.target.value;
                  patchSettings((current) => ({
                    ...current,
                    providerSettings: {
                      ...current.providerSettings,
                      cursorApiKey: value || undefined,
                    },
                  }));
                }}
                placeholder={t('settings.cursor.placeholderApiKey')}
                className="flex-1 px-2.5 py-1.5 text-[12px] font-mono rounded-md border border-chrome/40 bg-surface-primary text-content-primary placeholder:text-content-tertiary/50 focus:outline-none focus:ring-1 focus:ring-focus-ring/50 focus:border-focus-ring/50"
              />
              <button
                onClick={() => setShowKey(!showKey)}
                className="px-2 py-1.5 rounded-md text-[11px] text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/60 transition-colors"
              >
                {showKey ? t('settings.cursor.hide') : t('settings.cursor.show')}
              </button>
            </div>
          </div>
        )}

        {/* Model */}
        {show.model && (
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">{t('settings.cursor.model')}</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                {t('settings.cursor.modelDescription')}
              </div>
            </div>
            <CompactSelect
              options={CURSOR_MODEL_CATALOG.map((m) => ({ value: m.value, label: m.label, description: m.description }))}
              value={cursorModel}
              onChange={(value) => {
                patchSettings((current) => ({
                  ...current,
                  providerSettings: {
                    ...current.providerSettings,
                    cursorModel: value === 'auto' ? undefined : value,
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
