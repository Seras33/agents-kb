import { useState, useEffect } from 'react';
import { CheckForUpdatesButton } from '../UpdateButton';

interface Props {
  onResetDefaults: () => void;
}

export function AboutSection({ onResetDefaults }: Props) {
  const [appVersion, setAppVersion] = useState<string>('');

  useEffect(() => {
    window.electronAPI.appGetVersion().then(setAppVersion).catch(() => { });
  }, []);

  return (
    <div className="space-y-6">
      <h3 className="text-sm font-semibold text-content-primary">About</h3>

      <div className="space-y-5">
        {appVersion && (
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] text-content-primary">Version</div>
              <div className="text-[11px] text-content-tertiary mt-0.5">
                Currently installed version
              </div>
            </div>
            <span className="text-[11px] text-content-secondary font-mono">v{appVersion}</span>
          </div>
        )}

        <div className="flex items-center justify-between">
          <div>
            <div className="text-[13px] text-content-primary">Updates</div>
            <div className="text-[11px] text-content-tertiary mt-0.5">
              Check for new versions on GitHub
            </div>
          </div>
          <CheckForUpdatesButton />
        </div>

        <div className="border-t border-chrome-subtle/40" />

        <div>
          <button
            onClick={onResetDefaults}
            className="text-[11px] text-content-tertiary hover:text-content-secondary transition-colors"
          >
            Reset all settings to defaults
          </button>
        </div>
      </div>
    </div>
  );
}
