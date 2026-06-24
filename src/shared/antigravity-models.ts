export interface AntigravityModelInfo {
  /** Model id (stored for display; agy selects model via synced settings). */
  id: string;
  label: string;
  description?: string;
}

/**
 * Curated Gemini models for Antigravity CLI.
 * Model selection is primarily config-driven in `agy`; this list guides the UI.
 */
export const ANTIGRAVITY_MODELS: AntigravityModelInfo[] = [
  { id: 'auto', label: 'Auto', description: 'Use the model configured in Antigravity settings' },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', description: 'Most capable Gemini model' },
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', description: 'Fast, balanced model' },
  { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash', description: 'Previous-generation fast model' },
];

export interface AntigravityModelSelectOption {
  value: string;
  label: string;
  description?: string;
}

export function toAntigravityModelOptions(currentValue?: string): AntigravityModelSelectOption[] {
  const options: AntigravityModelSelectOption[] = ANTIGRAVITY_MODELS.map((m) => ({
    value: m.id,
    label: m.label,
    description: m.description,
  }));

  if (currentValue && currentValue !== 'auto' && !options.some((o) => o.value === currentValue)) {
    options.push({ value: currentValue, label: currentValue, description: 'custom' });
  }

  return options;
}

/** Resolve stored model value (display only until agy exposes a per-run model flag). */
export function resolveAntigravityCliModel(value: string | undefined): string | undefined {
  if (!value || value === 'auto') return undefined;
  return value;
}
