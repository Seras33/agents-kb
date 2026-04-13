import { useState, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useKanbanStore } from '../../hooks/useKanbanStore';
import { LoginTerminal } from '../LoginTerminal';
import { CompactSelect } from '../CompactSelect';
import type { ProviderDefinition, ProviderHealthStatus, AppSettings } from '../../types/index';
import { PROVIDER_CATALOG } from '../../types/index';
import type { ProviderId } from '../../types/index';
import { matchesFilter } from './shared';

/* ─── Icons ─── */

function CheckCircle() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <circle cx="10" cy="10" r="9" className="stroke-semantic-success" strokeWidth="1.5" />
      <path d="M6.5 10l2.5 2.5 5-5" className="stroke-semantic-success" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function XCircle() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <circle cx="10" cy="10" r="9" className="stroke-semantic-error" strokeWidth="1.5" />
      <path d="M7 7l6 6M13 7l-6 6" className="stroke-semantic-error" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function MinusCircle() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <circle cx="10" cy="10" r="9" className="stroke-content-tertiary" strokeWidth="1.5" />
      <path d="M6 10h8" className="stroke-content-tertiary" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function RefreshIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 4v6h6" />
      <path d="M23 20v-6h-6" />
      <path d="M20.49 9A9 9 0 005.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 013.51 15" />
    </svg>
  );
}

function ExternalLinkIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="inline-block ml-1 -mt-0.5">
      <path d="M10.5 7.5v3.5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1H6.5" />
      <path d="M8.5 2h3.5v3.5" />
      <path d="M6 8l6-6" />
    </svg>
  );
}

/* ─── Provider Card ─── */

interface ProviderCardProps {
  provider: ProviderDefinition;
  status: ProviderHealthStatus | undefined;
  settings: AppSettings;
  patchSettings: (updater: Partial<AppSettings> | ((current: AppSettings) => AppSettings)) => void;
  onRefresh: () => void;
}

