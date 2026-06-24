/* ─── Provider Definitions ─── */

export type ProviderId = 'claude' | 'cursor' | 'codex' | 'antigravity';

export interface ProviderHealthStatus {
  installed: boolean;
  /** true = authenticated, false = not authenticated, null = auth not applicable */
  authenticated: boolean | null;
  version?: string;
  error?: string;
}

export interface ProviderDefinition {
  id: ProviderId;
  name: string;
  description: string;
  cliCommand: string;
  docsUrl: string;
  /** Whether this provider is required for the app to function */
  required: boolean;
  /** Auth model: 'interactive' (PTY login), 'api-key' (env var), 'app-internal' (no CLI auth) */
  authType: 'interactive' | 'api-key' | 'app-internal';
  /** When true, provider is shown but not selectable (coming soon) */
  comingSoon?: boolean;
}

export const PROVIDER_CATALOG: ProviderDefinition[] = [
  {
    id: 'claude',
    name: 'Claude Code',
    description: "Anthropic's CLI coding agent",
    cliCommand: 'claude',
    docsUrl: 'https://code.claude.com/docs/en/quickstart',
    required: false,
    authType: 'interactive',
  },
  {
    id: 'cursor',
    name: 'Cursor AI',
    description: 'AI-first code editor with background agents',
    cliCommand: 'cursor-agent',
    docsUrl: 'https://cursor.com/docs/cli/installation',
    required: false,
    authType: 'api-key',
  },
  {
    id: 'codex',
    name: 'OpenAI Codex',
    description: "OpenAI's CLI coding agent (ChatGPT Codex)",
    cliCommand: 'codex',
    docsUrl: 'https://developers.openai.com/codex/cli/reference',
    required: false,
    authType: 'api-key',
  },
  {
    id: 'antigravity',
    name: 'Antigravity',
    description: "Google's CLI coding agent (Gemini / Antigravity harness)",
    cliCommand: 'agy',
    docsUrl: 'https://antigravity.google/docs/cli-overview',
    required: false,
    authType: 'interactive',
  },
];

/* ─── Cursor Model Resolution ─── */

/**
 * Maps legacy UI model values (persisted in older installs) to current CLI slugs.
 * The authoritative model list is discovered dynamically via `cursor-agent models`
 * or `cursor-agent --list-models` (see `src/main/cursor-models.ts`); this map only exists to migrate stale settings.
 */
const LEGACY_CURSOR_MODEL_SLUGS: Record<string, string> = {
  'composer-2-fast': 'composer-2-fast',
  'codex-5.3': 'gpt-5.3-codex',
  'gpt-5.4': 'gpt-5.4-medium',
  'gpt-5.5': 'gpt-5.5-medium',
  'sonnet-4.6': 'claude-4.6-sonnet-medium',
  'sonnet-4.7': 'claude-4.7-sonnet-medium',
  'opus-4.6': 'claude-opus-4-6-high',
  'opus-4.7': 'claude-opus-4-7-high',
};

/**
 * Resolve a stored `cursorModel` value to the slug passed to `cursor-agent --model`.
 * Returns `undefined` to mean "omit the flag" (lets the CLI pick its default).
 */
export function resolveCursorCliModel(value: string | undefined): string | undefined {
  if (!value || value === 'auto') return undefined;
  // Legacy `max` from pre-dynamic-catalog installs: map to the strongest Opus tier.
  if (value === 'max') return 'claude-opus-4-7-max';
  return LEGACY_CURSOR_MODEL_SLUGS[value] ?? value;
}

/* ─── Provider Settings (persisted) ─── */

export interface ProviderSettings {
  /** Custom CLI paths per provider (overrides PATH lookup) */
  customPaths?: Partial<Record<ProviderId, string>>;
  /** Which provider to use by default for new jobs */
  defaultProvider?: ProviderId;
  /** Model to use for Cursor background agents */
  cursorModel?: string;
  /** Model to use for OpenAI Codex agents */
  codexModel?: string;
  /** Model preference for Antigravity agents (display / future CLI flag) */
  antigravityModel?: string;
  /** API key for Cursor CLI (CURSOR_API_KEY) */
  cursorApiKey?: string;
  /** How often to re-fetch the Cursor model list (minutes). Default: 20. */
  cursorModelsRefreshMinutes?: number;
  /** When true, show all Cursor model variants (including effort tiers & older generations). Default: false. */
  showAllCursorModels?: boolean;
}
