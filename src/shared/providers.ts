/* ─── Provider Definitions ─── */

export type ProviderId = 'claude' | 'cursor' | 'codex';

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
    cliCommand: 'agent',
    docsUrl: 'https://cursor.com/docs/cli/installation',
    required: false,
    authType: 'api-key',
  },
  {
    id: 'codex',
    name: 'OpenAI Codex',
    description: "OpenAI's CLI coding agent",
    cliCommand: 'codex',
    docsUrl: 'https://github.com/openai/codex',
    required: false,
    authType: 'api-key',
    comingSoon: true,
  },
];

/* ─── Cursor Model Catalog ─── */

export interface CursorModelOption {
  value: string;
  label: string;
  description?: string;
}

export const CURSOR_MODEL_CATALOG: CursorModelOption[] = [
  { value: 'auto', label: 'Auto', description: 'Balanced quality and speed, recommended for most tasks' },
  { value: 'max', label: 'MAX Mode', description: 'Maximum quality, slower and more expensive' },
  { value: 'composer-2-fast', label: 'Composer 2 Fast', description: 'Fast' },
  { value: 'composer-2', label: 'Composer 2', description: 'Standard' },
  { value: 'codex-5.3', label: 'Codex 5.3', description: 'Medium' },
  { value: 'gpt-5.4', label: 'GPT-5.4', description: 'Medium' },
  { value: 'sonnet-4.6', label: 'Sonnet 4.6', description: 'Medium' },
  { value: 'opus-4.6', label: 'Opus 4.6', description: 'High' },
];

/* ─── Provider Settings (persisted) ─── */

export interface ProviderSettings {
  /** Custom CLI paths per provider (overrides PATH lookup) */
  customPaths?: Partial<Record<ProviderId, string>>;
  /** Which provider to use by default for new jobs */
  defaultProvider?: ProviderId;
  /** Model to use for Cursor background agents */
  cursorModel?: string;
  /** API key for Cursor CLI (CURSOR_API_KEY) */
  cursorApiKey?: string;
}
