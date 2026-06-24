import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import * as nodePty from 'node-pty';
import type { ProviderHealthStatus } from '../shared/providers';
import { discoverCliPath } from './discover-cli-path';

const execFileAsync = promisify(execFile);
const isWindows = process.platform === 'win32';

let loginPty: nodePty.IPty | null = null;

function hasStoredCredentials(): boolean {
  if (process.env.ANTIGRAVITY_API_KEY?.trim()) return true;

  const configDir = path.join(os.homedir(), '.gemini', 'antigravity-cli');
  if (!fs.existsSync(configDir)) return false;

  const markers = ['settings.json', 'oauth_creds.json', 'credentials.json'];
  return markers.some((name) => fs.existsSync(path.join(configDir, name)));
}

export async function checkAntigravityHealth(customPath?: string): Promise<ProviderHealthStatus> {
  const cliCmd = await discoverCliPath('agy', customPath, 'antigravity');
  if (!cliCmd) {
    return {
      installed: false,
      authenticated: false,
      error: 'Antigravity CLI (agy) is not installed or not in PATH.',
    };
  }

  let version: string | undefined;
  try {
    const { stdout } = await execFileAsync(cliCmd, ['--version'], {
      timeout: 10_000,
      env: { ...process.env, PATH: process.env.PATH },
      shell: isWindows,
    });
    version = stdout.trim();
  } catch {
    return {
      installed: false,
      authenticated: false,
      error: 'Antigravity CLI (agy) is not installed or not in PATH.',
    };
  }

  const authenticated = hasStoredCredentials();
  return {
    installed: true,
    authenticated,
    version,
    error: authenticated ? undefined : 'Sign in to Antigravity CLI (Google account).',
  };
}

/**
 * Spawn an interactive `agy` session for Google OAuth / keyring auth.
 */
export function spawnAntigravityLogin(
  cliCommand: string,
  onData: (data: string) => void,
  onExit: (exitCode: number) => void,
): { write: (data: string) => void; kill: () => void } {
  if (loginPty) {
    loginPty.kill();
    loginPty = null;
  }

  loginPty = nodePty.spawn(cliCommand, [], {
    name: process.platform === 'win32' ? 'windows-terminal' : 'xterm-256color',
    cols: 80,
    rows: 24,
    env: { ...process.env, PATH: process.env.PATH } as Record<string, string>,
  });

  loginPty.onData((data) => onData(data));
  loginPty.onExit(({ exitCode }) => {
    loginPty = null;
    onExit(exitCode);
  });

  return {
    write: (data: string) => loginPty?.write(data),
    kill: () => {
      loginPty?.kill();
      loginPty = null;
    },
  };
}
