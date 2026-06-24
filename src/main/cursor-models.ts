import { execFile } from 'child_process';
import { promisify } from 'util';
import { type ProviderSettings } from '../shared/providers';
import { resolveProviderCliPath } from './discover-cli-path';
import type { CursorModelInfo, CursorModelListResult } from '../shared/cursor-models';

const execFileAsync = promisify(execFile);
const isWindows = process.platform === 'win32';

/** Minimum time between actual CLI spawns; renderer may poll more aggressively. */
const CACHE_TTL_MS = 60_000;

let cache: { result: CursorModelListResult; expiresAt: number } | null = null;
let inFlight: Promise<CursorModelListResult> | null = null;
let cachedCursorCliPath: string | undefined;

function stripAnsi(s: string): string {
  return s
    .replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '')
    .replace(/\x1b\][^\x07]*\x07/g, '')
    .replace(/[\x00-\x08\x0B-\x1F]/g, '');
}

/** Parse `id - label  (default|current)` lines. */
function parseModelsOutput(raw: string): CursorModelInfo[] {
  const clean = stripAnsi(raw);
  const lines = clean.split('\n');
  const models: CursorModelInfo[] = [];
  const seen = new Set<string>();
  const lineRe = /^([a-z0-9][\w.-]*)\s+-\s+(.+?)(?:\s+\((default|current)\))?\s*$/i;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const match = lineRe.exec(trimmed);
    if (!match) continue;
    const [, id, rawLabel, flag] = match;
    if (seen.has(id)) continue;
    seen.add(id);
    const label = rawLabel.trim();
    models.push({
      id,
      label,
      isDefault: flag === 'default',
      isCurrent: flag === 'current',
    });
  }
  return models;
}

function resolveCursorCli(providerSettings?: ProviderSettings): string {
  const customPath = providerSettings?.customPaths?.cursor;
  if (customPath?.trim() && customPath !== cachedCursorCliPath) {
    cachedCursorCliPath = undefined;
  }
  if (!cachedCursorCliPath) {
    cachedCursorCliPath = resolveProviderCliPath('cursor', customPath);
  }
  return cachedCursorCliPath;
}

function buildCursorSpawnEnv(providerSettings?: ProviderSettings): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, PATH: process.env.PATH };
  const apiKey = providerSettings?.cursorApiKey?.trim() || process.env.CURSOR_API_KEY;
  if (apiKey) {
    env.CURSOR_API_KEY = apiKey;
  }
  return env;
}

async function spawnAndParse(providerSettings?: ProviderSettings): Promise<CursorModelListResult> {
  const cli = resolveCursorCli(providerSettings);
  const env = buildCursorSpawnEnv(providerSettings);
  // Prefer `models` subcommand — more reliable than `--list-models` on some CLI builds.
  const attempts: string[][] = [['models'], ['--list-models']];
  let lastError: string | undefined;

  for (const args of attempts) {
    try {
      const { stdout } = await execFileAsync(cli, args, {
        timeout: 15_000,
        env,
        shell: isWindows,
      });
      const models = parseModelsOutput(stdout);
      if (models.length > 0) {
        return { ok: true, models, fetchedAt: new Date().toISOString() };
      }
      lastError = 'No models parsed from CLI output';
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  return {
    ok: false,
    models: [],
    fetchedAt: new Date().toISOString(),
    error: lastError || 'Failed to list Cursor models',
  };
}

/**
 * Fetch available Cursor models, with short in-memory cache + concurrent-call dedup.
 * Pass `force: true` to bypass cache (used by the periodic refresh).
 */
export async function listCursorModels(
  providerSettings?: ProviderSettings,
  opts: { force?: boolean } = {},
): Promise<CursorModelListResult> {
  const now = Date.now();
  if (!opts.force && cache && cache.expiresAt > now) {
    return cache.result;
  }
  if (inFlight) return inFlight;

  inFlight = spawnAndParse(providerSettings).then((result) => {
    if (result.ok) {
      cache = { result, expiresAt: Date.now() + CACHE_TTL_MS };
    } else {
      // Keep a short negative cache to avoid hammering a broken CLI.
      cache = { result, expiresAt: Date.now() + 10_000 };
    }
    inFlight = null;
    return result;
  });
  return inFlight;
}

export function invalidateCursorModelsCache(): void {
  cache = null;
  cachedCursorCliPath = undefined;
}
