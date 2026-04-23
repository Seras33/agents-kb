import { useTranslation } from 'react-i18next';
import type { AppSettings, ModelOption, EffortOption, ThinkingModeOption } from '../../types/index';
import { PERMISSION_MODE_CATALOG } from '../../types/index';
import { SegmentedPicker } from '../SegmentedPicker';
import { CompactSelect } from '../CompactSelect';
import { Toggle, matchesFilter } from './shared';

interface Props {
  local: AppSettings;
  patchSettings: (updater: Partial<AppSettings> | ((current: AppSettings) => AppSettings)) => void;
  availableModels: ModelOption[];
  defaultModelOption: ModelOption | undefined;
  thinkingModeOptions: ThinkingModeOption[];
  effortOptions: EffortOption[];
  normalizedDefaultEffort: string | undefined;
  filter?: string;
}

export function ClaudeSection({
  local,
  patchSettings,
  availableModels,
  thinkingModeOptions,
  effortOptions,
  normalizedDefaultEffort,
  filter,
}: Props) {
  const { t } = useTranslation();
  const m = (...texts: string[]) => matchesFilter(filter, ...texts);

  const permissionLabelKey: Record<string, string> = {
    auto: 'settings.claude.permissionAuto',
    bypassPermissions: 'settings.claude.permissionSkipAll',
    default: 'settings.claude.permissionDefault',
  };
  const permissionDescriptionKey: Record<string, string> = {
    auto: 'settings.claude.permissionAutoDescription',
    bypassPermissions: 'settings.claude.permissionSkipAllDescription',
    default: 'settings.claude.permissionDefaultDescription',
  };
  const permissionOptions = PERMISSION_MODE_CATALOG.map((o) => ({
    ...o,
    label: t(permissionLabelKey[o.value] ?? 'settings.claude.permissionDefault'),
    description: t(permissionDescriptionKey[o.value] ?? 'settings.claude.permissionDefaultDescription'),
  }));

  const show = {
    model: m('Default Model', t('settings.claude.defaultModel'), 'model opus sonnet haiku'),
    thinking: m('Default Thinking', t('settings.claude.defaultThinking'), 'thinking effort adaptive depth'),
    alwaysShow: m('Always show model/thinking', t('settings.claude.alwaysShowModel'), 'badges cards display'),
    tokenUsage: m('Show token usage', t('settings.claude.showTokenUsage'), 'token counts phase'),
    contextUsage: m('Show context usage', t('settings.claude.showContextUsage'), 'context window fill bar'),
    modelInNewJob: m('Show model/thinking in New Job', t('settings.claude.showModelInNewJob'), 'model thinking pickers job creation'),
    permission: m('Permission Mode', t('settings.claude.permissionMode'), 'permission bypass skip dangerously'),
    caveman: m('Caveman Mode', t('settings.claude.cavemanMode'), 'caveman terse concise tokens'),
  };

  if (filter && !Object.values(show).some(Boolean)) return null;

  return (
    <div className="space-y-6">
      <h3 className="text-sm font-semibold text-content-primary">{t('settings.claude.title')}</h3>

      <div className="space-y-5">
        {show.model && (
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">{t('settings.claude.defaultModel')}</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                {t('settings.claude.defaultModelDescription')}
              </div>
            </div>
            <CompactSelect
              options={availableModels}
              value={local.defaultModel}
              onChange={(defaultModel) => patchSettings({ defaultModel })}
            />
          </div>
        )}

        {show.thinking && (
          <div className="rounded-lg border border-chrome-subtle/50 bg-surface-secondary/70 px-3 py-3 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[13px] text-content-primary">{t('settings.claude.defaultThinking')}</div>
                <div className="text-[11px] text-content-tertiary mt-0.5">
                  {t('settings.claude.defaultThinkingDescription')}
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
                  <div className="text-[12px] text-content-secondary">{t('settings.claude.effort')}</div>
                  <div className="text-[11px] text-content-tertiary mt-0.5">
                    {t('settings.claude.effortDescription')}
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
                  ? t('settings.claude.effortDisabledThinking')
                  : t('settings.claude.effortNoSdk')}
              </div>
            )}
          </div>
        )}

        {show.alwaysShow && (
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">{t('settings.claude.alwaysShowModel')}</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                {t('settings.claude.alwaysShowModelDescription')}
              </div>
            </div>
            <Toggle checked={local.alwaysShowModelEffort} onChange={() => patchSettings((current) => ({ ...current, alwaysShowModelEffort: !current.alwaysShowModelEffort }))} />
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

        {show.modelInNewJob && (
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">{t('settings.claude.showModelInNewJob')}</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                {t('settings.claude.showModelInNewJobDescription')}
              </div>
            </div>
            <Toggle checked={local.showModelEffortInNewJob} onChange={() => patchSettings((current) => ({ ...current, showModelEffortInNewJob: !current.showModelEffortInNewJob }))} />
          </div>
        )}

        {show.permission && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[13px] text-content-primary">{t('settings.claude.permissionMode')}</div>
                <div className="text-[11px] text-content-tertiary mt-0.5">
                  {t('settings.claude.permissionModeDescription')}
                </div>
              </div>
              <SegmentedPicker
                options={permissionOptions}
                value={local.permissionMode}
                onChange={(permissionMode) => patchSettings({ permissionMode })}
              />
            </div>
            {(() => {
              const selected = permissionOptions.find((m) => m.value === local.permissionMode);
              return selected ? (
                <div className="rounded-md bg-chrome-subtle/30 px-3 py-2 text-[11px] text-content-tertiary leading-relaxed">
                  <span className="text-content-secondary font-medium">{selected.label}</span> — {selected.description}
                </div>
              ) : null;
            })()}
          </div>
        )}

        {show.caveman && (
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary flex items-center gap-2">
                {t('settings.claude.cavemanMode')}
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-accent-primary/20 text-accent-primary border border-accent-primary/30">
                  {t('settings.claude.cavemanModeShort')}
                </span>
              </div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                {t('settings.claude.cavemanModeDescription')}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
