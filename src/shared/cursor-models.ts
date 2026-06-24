export interface CursorModelInfo {
  /** CLI slug passed to `agent --model <id>`. */
  id: string;
  /** Human-readable label from the CLI (e.g., "Opus 4.7"). */
  label: string;
  /** CLI marked this as the default model. */
  isDefault?: boolean;
  /** CLI marked this as the currently selected model. */
  isCurrent?: boolean;
}

export interface CursorModelListResult {
  ok: boolean;
  models: CursorModelInfo[];
  fetchedAt: string;
  error?: string;
}

/**
 * Hardcoded fallback when `cursor-agent models` fails (e.g., CLI not installed).
 * Intentionally tiny — just enough for the user to pick something sane.
 */
export const CURSOR_MODELS_FALLBACK: CursorModelInfo[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'composer-2.5', label: 'Composer 2.5' },
  { id: 'composer-2-fast', label: 'Composer 2 Fast', isDefault: true },
  { id: 'gpt-5.3-codex', label: 'Codex 5.3' },
  { id: 'claude-opus-4-7-high', label: 'Opus 4.7' },
];

export const CURSOR_MODELS_REFRESH_MIN_MINUTES = 5;
export const CURSOR_MODELS_REFRESH_MAX_MINUTES = 120;
export const CURSOR_MODELS_REFRESH_DEFAULT_MINUTES = 20;

export interface CursorModelSelectOption {
  value: string;
  label: string;
  description?: string;
}

/**
 * Id-prefix blocklist: older generations kept out of the featured view.
 * Cursor's `cursor-agent models` returns everything the account can use (~90 entries),
 * including older families. This trims down to the current-gen models that matter day-to-day.
 * Users can still reach the hidden ones via the "Show all variants" toggle.
 */
const OLD_MODEL_ID_PREFIXES = [
  'claude-4.5-opus',
  'claude-4.5-sonnet',
  'claude-4-sonnet',
  'claude-4.6-opus',
  'gpt-5.1',
  'gpt-5.2',
  'gpt-5-mini',
  'composer-1.5',
];

/** Label tokens that mark a model as a non-canonical effort variant (Low/Medium/High/Max/Fast). */
const EFFORT_LABEL_RE = /(^|\s)(Low|Medium|High|Extra High|Max|Fast)(\s|$)/;

function isEffortVariantLabel(label: string): boolean {
  return EFFORT_LABEL_RE.test(label);
}

/**
 * True if the model should appear in the default (featured) list.
 * Featured = canonical label (no effort suffix) OR marked default/current by CLI,
 * minus old generations, minus the families the user has opted out of.
 */
function isFeaturedModel(m: CursorModelInfo): boolean {
  if (m.id === 'auto') return true;

  // Always surface CLI-promoted entries (`(default)` / `(current)`), even if the label has a qualifier.
  const promoted = Boolean(m.isDefault || m.isCurrent);

  if (!promoted && isEffortVariantLabel(m.label)) return false;

  for (const p of OLD_MODEL_ID_PREFIXES) {
    if (m.id.startsWith(p)) return false;
  }

  // Hide GPT main family (user preference: keep only Codex for OpenAI models).
  if (/^gpt-\d/.test(m.id) && !m.id.includes('-codex')) return false;

  // Hide Sonnet thinking variants (user preference).
  if (/Sonnet/i.test(m.label) && /Thinking/i.test(m.label)) return false;

  return true;
}

/**
 * Convert CLI-discovered model entries into select options.
 * Always prepends `auto`; appends the stored value if the CLI didn't return it
 * (so legacy or removed models remain displayable).
 *
 * When `featuredOnly` is true, applies `isFeaturedModel` to trim to a curated short list.
 */
export function toCursorModelOptions(
  models: CursorModelInfo[] | null,
  currentValue?: string,
  opts: { featuredOnly?: boolean } = {},
): CursorModelSelectOption[] {
  const base: CursorModelSelectOption[] = [{ value: 'auto', label: 'Auto' }];
  const source = models && models.length > 0 ? models : CURSOR_MODELS_FALLBACK;
  const seen = new Set<string>(['auto']);
  for (const m of source) {
    if (seen.has(m.id)) continue;
    if (opts.featuredOnly && !isFeaturedModel(m)) continue;
    seen.add(m.id);
    const tags: string[] = [];
    if (m.isDefault) tags.push('default');
    if (m.isCurrent) tags.push('current');
    base.push({
      value: m.id,
      label: m.label,
      description: tags.length > 0 ? tags.join(' · ') : undefined,
    });
  }
  // Keep the current selection visible even if filtered out (so the user sees what's selected).
  if (currentValue && currentValue !== 'auto' && !seen.has(currentValue)) {
    const fromSource = source.find((m) => m.id === currentValue);
    base.push({
      value: currentValue,
      label: fromSource?.label ?? currentValue,
      description: fromSource ? 'variant' : 'not available',
    });
  }
  return base;
}
