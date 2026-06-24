import { execFile } from 'child_process';
import { promisify } from 'util';
import { checkCliHealth } from './cli-health';
import { checkAntigravityHealth } from './antigravity-health';
import { discoverCliPath } from './discover-cli-path';
import type { ProviderHealthStatus, ProviderId, ProviderSettings } from '../shared/providers';
import { PROVIDER_CATALOG } from '../shared/providers';

const execFileAsync = promisify(execFile);
const isWindows = process.platform === 'win32';

/**
 * Check a single provider's CLI installation and (where applicable) auth status.
 */
async function checkSingleProvider(
  id: ProviderId,
  providerSettings?: ProviderSettings,
): Promise<ProviderHealthStatus> {
  const def = PROVIDER_CATALOG.find((p) => p.id === id);
  if (!def) return { installed: false, authenticated: null, error: 'Unknown provider' };
  if (def.comingSoon) return { installed: false, authenticated: null };

  const customPath = providerSettings?.customPaths?.[id];
  const cliCmd = await discoverCliPath(def.cliCommand, customPath, id) ?? def.cliCommand;

  switch (id) {
    case 'claude': {
      // Reuse existing health check (always uses system PATH / bundled CLI)
      const health = await checkCliHealth();
      return {
        installed: health.installed,
        authenticated: health.authenticated,
        version: health.version,
        error: health.error,
      };
    }

    case 'cursor': {
      // Check installation via --version; auth via CURSOR_API_KEY
      let version: string | undefined;
      try {
        const { stdout } = await execFileAsync(cliCmd, ['--version'], {
          timeout: 10_000,
          env: { ...process.env, PATH: process.env.PATH },
          shell: isWindows,
        });
        version = stdout.trim();
      } catch {
        return { installed: false, authenticated: false };
      }

      const hasApiKey = Boolean(process.env.CURSOR_API_KEY) || Boolean(providerSettings?.cursorApiKey);
      return {
        installed: true,
        authenticated: hasApiKey,
        version,
        error: hasApiKey ? undefined : 'CURSOR_API_KEY not set',
      };
    }

    case 'codex': {
      // Check installation via --version; auth = OPENAI_API_KEY env var
      let version: string | undefined;
      try {
        const { stdout } = await execFileAsync(cliCmd, ['--version'], {
          timeout: 10_000,
          env: { ...process.env, PATH: process.env.PATH },
          shell: isWindows,
        });
        version = stdout.trim();
      } catch {
        return { installed: false, authenticated: false };
      }

      const hasApiKey = Boolean(process.env.OPENAI_API_KEY);
      return {
        installed: true,
        authenticated: hasApiKey,
        version,
        error: hasApiKey ? undefined : 'OPENAI_API_KEY not set',
      };
    }

    case 'antigravity':
      return checkAntigravityHealth(providerSettings?.customPaths?.antigravity);

    default:
      return { installed: false, authenticated: null, error: 'Unknown provider' };
  }
}

/**
 * Check health of all registered providers in parallel.
 */
export async function checkAllProviderHealth(
  providerSettings?: ProviderSettings,
): Promise<Record<ProviderId, ProviderHealthStatus>> {
  const entries = await Promise.all(
    PROVIDER_CATALOG.map(async (def) => {
      const status = await checkSingleProvider(def.id, providerSettings);
      return [def.id, status] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<ProviderId, ProviderHealthStatus>;
}
