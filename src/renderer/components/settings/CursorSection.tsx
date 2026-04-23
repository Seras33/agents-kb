import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AppSettings } from '../../types/index';
import {
  toCursorModelOptions,
  CURSOR_MODELS_REFRESH_DEFAULT_MINUTES,
  CURSOR_MODELS_REFRESH_MIN_MINUTES,
  CURSOR_MODELS_REFRESH_MAX_MINUTES,
} from '../../types/index';
import { CompactSelect } from '../CompactSelect';
import { Toggle, matchesFilter } from './shared';
import { useKanbanStore } from '../../hooks/useKanbanStore';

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
  const refreshMinutes =
    local.providerSettings?.cursorModelsRefreshMinutes ?? CURSOR_MODELS_REFRESH_DEFAULT_MINUTES;
  const [showKey, setShowKey] = useState(false);

  const cursorModels = useKanbanStore((s) => s.cursorModels);
  const cursorModelsFetchedAt = useKanbanStore((s) => s.cursorModelsFetchedAt);
  const cursorModelsError = useKanbanStore((s) => s.cursorModelsError);
  const refreshCursorModels = useKanbanStore((s) => s.refreshCursorModels);
  const showAllCursorModels = local.providerSettings?.showAllCursorModels === true;
  const modelOptions = useMemo(
    () => toCursorModelOptions(cursorModels, cursorModel, { featuredOnly: !showAllCursorModels }),
    [cursorModels, cursorModel, showAllCursorModels],
  );

  const show = {
    apiKey: m('API Key', t('settings.cursor.apiKey'), 'cursor key authentication'),
    model: m('Model', t('settings.cursor.model'), 'cursor model'),
    showAll: m('Show all variants', 'cursor model variants effort tiers'),
    refresh: m('Refresh', 'cursor model list refresh interval'),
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
              options={modelOptions}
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

        {show.showAll && (
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">Show all model variants</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                When off, only canonical models are listed. Turn on to expose every effort tier
                (Low/Medium/High/Extra High/Max) and older generations.
              </div>
            </div>
            <Toggle
              checked={showAllCursorModels}
              onChange={() => patchSettings((current) => ({
                ...current,
                providerSettings: {
                  ...current.providerSettings,
                  showAllCursorModels: !(current.providerSettings?.showAllCursorModels === true),
                },
              }))}
            />
          </div>
        )}

        {show.refresh && (
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">Refresh models every</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                How often to re-run <code>agent --list-models</code>.
                {cursorModelsFetchedAt && (
                  <> Last fetched {new Date(cursorModelsFetchedAt).toLocaleTimeString()}.</>
                )}
                {cursorModelsError && (
                  <span className="text-status-error"> · {cursorModelsError}</span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={CURSOR_MODELS_REFRESH_MIN_MINUTES}
                max={CURSOR_MODELS_REFRESH_MAX_MINUTES}
                value={refreshMinutes}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (!Number.isFinite(n)) return;
                  const clamped = Math.min(
                    CURSOR_MODELS_REFRESH_MAX_MINUTES,
                    Math.max(CURSOR_MODELS_REFRESH_MIN_MINUTES, Math.round(n)),
                  );
                  patchSettings((current) => ({
                    ...current,
                    providerSettings: {
                      ...current.providerSettings,
                      cursorModelsRefreshMinutes: clamped,
                    },
                  }));
                }}
                className="w-16 px-2 py-1 text-[12px] rounded-md border border-chrome/40 bg-surface-primary text-content-primary text-right focus:outline-none focus:ring-1 focus:ring-focus-ring/50"
              />
              <span className="text-[11px] text-content-tertiary">min</span>
              <button
                onClick={() => void refreshCursorModels({ force: true })}
                className="px-2 py-1 rounded-md text-[11px] text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/60 transition-colors"
              >
                Refresh now
              </button>
            </div>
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
