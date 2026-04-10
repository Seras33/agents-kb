import type { AppSettings } from '../../types/index';
import { SegmentedPicker } from '../SegmentedPicker';
import { Toggle, CommitPromptEditor, COMPLETED_JOB_ACTION_OPTIONS } from './shared';

interface Props {
  local: AppSettings;
  patchSettings: (updater: Partial<AppSettings> | ((current: AppSettings) => AppSettings)) => void;
}

export function GitSection({ local, patchSettings }: Props) {
  return (
    <div className="space-y-6">
      <h3 className="text-sm font-semibold text-content-primary">Git</h3>

      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[13px] text-content-primary">Completed jobs on commit</div>
            <div className="text-[11px] text-content-tertiary mt-0.5">
              What to do with completed jobs after committing
            </div>
          </div>
          <SegmentedPicker
            options={COMPLETED_JOB_ACTION_OPTIONS}
            value={local.completedJobAction}
            onChange={(completedJobAction) => patchSettings({ completedJobAction })}
          />
        </div>

        <div className="flex items-center justify-between">
          <div>
            <div className="text-[13px] text-content-primary">Auto-archive completed jobs</div>
            <div className="text-[11px] text-content-tertiary mt-0.5">
              Automatically archive jobs after a number of days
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
                <span className="text-[11px] text-content-tertiary">days</span>
              </div>
            )}
            <Toggle
              checked={local.autoArchiveDays != null}
              onChange={() => patchSettings({ autoArchiveDays: local.autoArchiveDays != null ? null : 7 })}
            />
          </div>
        </div>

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
      </div>
    </div>
  );
}
