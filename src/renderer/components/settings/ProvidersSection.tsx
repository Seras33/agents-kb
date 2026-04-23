import { useState, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useKanbanStore } from '../../hooks/useKanbanStore';
import { LoginTerminal } from '../LoginTerminal';
import { CompactSelect } from '../CompactSelect';
import { SegmentedPicker } from '../SegmentedPicker';
import { Toggle, SectionHeader, matchesFilter } from './shared';
import type { ProviderDefinition, ProviderHealthStatus, AppSettings, ModelOption, EffortOption, ThinkingModeOption } from '../../types/index';
import { PROVIDER_CATALOG, PERMISSION_MODE_CATALOG, toCursorModelOptions } from '../../types/index';
import type { ProviderId } from '../../types/index';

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

function ChevronIcon({ expanded }: { expanded: boolean }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`transition-transform duration-150 ${expanded ? 'rotate-90' : ''}`}
    >
      <path d="m9 18 6-6-6-6" />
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
  expanded: boolean;
  onToggleExpanded: () => void;
  settingsContent?: React.ReactNode;
}

function ProviderCard({ provider, status, settings, patchSettings, onRefresh, expanded, onToggleExpanded, settingsContent }: ProviderCardProps) {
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
  const hasSettings = settingsContent && status?.installed && !provider.comingSoon;

  return (
    <div className="rounded-lg border border-chrome/40 bg-surface-secondary/50">
      {/* Main card content */}
      <div className="p-4 space-y-3">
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

      {/* Collapsible settings panel */}
      {hasSettings && (
        <div className="border-t border-chrome/30">
          <button
            type="button"
            onClick={onToggleExpanded}
            className="w-full flex items-center gap-2 px-4 py-2.5 text-[12px] font-medium text-content-secondary hover:text-content-primary hover:bg-surface-tertiary/30 transition-colors"
          >
            <ChevronIcon expanded={expanded} />
            {t('settings.providers.configure')}
          </button>
          {expanded && (
            <div className="px-4 pb-4 space-y-5">
              {settingsContent}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ─── Claude Settings Content ─── */

function ClaudeSettings({
  local,
  patchSettings,
  availableModels,
  thinkingModeOptions,
  effortOptions,
  normalizedDefaultEffort,
}: {
  local: AppSettings;
  patchSettings: (updater: Partial<AppSettings> | ((current: AppSettings) => AppSettings)) => void;
  availableModels: ModelOption[];
  thinkingModeOptions: ThinkingModeOption[];
  effortOptions: EffortOption[];
  normalizedDefaultEffort: string | undefined;
}) {
  const { t } = useTranslation();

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

  return (
    <div className="space-y-5">
      {/* Default Model */}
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

      {/* Thinking + Effort grouped */}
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

      {/* Permission Mode */}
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

      {/* Caveman Mode */}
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
    </div>
  );
}

/* ─── Cursor Settings Content ─── */

function CursorSettings({
  local,
  patchSettings,
}: {
  local: AppSettings;
  patchSettings: (updater: Partial<AppSettings> | ((current: AppSettings) => AppSettings)) => void;
}) {
  const { t } = useTranslation();
  const cursorModel = local.providerSettings?.cursorModel || 'auto';
  const cursorApiKey = local.providerSettings?.cursorApiKey || '';
  const [showKey, setShowKey] = useState(false);
  const cursorModels = useKanbanStore((s) => s.cursorModels);
  const showAllCursorModels = local.providerSettings?.showAllCursorModels === true;
  const modelOptions = useMemo(
    () => toCursorModelOptions(cursorModels, cursorModel, { featuredOnly: !showAllCursorModels }),
    [cursorModels, cursorModel, showAllCursorModels],
  );

  return (
    <div className="space-y-5">
      {/* API Key */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[13px] text-content-primary">{t('settings.cursor.apiKey')}</div>
            <div className="text-[11px] text-content-tertiary mt-0.5">
              {t('settings.cursor.apiKeyDescription')}{' '}
              <a
                href="https://cursor.com/docs/cli/reference/authentication"
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent-primary hover:underline"
              >
                {t('settings.cursor.documentation')}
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
            placeholder={t('settings.cursor.placeholderApiKey')}
            className="flex-1 px-2.5 py-1.5 text-[12px] font-mono rounded-md border border-chrome/40 bg-surface-primary text-content-primary placeholder:text-content-tertiary/50 focus:outline-none focus:ring-1 focus:ring-focus-ring/50 focus:border-focus-ring/50"
          />
          <button
            onClick={() => setShowKey(!showKey)}
            className="px-2 py-1.5 rounded-md text-[11px] text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/60 transition-colors"
          >
            {showKey ? t('settings.cursor.hide') : t('settings.cursor.show')}
          </button>
        </div>
      </div>

      {/* Model */}
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[13px] text-content-primary">{t('settings.cursor.model')}</div>
          <div className="text-[11px] text-content-tertiary mt-0.5">
            {t('settings.cursor.modelDescription')}
          </div>
        </div>
        <CompactSelect
          options={modelOptions}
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

      {/* Show all variants toggle */}
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[13px] text-content-primary">Show all model variants</div>
          <div className="text-[11px] text-content-tertiary mt-0.5">
            Expose every effort tier and older generations. Off by default.
          </div>
        </div>
        <Toggle
          checked={showAllCursorModels}
          onChange={() => patchSettings((current) => ({
            ...current,
            providerSettings: {
              ...current.providerSettings,
              showAllCursorModels: !(current.providerSettings?.showAllCursorModels === true),
            },
          }))}
        />
      </div>
    </div>
  );
}

/* ─── Codex Settings Content ─── */

function CodexSettings() {
  const { t } = useTranslation();
  return (
    <div className="rounded-md bg-surface-tertiary/40 px-3 py-2 text-[11px] leading-relaxed text-content-tertiary">
      {t('settings.codex.placeholder')}
    </div>
  );
}

/* ─── Providers Section ─── */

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

export function ProvidersSection({
  local,
  patchSettings,
  availableModels,
  thinkingModeOptions,
  effortOptions,
  normalizedDefaultEffort,
  filter,
}: Props) {
  const { t } = useTranslation();
  const providerStatuses = useKanbanStore((s) => s.providerStatuses);
  const refreshProviderStatuses = useKanbanStore((s) => s.refreshProviderStatuses);
  const [refreshing, setRefreshing] = useState(false);
  const [expandedProviders, setExpandedProviders] = useState<Set<ProviderId>>(new Set());

  const toggleExpanded = useCallback((id: ProviderId) => {
    setExpandedProviders((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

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
      if (p.authType === 'interactive' && !s.authenticated) return false;
      if (p.authType === 'api-key' && !s.authenticated) return false;
      return true;
    });
  }, [providerStatuses]);

  const providerNames = PROVIDER_CATALOG.map((p) => p.name).join(' ');
  if (filter && !matchesFilter(
    filter,
    'Providers', t('settings.providers.title'), 'claude cursor codex provider CLI', providerNames,
    // Include keywords from all provider settings for search
    'model thinking effort permission caveman API key token context display badges',
    t('settings.claude.defaultModel'), t('settings.claude.permissionMode'), t('settings.claude.showTokenUsage'),
    t('settings.claude.showContextUsage'), t('settings.claude.alwaysShowModel'), t('settings.claude.showModelInNewJob'),
    t('settings.cursor.apiKey'), t('settings.cursor.model'),
  )) return null;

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

  const renderSettingsContent = (providerId: ProviderId) => {
    switch (providerId) {
      case 'claude':
        return (
          <ClaudeSettings
            local={local}
            patchSettings={patchSettings}
            availableModels={availableModels}
            thinkingModeOptions={thinkingModeOptions}
            effortOptions={effortOptions}
            normalizedDefaultEffort={normalizedDefaultEffort}
          />
        );
      case 'cursor':
        return <CursorSettings local={local} patchSettings={patchSettings} />;
      case 'codex':
        return <CodexSettings />;
      default:
        return null;
    }
  };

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

      {/* Provider cards with collapsible settings */}
      <div className="space-y-3">
        {PROVIDER_CATALOG.map((provider) => (
          <ProviderCard
            key={provider.id}
            provider={provider}
            status={providerStatuses?.[provider.id]}
            settings={local}
            patchSettings={patchSettings}
            onRefresh={handleRefresh}
            expanded={expandedProviders.has(provider.id)}
            onToggleExpanded={() => toggleExpanded(provider.id)}
            settingsContent={renderSettingsContent(provider.id)}
          />
        ))}
      </div>

      {/* Display options — shared across all providers */}
      <div className="space-y-4">
        <SectionHeader label={t('settings.providers.display')} />

        <div className="flex items-center justify-between">
          <div>
            <div className="text-[13px] text-content-primary">{t('settings.claude.alwaysShowModel')}</div>
            <div className="text-[11px] text-content-tertiary mt-0.5">
              {t('settings.claude.alwaysShowModelDescription')}
            </div>
          </div>
          <Toggle checked={local.alwaysShowModelEffort} onChange={() => patchSettings((current) => ({ ...current, alwaysShowModelEffort: !current.alwaysShowModelEffort }))} />
        </div>

        <div className="flex items-center justify-between">
          <div>
            <div className="text-[13px] text-content-primary">{t('settings.claude.showTokenUsage')}</div>
            <div className="text-[11px] text-content-tertiary mt-0.5">
              {t('settings.claude.showTokenUsageDescription')}
            </div>
          </div>
          <Toggle checked={local.showTokenUsage} onChange={() => patchSettings((current) => ({ ...current, showTokenUsage: !current.showTokenUsage }))} />
        </div>

        <div className="flex items-center justify-between">
          <div>
            <div className="text-[13px] text-content-primary">{t('settings.claude.showContextUsage')}</div>
            <div className="text-[11px] text-content-tertiary mt-0.5">
              {t('settings.claude.showContextUsageDescription')}
            </div>
          </div>
          <Toggle checked={local.showContextUsage} onChange={() => patchSettings((current) => ({ ...current, showContextUsage: !current.showContextUsage }))} />
        </div>

        <div className="flex items-center justify-between">
          <div>
            <div className="text-[13px] text-content-primary">{t('settings.claude.showModelInNewJob')}</div>
            <div className="text-[11px] text-content-tertiary mt-0.5">
              {t('settings.claude.showModelInNewJobDescription')}
            </div>
          </div>
          <Toggle checked={local.showModelEffortInNewJob} onChange={() => patchSettings((current) => ({ ...current, showModelEffortInNewJob: !current.showModelEffortInNewJob }))} />
        </div>
      </div>
    </div>
  );
}
