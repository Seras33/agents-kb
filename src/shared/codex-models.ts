export interface CodexModelInfo {
  /** Model slug passed to `codex exec --model`. */
  id: string;
  label: string;
  description?: string;
}

/**
 * Curated Codex models — the CLI has no `--list-models`; users can still type custom slugs.
 * Keep in sync with https://developers.openai.com/codex/cli/reference
 */
export const CODEX_MODELS: CodexModelInfo[] = [
  { id: 'auto', label: 'Auto', description: 'Use the configured default model' },
  { id: 'gpt-5.4', label: 'GPT-5.4', description: 'Latest general-purpose model' },
  { id: 'gpt-5.3-codex', label: 'GPT-5.3 Codex', description: 'Codex-tuned coding model' },
  { id: 'gpt-5.2-codex', label: 'GPT-5.2 Codex', description: 'Previous Codex generation' },
  { id: 'o4-mini', label: 'o4-mini', description: 'Fast reasoning model' },
];

export interface CodexModelSelectOption {
  value: string;
  label: string;
  description?: string;
}

export function toCodexModelOptions(currentValue?: string): CodexModelSelectOption[] {
  const options: CodexModelSelectOption[] = CODEX_MODELS.map((m) => ({
    value: m.id,
    label: m.label,
    description: m.description,
  }));

  if (currentValue && currentValue !== 'auto' && !options.some((o) => o.value === currentValue)) {
    options.push({ value: currentValue, label: currentValue, description: 'custom' });
  }

  return options;
}

/** Resolve stored model value to CLI `--model` flag (omit for auto/default). */
export function resolveCodexCliModel(value: string | undefined): string | undefined {
  if (!value || value === 'auto') return undefined;
  return value;
}