function ProviderCard({ provider, status, settings, patchSettings, onRefresh }: ProviderCardProps) {
  const { t } = useTranslation();
  const [showLogin, setShowLogin] = useState(false);

  const customPath = settings.providerSettings?.customPaths?.[provider.id] || '';

  const handlePathChange = useCallback((newPath: string) => {
    patchSettings((current) => {
      const currentPaths = current.providerSettings?.customPaths || {};
      const updatedPaths = { ...currentPaths };
      if (newPath.trim()) {
        updatedPaths[provider.id] = newPath.trim();
      } else {
        delete updatedPaths[provider.id];
      }
      return {
        ...current,
        providerSettings: {
          ...current.providerSettings,
          customPaths: updatedPaths,
        },
      };
    });
  }, [provider.id, patchSettings]);

  const handleLoginComplete = useCallback(() => {
    setShowLogin(false);
    onRefresh();
  }, [onRefresh]);

  const isLoading = status === undefined;

  return (
    <div className="rounded-lg border border-chrome/40 bg-surface-secondary/50 p-4 space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-semibold text-content-primary">{provider.name}</span>
            {provider.required && (
              <span className="text-[9px] font-medium uppercase tracking-wider text-content-tertiary bg-surface-tertiary/60 rounded px-1.5 py-0.5">
                {t('settings.providers.required')}
              </span>
            )}
            {provider.comingSoon && (
              <span className="text-[9px] font-medium uppercase tracking-wider text-interactive-link bg-interactive-link/10 rounded px-1.5 py-0.5">
                {t('settings.providers.comingSoon')}
              </span>
            )}
          </div>
          <div className="text-[11px] text-content-tertiary mt-0.5">{provider.description}</div>
        </div>
      </div>

      {/* Coming soon — skip status & actions */}
      {provider.comingSoon && (
        <div className="rounded-md bg-surface-tertiary/40 px-3 py-2 text-[11px] leading-relaxed text-content-tertiary">
          {t('settings.providers.comingSoonDescription', { name: provider.name })}
        </div>
      )}

      {/* Status, config & actions — hidden for coming-soon providers */}
      {!provider.comingSoon && (
        <>
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              {isLoading ? (
                <span className="w-4 h-4 flex items-center justify-center">
                  <span className="w-3 h-3 border border-content-tertiary/40 border-t-content-primary rounded-full animate-spin" />
                </span>
              ) : status.installed ? (
                <CheckCircle />
              ) : (
                <XCircle />
              )}
              <span className="text-[12px] text-content-secondary">
                {isLoading
                  ? t('settings.providers.checking')
                  : status.installed
                    ? t('settings.providers.cliInstalled')
                    : t('settings.providers.cliNotFound')}
              </span>
              {status?.version && (
                <span className="ml-auto text-[10px] text-content-tertiary font-mono">
                  {status.version}
                </span>
              )}
            </div>

            {/* Auth status — only show when relevant */}
            {provider.authType !== 'app-internal' && (
              <div className="flex items-center gap-2">
                {isLoading ? (
                  <span className="w-4 h-4 flex items-center justify-center">
                    <span className="w-3 h-3 border border-content-tertiary/40 border-t-content-primary rounded-full animate-spin" />
                  </span>
                ) : status?.authenticated === null ? (
                  <MinusCircle />
                ) : status?.authenticated ? (
                  <CheckCircle />
                ) : (
                  <XCircle />
                )}
                <span className="text-[12px] text-content-secondary">
                  {isLoading
                    ? t('settings.providers.checking')
                    : status?.authenticated === null
                      ? t('settings.providers.authManagedExternally')
                      : status?.authenticated
                        ? t('settings.providers.authenticated')
                        : provider.authType === 'api-key'
                          ? t('settings.providers.apiKeyNotConfigured')
                          : t('settings.providers.notLoggedIn')}
                </span>
              </div>
            )}
          </div>

          {/* Custom path (for providers that support it — currently cursor and codex) */}
          {!provider.required && (
            <div className="space-y-1">
              <label className="text-[11px] text-content-tertiary">
                {t('settings.providers.customCliPath')} <span className="text-content-tertiary/60">{t('settings.providers.optional')}</span>
              </label>
              <input
                type="text"
                value={customPath}
                onChange={(e) => handlePathChange(e.target.value)}
                placeholder={t('settings.providers.pathPlaceholder', { path: `/usr/local/bin/${provider.cliCommand}` })}
                className="w-full px-2.5 py-1.5 text-[12px] font-mono rounded-md border border-chrome/40 bg-surface-primary text-content-primary placeholder:text-content-tertiary/50 focus:outline-none focus:ring-1 focus:ring-focus-ring/50 focus:border-focus-ring/50"
              />
            </div>
          )}

          {/* Error message */}
          {status?.error && (
            <div className="rounded-md bg-semantic-error/8 border border-semantic-error/20 px-3 py-2 text-[11px] text-semantic-error leading-relaxed">
              {status.error}
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center gap-2 pt-1">
            {/* Install docs link — show when not installed */}
            {status && !status.installed && (
              <a
                href={provider.docsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center text-[11px] font-medium text-interactive-link hover:text-interactive-link-hover transition-colors"
                onClick={(e) => {
                  e.preventDefault();
                  window.electronAPI.shellOpenExternal(provider.docsUrl);
                }}
              >
                {t('settings.providers.installName', { name: provider.name })}
                <ExternalLinkIcon />
              </a>
            )}

            {/* Claude-specific: login button */}
            {provider.id === 'claude' && status?.installed && !status.authenticated && !showLogin && (
              <button
                type="button"
                onClick={() => setShowLogin(true)}
                className="px-3 py-1.5 rounded-md bg-btn-primary text-content-inverted text-[11px] font-medium hover:bg-btn-primary-hover transition-colors"
              >
                {t('settings.providers.logIn')}
              </button>
            )}

            {/* Codex-specific: API key hint */}
            {provider.id === 'codex' && status?.installed && !status.authenticated && (
              <div className="text-[11px] text-content-tertiary">
                {t('settings.providers.openaiApiKeyHint')}
              </div>
            )}

            {/* Cursor-specific: API key hint */}
            {provider.id === 'cursor' && status?.installed && !status.authenticated && (
              <div className="text-[11px] text-content-tertiary">
                {t('settings.providers.cursorApiKeyHint')}
              </div>
            )}

            {/* Docs link — always available when installed */}
            {status?.installed && (
              <a
                href={provider.docsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-auto inline-flex items-center text-[10px] text-content-tertiary hover:text-content-secondary transition-colors"
                onClick={(e) => {
                  e.preventDefault();
                  window.electronAPI.shellOpenExternal(provider.docsUrl);
                }}
              >
                {t('settings.providers.docs')}
                <ExternalLinkIcon />
              </a>
            )}
          </div>

          {/* Inline login terminal for Claude */}
          {provider.id === 'claude' && showLogin && (
            <LoginTerminal onComplete={handleLoginComplete} />
          )}
        </>
      )}
    </div>
  );
}

/* ─── Providers Section ─── */

interface Props {
  local: AppSettings;
  patchSettings: (updater: Partial<AppSettings> | ((current: AppSettings) => AppSettings)) => void;
  filter?: string;
}

export function ProvidersSection({ local, patchSettings, filter }: Props) {
  const { t } = useTranslation();
  const providerStatuses = useKanbanStore((s) => s.providerStatuses);
  const refreshProviderStatuses = useKanbanStore((s) => s.refreshProviderStatuses);
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshProviderStatuses();
    setRefreshing(false);
  }, [refreshProviderStatuses]);

  // Providers available for the default selector (installed + authenticated where needed)
  const availableProviders = useMemo(() => {
    if (!providerStatuses) return [];
    return PROVIDER_CATALOG.filter((p) => {
      if (p.comingSoon) return false;
      const s = providerStatuses[p.id];
      if (!s?.installed) return false;
      // For providers requiring auth, only include if authenticated
      if (p.authType === 'interactive' && !s.authenticated) return false;
      if (p.authType === 'api-key' && !s.authenticated) return false;
      return true;
    });
  }, [providerStatuses]);

  const providerNames = PROVIDER_CATALOG.map((p) => p.name).join(' ');
  if (filter && !matchesFilter(filter, 'Providers', t('settings.providers.title'), 'claude cursor codex provider CLI', providerNames)) return null;

  const defaultProvider = local.providerSettings?.defaultProvider || 'claude';
  const showDefaultPicker = availableProviders.length > 1;

  const handleDefaultProviderChange = useCallback((value: string) => {
    patchSettings((current) => ({
      ...current,
      providerSettings: {
        ...current.providerSettings,
        defaultProvider: value as ProviderId,
      },
    }));
  }, [patchSettings]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-content-primary">{t('settings.providers.title')}</h3>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium text-content-secondary hover:text-content-primary hover:bg-surface-tertiary/60 disabled:opacity-50 transition-colors"
        >
          <span className={refreshing ? 'animate-spin' : ''}>
            <RefreshIcon />
          </span>
          {t('settings.providers.refresh')}
        </button>
      </div>

      {/* Default provider selector — only when more than one provider is available */}
      {showDefaultPicker && (
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[13px] text-content-primary">{t('settings.providers.defaultProvider')}</div>
            <div className="text-[11px] text-content-tertiary mt-0.5">
              {t('settings.providers.defaultProviderDescription')}
            </div>
          </div>
          <CompactSelect
            options={availableProviders.map((p) => ({ value: p.id, label: p.name }))}
            value={defaultProvider}
            onChange={handleDefaultProviderChange}
          />
        </div>
      )}

      <div className="space-y-3">
        {PROVIDER_CATALOG.map((provider) => (
          <ProviderCard
            key={provider.id}
            provider={provider}
            status={providerStatuses?.[provider.id]}
            settings={local}
            patchSettings={patchSettings}
            onRefresh={handleRefresh}
          />
        ))}
      </div>
    </div>
  );
}
