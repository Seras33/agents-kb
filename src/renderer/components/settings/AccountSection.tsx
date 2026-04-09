import { useState, useEffect } from 'react';
import type { AccountInfo } from '../../types/index';

export function AccountSection() {
  const [accountInfo, setAccountInfo] = useState<AccountInfo | null>(null);

  useEffect(() => {
    window.electronAPI.accountInfo().then((info) => { if (info) setAccountInfo(info); }).catch(() => { });
    const unsub = window.electronAPI.onAccountUpdated(setAccountInfo);
    return unsub;
  }, []);

  if (!accountInfo) {
    return (
      <div className="text-[13px] text-content-tertiary">
        Loading account information...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-semibold text-content-primary mb-4">Account</h3>
        <div className="rounded-lg border border-chrome/40 bg-surface-secondary/50 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[12px] text-content-tertiary">Email</span>
            <span className="text-[13px] text-content-primary">{accountInfo.email || 'Unknown'}</span>
          </div>
          {accountInfo.organization && (
            <div className="flex items-center justify-between">
              <span className="text-[12px] text-content-tertiary">Organization</span>
              <span className="text-[13px] text-content-primary">{accountInfo.organization}</span>
            </div>
          )}
          {accountInfo.subscriptionType && (
            <div className="flex items-center justify-between">
              <span className="text-[12px] text-content-tertiary">Subscription</span>
              <span className="text-[13px] text-content-primary">{accountInfo.subscriptionType}</span>
            </div>
          )}
          {accountInfo.tokenSource && (
            <div className="flex items-center justify-between">
              <span className="text-[12px] text-content-tertiary">Token Source</span>
              <span className="text-[10px] font-medium text-content-tertiary bg-surface-tertiary/50 rounded-full px-2 py-0.5 leading-none">
                {accountInfo.tokenSource}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
