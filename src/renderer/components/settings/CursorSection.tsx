import { useState } from 'react';
import type { AppSettings } from '../../types/index';
import { CURSOR_MODEL_CATALOG } from '../../types/index';
import { CompactSelect } from '../CompactSelect';
import { Toggle } from './shared';

interface Props {
  local: AppSettings;
  patchSettings: (updater: Partial<AppSettings> | ((current: AppSettings) => AppSettings)) => void;
}

export function CursorSection({ local, patchSettings }: Props) {
  const cursorModel = local.providerSettings?.cursorModel || 'auto';
  const cursorApiKey = local.providerSettings?.cursorApiKey || '';
  const [showKey, setShowKey] = useState(false);

  return (
    <div className="space-y-6">
      <h3 className="text-sm font-semibold text-content-primary">Cursor AI</h3>

      <div className="space-y-5">
        {/* API Key */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">API Key</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                Used to authenticate with the Cursor CLI (CURSOR_API_KEY).{' '}
                <a
                  href="https://cursor.com/docs/cli/reference/authentication"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent-primary hover:underline"
                >
                  Documentation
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
              placeholder="Enter your Cursor API key"
              className="flex-1 px-2.5 py-1.5 text-[12px] font-mono rounded-md border border-chrome/40 bg-surface-primary text-content-primary placeholder:text-content-tertiary/50 focus:outline-none focus:ring-1 focus:ring-focus-ring/50 focus:border-focus-ring/50"
            />
            <button
              onClick={() => setShowKey(!showKey)}
              className="px-2 py-1.5 rounded-md text-[11px] text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/60 transition-colors"
            >
              {showKey ? 'Hide' : 'Show'}
            </button>
          </div>
        </div>

        {/* Model */}
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[13px] text-content-primary">Model</div>
            <div className="text-[11px] text-content-tertiary mt-0.5">
              Model used for Cursor background agents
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
