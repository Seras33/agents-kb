import type { AppSettings } from '../../types/index';
import { Toggle } from './shared';

interface Props {
  local: AppSettings;
  patchSettings: (updater: Partial<AppSettings> | ((current: AppSettings) => AppSettings)) => void;
}

export function CodexSection({ local, patchSettings }: Props) {
  return (
    <div className="space-y-6">
      <h3 className="text-sm font-semibold text-content-primary">OpenAI Codex</h3>

      <div className="space-y-5">
        <div className="rounded-md bg-surface-tertiary/40 px-3 py-2 text-[11px] leading-relaxed text-content-tertiary">
          OpenAI Codex settings will be available as integration progresses.
          Model selection and API configuration will appear here.
        </div>

        <div className="flex items-center justify-between">
          <div>
            <div className="text-[13px] text-content-primary">Show token usage</div>
            <div className="text-[11px] text-content-tertiary mt-0.5">
              Display token counts per phase in job details
            </div>
          </div>
          <Toggle checked={local.showTokenUsage} onChange={() => patchSettings((current) => ({ ...current, showTokenUsage: !current.showTokenUsage }))} />
        </div>

        <div className="flex items-center justify-between">
          <div>
            <div className="text-[13px] text-content-primary">Show context usage</div>
            <div className="text-[11px] text-content-tertiary mt-0.5">
              Display context window fill bar in job details
            </div>
          </div>
          <Toggle checked={local.showContextUsage} onChange={() => patchSettings((current) => ({ ...current, showContextUsage: !current.showContextUsage }))} />
        </div>
      </div>
    </div>
  );
}
