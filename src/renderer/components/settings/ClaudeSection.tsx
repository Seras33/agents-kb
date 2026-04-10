import type { AppSettings, ModelOption, EffortOption, ThinkingModeOption } from '../../types/index';
import { PERMISSION_MODE_CATALOG } from '../../types/index';
import { SegmentedPicker } from '../SegmentedPicker';
import { CompactSelect } from '../CompactSelect';
import { Toggle } from './shared';

interface Props {
  local: AppSettings;
  patchSettings: (updater: Partial<AppSettings> | ((current: AppSettings) => AppSettings)) => void;
  availableModels: ModelOption[];
  defaultModelOption: ModelOption | undefined;
  thinkingModeOptions: ThinkingModeOption[];
  effortOptions: EffortOption[];
  normalizedDefaultEffort: string | undefined;
}

export function ClaudeSection({
  local,
  patchSettings,
  availableModels,
  thinkingModeOptions,
  effortOptions,
  normalizedDefaultEffort,
}: Props) {
  return (
    <div className="space-y-6">
      <h3 className="text-sm font-semibold text-content-primary">Claude</h3>

      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[13px] text-content-primary">Default Model</div>
            <div className="text-[11px] text-content-tertiary mt-0.5">
              Model for new jobs unless overridden
            </div>
          </div>
          <CompactSelect
            options={availableModels}
            value={local.defaultModel}
            onChange={(defaultModel) => patchSettings({ defaultModel })}
          />
        </div>

        <div className="rounded-lg border border-chrome-subtle/50 bg-surface-secondary/70 px-3 py-3 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[13px] text-content-primary">Default Thinking</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                Populated from the selected model&apos;s SDK capabilities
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
                <div className="text-[12px] text-content-secondary">Effort</div>
                <div className="text-[11px] text-content-tertiary mt-0.5">
                  Guides depth when thinking is enabled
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
                ? 'Effort is unavailable while thinking is disabled.'
                : 'This model does not expose effort levels in the SDK.'}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between">
          <div>
            <div className="text-[13px] text-content-primary">Always show model/thinking</div>
            <div className="text-[11px] text-content-tertiary mt-0.5">
              Display badges on cards even when using defaults
            </div>
          </div>
          <Toggle checked={local.alwaysShowModelEffort} onChange={() => patchSettings((current) => ({ ...current, alwaysShowModelEffort: !current.alwaysShowModelEffort }))} />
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

        <div className="flex items-center justify-between">
          <div>
            <div className="text-[13px] text-content-primary">Show model/thinking in New Job</div>
            <div className="text-[11px] text-content-tertiary mt-0.5">
              Display model and thinking pickers when creating a job
            </div>
          </div>
          <Toggle checked={local.showModelEffortInNewJob} onChange={() => patchSettings((current) => ({ ...current, showModelEffortInNewJob: !current.showModelEffortInNewJob }))} />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">Permission Mode</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                How Claude handles permissions during sessions
              </div>
            </div>
            <SegmentedPicker
              options={PERMISSION_MODE_CATALOG}
              value={local.permissionMode}
              onChange={(permissionMode) => patchSettings({ permissionMode })}
            />
          </div>
          {(() => {
            const selected = PERMISSION_MODE_CATALOG.find((m) => m.value === local.permissionMode);
            return selected ? (
              <div className="rounded-md bg-chrome-subtle/30 px-3 py-2 text-[11px] text-content-tertiary leading-relaxed">
                <span className="text-content-secondary font-medium">{selected.label}</span> — {selected.description}
              </div>
            ) : null;
          })()}
        </div>
      </div>
    </div>
  );
}
