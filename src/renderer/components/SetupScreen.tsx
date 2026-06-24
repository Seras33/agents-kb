import { useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { PROVIDER_CATALOG } from '../../shared/providers';
import type { ProviderId, ProviderHealthStatus } from '../../shared/providers';
import { LoginTerminal } from './LoginTerminal';

interface SetupScreenProps {
  providerStatuses: Partial<Record<ProviderId, ProviderHealthStatus>>;
  onRetry: () => void;
  loading: boolean;
}

/* ─── Icons ─── */

function TerminalIcon() {
  return (
    <svg width="48" height="48" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="8" width="40" height="32" rx="4" className="stroke-content-tertiary" />
      <path d="M14 20l6 4-6 4" className="stroke-content-primary" />
      <line x1="24" y1="28" x2="34" y2="28" className="stroke-content-tertiary" />
    </svg>
  );
}

function CheckCircle() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
      <circle cx="10" cy="10" r="9" className="stroke-semantic-success" strokeWidth="1.5" />
      <path d="M6.5 10l2.5 2.5 5-5" className="stroke-semantic-success" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function XCircle() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
      <circle cx="10" cy="10" r="9" className="stroke-semantic-error" strokeWidth="1.5" />
      <path d="M7 7l6 6M13 7l-6 6" className="stroke-semantic-error" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function Spinner() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" className="animate-spin">
      <circle cx="10" cy="10" r="8" strokeWidth="2" className="stroke-chrome opacity-30" />
      <path d="M10 2a8 8 0 0 1 8 8" strokeWidth="2" strokeLinecap="round" className="stroke-content-primary" />
    </svg>
  );
}

function ExternalLinkIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="inline-block ml-1 -mt-0.5">
      <path d="M10.5 7.5v3.5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1H6.5" />
      <path d="M8.5 2h3.5v3.5" />
      <path d="M6 8l6-6" />
    </svg>
  );
}

/* ─── Provider helpers ─── */

const setupProviders = PROVIDER_CATALOG.filter((p) => !p.comingSoon);

function isProviderReady(status: ProviderHealthStatus | undefined): boolean {
  if (!status) return false;
  return status.installed && (status.authenticated === true || status.authenticated === null);
}

/* ─── Setup Screen ─── */

