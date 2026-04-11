import { useTranslation } from 'react-i18next';
import type { AppSettings } from '../../types/index';
import { SegmentedPicker } from '../SegmentedPicker';
import { Toggle, CommitPromptEditor, COMPLETED_JOB_ACTION_OPTION_VALUES, matchesFilter } from './shared';

interface Props {
  local: AppSettings;
  patchSettings: (updater: Partial<AppSettings> | ((current: AppSettings) => AppSettings)) => void;
  filter?: string;
}

export function GitSection({ local, patchSettings, filter }: Props) {
  const { t } = useTranslation();
  const m = (...texts: string[]) => matchesFilter(filter, ...texts);

  const completedJobOptions = COMPLETED_JOB_ACTION_OPTION_VALUES.map((o) => ({ value: o.value, label: t(o.tKey) }));

  const show = {
    completedJobs: m('Completed jobs on commit', t('settings.git.completedJobs'), 'archive delete nothing'),
    autoArchive: m('Auto-archive completed jobs', t('settings.git.autoArchive'), 'archive days automatic'),
    commitPrompt: m('Commit message prompt', t('settings.git.commitPrompt'), 'commit message generate git'),
  };

  if (filter && !Object.values(show).some(Boolean)) return null;

  return (
    <div className="space-y-6">
      <h3 className="text-sm font-semibold text-content-primary">{t('settings.git.title')}</h3>

      <div className="space-y-5">
        {show.completedJobs && (
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">{t('settings.git.completedJobs')}</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                {t('settings.git.completedJobsDescription')}
              </div>
            </div>
            <SegmentedPicker
              options={completedJobOptions}
              value={local.completedJobAction}
              onChange={(completedJobAction) => patchSettings({ completedJobAction })}
            />
          </div>
        )}

        {show.autoArchive && (
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">{t('settings.git.autoArchive')}</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                {t('settings.git.autoArchiveDescription')}
              </div>
            </div>
            <div className="flex items-center gap-2">
              {local.autoArchiveDays != null && (
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={local.autoArchiveDays}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (!isNaN(val) && val >= 1) patchSettings({ autoArchiveDays: val });
                    }}
                    className="w-12 text-xs text-center rounded border border-chrome bg-surface-elevated px-1 py-0.5 text-content-primary focus:outline-none focus:ring-1 focus:ring-focus-ring/40"
                  />
                  <span className="text-[11px] text-content-tertiary">{t('settings.git.days')}</span>
                </div>
              )}
              <Toggle
                checked={local.autoArchiveDays != null}
                onChange={() => patchSettings({ autoArchiveDays: local.autoArchiveDays != null ? null : 7 })}
              />
            </div>
          </div>
        )}

        {show.commitPrompt && (
          <CommitPromptEditor
            value={local.promptConfigs.commit.prompt}
            onChange={(prompt) => {
              patchSettings((current) => ({
                ...current,
                promptConfigs: {
                  ...current.promptConfigs,
                  commit: {
                    ...current.promptConfigs.commit,
                    prompt,
                  },
                },
              }));
            }}
          />
        )}
      </div>
    </div>
  );
}