export function SetupScreen({ providerStatuses, onRetry, loading }: SetupScreenProps) {
  const { t } = useTranslation();
  const [selectedProvider, setSelectedProvider] = useState<ProviderId | null>(null);
  const [showLoginTerminal, setShowLoginTerminal] = useState(false);
  const [cursorApiKey, setCursorApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [savingKey, setSavingKey] = useState(false);

  const handleLoginComplete = useCallback(() => {
    setShowLoginTerminal(false);
    onRetry();
  }, [onRetry]);

  const handleSaveCursorKey = useCallback(async () => {
    if (!cursorApiKey.trim()) return;
    setSavingKey(true);
    try {
      const settings = await window.electronAPI.settingsGet();
      await window.electronAPI.settingsUpdate({
        ...settings,
        providerSettings: {
          ...settings.providerSettings,
          cursorApiKey: cursorApiKey.trim(),
          defaultProvider: 'cursor',
        },
      });
      onRetry();
    } catch {
      // retry will re-check
      onRetry();
    } finally {
      setSavingKey(false);
    }
  }, [cursorApiKey, onRetry]);

  // Provider selection view
  if (!selectedProvider) {
    return (
      <div className="flex h-full items-center justify-center bg-surface-primary">
        <div
          className="fixed top-0 left-0 right-0 h-12"
          style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
        />

        <div className="w-full max-w-lg px-6">
          <div className="flex flex-col items-center text-center">
            <div className="mb-6">
              <TerminalIcon />
            </div>

            <h1 className="text-xl font-semibold text-content-primary mb-2">
              {t('setup.title')}
            </h1>
            <p className="text-sm text-content-secondary mb-8 leading-relaxed max-w-sm">
              {t('setup.description')}
            </p>

            {/* Provider cards */}
            <div className="w-full space-y-3 mb-6">
              {setupProviders.map((def) => {
                const status = providerStatuses[def.id];
                const ready = isProviderReady(status);

                return (
                  <button
                    key={def.id}
                    onClick={() => {
                      if (ready) {
                        // Already configured — just retry to enter the app
                        onRetry();
                      } else {
                        setSelectedProvider(def.id);
                      }
                    }}
                    className={`w-full flex items-center gap-4 p-4 rounded-lg border transition-colors text-left ${
                      ready
                        ? 'border-semantic-success/30 bg-semantic-success/5 cursor-pointer'
                        : 'border-chrome bg-surface-elevated hover:border-chrome-focus hover:bg-surface-tertiary/30'
                    }`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-content-primary">{def.name}</span>
                        {ready && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-semantic-success/15 text-semantic-success font-medium">
                            {t('setup.ready')}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-content-tertiary mt-0.5">{def.description}</p>
                    </div>
                    <div className="shrink-0">
                      {ready ? (
                        <CheckCircle />
                      ) : (
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="text-content-tertiary">
                          <path d="M6 3l5 5-5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Retry button */}
            <button
              onClick={onRetry}
              disabled={loading}
              className="px-5 py-2 rounded-md border border-chrome text-sm font-medium text-content-secondary hover:text-content-primary hover:border-chrome-focus disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? t('setup.checking') : t('common.retry')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Provider-specific setup views
  const providerDef = PROVIDER_CATALOG.find((p) => p.id === selectedProvider)!;
  const status = providerStatuses[selectedProvider];

  return (
    <div className="flex h-full items-center justify-center bg-surface-primary">
      <div
        className="fixed top-0 left-0 right-0 h-12"
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      />

      <div className="w-full max-w-md px-6">
        <div className="flex flex-col items-center text-center">
          {/* Back button */}
          <button
            onClick={() => {
              setSelectedProvider(null);
              setShowLoginTerminal(false);
            }}
            className="self-start mb-4 flex items-center gap-1 text-xs text-content-tertiary hover:text-content-secondary transition-colors"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M8.5 3L4 7l4.5 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {t('setup.backToProviders')}
          </button>

          <div className="mb-6">
            <TerminalIcon />
          </div>

          <h1 className="text-xl font-semibold text-content-primary mb-2">
            {t('setup.configureProvider', { provider: providerDef.name })}
          </h1>

          {/* Status checklist */}
          <div className="w-full rounded-lg border border-chrome bg-surface-elevated p-4 mb-6">
            <div className="flex items-center gap-3 py-2">
              {loading ? <Spinner /> : status?.installed ? <CheckCircle /> : <XCircle />}
              <span className={`text-sm ${status?.installed ? 'text-content-secondary' : 'text-content-primary font-medium'}`}>
                {t('setup.cliInstalled')}
              </span>
              {status?.version && (
                <span className="ml-auto text-xs text-content-tertiary font-mono">
                  {status.version}
                </span>
              )}
            </div>
            {providerDef.authType !== 'app-internal' && (
              <>
                <div className="border-t border-chrome-subtle my-1" />
                <div className="flex items-center gap-3 py-2">
                  {loading ? <Spinner /> : status?.authenticated ? <CheckCircle /> : <XCircle />}
                  <span className={`text-sm ${status?.authenticated ? 'text-content-secondary' : 'text-content-primary font-medium'}`}>
                    {t('setup.loggedIn')}
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Install section — shown when CLI not installed */}
          {!status?.installed && (
            <div className="w-full rounded-lg border border-chrome-subtle bg-surface-secondary p-4 mb-6 text-left">
              <p className="text-sm font-medium text-content-primary mb-2">
                {t('setup.installProvider', { provider: providerDef.name })}
              </p>
              <p className="text-xs text-content-secondary mb-3 leading-relaxed">
                {t('setup.installProviderDescription', { provider: providerDef.name })}
              </p>
              <a
                href={providerDef.docsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center text-xs font-medium text-interactive-link hover:text-interactive-link-hover transition-colors"
                onClick={(e) => {
                  e.preventDefault();
                  window.electronAPI.shellOpenExternal(providerDef.docsUrl);
                }}
              >
                {t('setup.quickstart')}
                <ExternalLinkIcon />
              </a>
            </div>
          )}

          {/* Auth section — Claude / Antigravity: interactive login */}
          {(selectedProvider === 'claude' || selectedProvider === 'antigravity') && status?.installed && !status?.authenticated && (
            <>
              {!showLoginTerminal && (
                <div className="w-full mb-6">
                  <button
                    onClick={() => setShowLoginTerminal(true)}
                    className="w-full px-5 py-2.5 rounded-md bg-btn-primary text-content-inverted text-sm font-medium hover:bg-btn-primary-hover transition-colors"
                  >
                    {t('setup.loginTitle')}
                  </button>
                </div>
              )}
              {showLoginTerminal && (
                <div className="w-full mb-6">
                  <LoginTerminal provider={selectedProvider} onComplete={handleLoginComplete} />
                </div>
              )}
            </>
          )}

          {/* Auth section — Cursor: API key input */}
          {selectedProvider === 'cursor' && status?.installed && !status?.authenticated && (
            <div className="w-full rounded-lg border border-chrome-subtle bg-surface-secondary p-4 mb-6 text-left">
              <p className="text-sm font-medium text-content-primary mb-2">
                {t('setup.cursorApiKeyTitle')}
              </p>
              <p className="text-xs text-content-secondary mb-3 leading-relaxed">
                {t('setup.cursorApiKeyDescription')}
              </p>
              <div className="flex items-center gap-2 mb-3">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={cursorApiKey}
                  onChange={(e) => setCursorApiKey(e.target.value)}
                  placeholder="CURSOR_API_KEY"
                  className="flex-1 px-2.5 py-1.5 text-[12px] font-mono rounded-md border border-chrome/40 bg-surface-primary text-content-primary placeholder:text-content-tertiary/50 focus:outline-none focus:ring-1 focus:ring-focus-ring/50 focus:border-focus-ring/50"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveCursorKey();
                  }}
                />
                <button
                  onClick={() => setShowKey(!showKey)}
                  className="px-2 py-1.5 rounded-md text-[11px] text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/60 transition-colors"
                >
                  {showKey ? t('settings.cursor.hide') : t('settings.cursor.show')}
                </button>
              </div>
              <button
                onClick={handleSaveCursorKey}
                disabled={!cursorApiKey.trim() || savingKey}
                className="w-full px-5 py-2 rounded-md bg-btn-primary text-content-inverted text-sm font-medium hover:bg-btn-primary-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {savingKey ? t('setup.checking') : t('setup.saveAndContinue')}
              </button>
            </div>
          )}

          {/* Retry button */}
          <button
            onClick={onRetry}
            disabled={loading}
            className="px-5 py-2 rounded-md border border-chrome text-sm font-medium text-content-secondary hover:text-content-primary hover:border-chrome-focus disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? t('setup.checking') : t('common.retry')}
          </button>
        </div>
      </div>
    </div>
  );
}
