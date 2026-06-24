import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { execFile, execFileSync } from 'child_process';
import { promisify } from 'util';
import type { ProviderId } from '../shared/providers';
import { PROVIDER_CATALOG } from '../shared/providers';

const execFileAsync = promisify(execFile);

/** Last auto-discovered absolute path per provider (for optional persistence). */
const discoveredPaths = new Map<ProviderId, string>();

export function getDiscoveredCliPath(provider: ProviderId): string | undefined {
  return discoveredPaths.get(provider);
}

/** Clear cached Cursor CLI path (e.g. when the user changes customPaths.cursor). */
export function invalidateCursorCliDiscovery(): void {
  discoveredPaths.delete('cursor');
  cursorCliValidationCache.clear();
}

function isUsableExecutable(filePath: string): boolean {
  try {
    fs.accessSync(filePath, fs.constants.X_OK);
    return true;
  } catch {
    return fs.existsSync(filePath);
  }
}

/** Known install locations when the binary is not on PATH (Electron often misses ~/.local/bin). */
export function getCliCandidatePaths(command: string): string[] {
  const home = os.homedir();
  const exeName = process.platform === 'win32' ? `${command}.exe` : command;

  if (command === 'agy') {
    if (process.platform === 'win32') {
      const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
      return [path.join(localAppData, 'agy', 'bin', 'agy.exe')];
    }
    return [
      path.join(home, '.local', 'bin', 'agy'),
      '/opt/homebrew/bin/agy',
      '/usr/local/bin/agy',
    ];
  }

  if (command === 'cursor-agent' || command === 'agent') {
    return [
      path.join(home, '.local', 'bin', command),
      path.join(home, '.cursor', 'bin', command),
      `/opt/homebrew/bin/${command}`,
      `/usr/local/bin/${command}`,
    ];
  }

  if (process.platform === 'win32') {
    return [path.join(home, 'AppData', 'Local', command, 'bin', exeName)];
  }

  return [
    path.join(home, '.local', 'bin', exeName),
    `/opt/homebrew/bin/${exeName}`,
    `/usr/local/bin/${exeName}`,
  ];
}

function resolveViaWhich(command: string): string | null {
  try {
    const whichCmd = process.platform === 'win32' ? 'where' : 'which';
    const stdout = execFileSync(whichCmd, [command], {
      timeout: 5000,
      encoding: 'utf-8',
      env: process.env,
      shell: process.platform === 'win32',
    });
    const first = stdout.trim().split(/\r?\n/)[0]?.trim();
    if (first && fs.existsSync(first)) return first;
  } catch {
    /* not on PATH */
  }
  return null;
}

async function resolveViaWhichAsync(command: string): Promise<string | null> {
  try {
    const whichCmd = process.platform === 'win32' ? 'where' : 'which';
    const { stdout } = await execFileAsync(whichCmd, [command], {
      timeout: 5000,
      env: process.env,
      shell: process.platform === 'win32',
    });
    const first = stdout.trim().split(/\r?\n/)[0]?.trim();
    if (first && fs.existsSync(first)) return first;
  } catch {
    /* not on PATH */
  }
  return null;
}

const CURSOR_CLI_COMMANDS = ['cursor-agent', 'agent'] as const;

/** Memoize Cursor CLI validation — `--help` spawns are expensive and block the main process. */
const cursorCliValidationCache = new Map<string, boolean>();

/** True when the binary is Cursor's agent CLI (not another tool named `agent`). */
function isCursorAgentCli(executablePath: string): boolean {
  const cached = cursorCliValidationCache.get(executablePath);
  if (cached != null) return cached;

  let valid = false;
  try {
    const stdout = execFileSync(executablePath, ['--help'], {
      timeout: 5000,
      encoding: 'utf-8',
      env: process.env,
    });
    valid = /--list-models/.test(stdout);
  } catch {
    valid = false;
  }
  cursorCliValidationCache.set(executablePath, valid);
  return valid;
}

function discoverCursorCliPathSync(customPath?: string): string | null {
  const cached = discoveredPaths.get('cursor');
  if (cached && isUsableExecutable(cached)) {
    return cached;
  }

  if (customPath?.trim()) {
    const trimmed = customPath.trim();
    if (isUsableExecutable(trimmed) && isCursorAgentCli(trimmed)) {
      discoveredPaths.set('cursor', trimmed);
      return trimmed;
    }
  }

  for (const command of CURSOR_CLI_COMMANDS) {
    const fromPath = resolveViaWhich(command);
    if (fromPath && isCursorAgentCli(fromPath)) {
      discoveredPaths.set('cursor', fromPath);
      return fromPath;
    }
    for (const candidate of getCliCandidatePaths(command)) {
      if (isUsableExecutable(candidate) && isCursorAgentCli(candidate)) {
        discoveredPaths.set('cursor', candidate);
        return candidate;
      }
    }
  }

  return null;
}

async function discoverCursorCliPath(customPath?: string): Promise<string | null> {
  return discoverCursorCliPathSync(customPath);
}

/**
 * Resolve a CLI binary: custom path → PATH (which) → known install dirs.
 * Caches the result per provider when `provider` is passed.
 */
export async function discoverCliPath(
  command: string,
  customPath?: string,
  provider?: ProviderId,
): Promise<string | null> {
  if (provider === 'cursor') {
    return discoverCursorCliPath(customPath);
  }

  if (customPath?.trim()) {
    const trimmed = customPath.trim();
    if (isUsableExecutable(trimmed)) {
      if (provider) discoveredPaths.set(provider, trimmed);
      return trimmed;
    }
  }

  const fromPath = await resolveViaWhichAsync(command);
  if (fromPath) {
    if (provider) discoveredPaths.set(provider, fromPath);
    return fromPath;
  }

  for (const candidate of getCliCandidatePaths(command)) {
    if (isUsableExecutable(candidate)) {
      if (provider) discoveredPaths.set(provider, candidate);
      return candidate;
    }
  }

  return null;
}

/** Synchronous variant for session startup (uses cache + sync which + candidates). */
export function discoverCliPathSync(
  command: string,
  customPath?: string,
  provider?: ProviderId,
): string | null {
  if (provider === 'cursor') {
    return discoverCursorCliPathSync(customPath);
  }

  if (provider) {
    const cached = discoveredPaths.get(provider);
    if (cached && isUsableExecutable(cached)) return cached;
  }

  if (customPath?.trim()) {
    const trimmed = customPath.trim();
    if (isUsableExecutable(trimmed)) {
      if (provider) discoveredPaths.set(provider, trimmed);
      return trimmed;
    }
  }

  const fromPath = resolveViaWhich(command);
  if (fromPath) {
    if (provider) discoveredPaths.set(provider, fromPath);
    return fromPath;
  }

  for (const candidate of getCliCandidatePaths(command)) {
    if (isUsableExecutable(candidate)) {
      if (provider) discoveredPaths.set(provider, candidate);
      return candidate;
    }
  }

  return null;
}

/** Resolve the executable path for a provider (catalog command + optional custom override). */
export function resolveProviderCliPath(
  provider: ProviderId,
  customPath?: string,
): string {
  if (provider === 'cursor') {
    return discoverCursorCliPathSync(customPath) ?? customPath?.trim() ?? 'cursor-agent';
  }
  const def = PROVIDER_CATALOG.find((p) => p.id === provider);
  const command = def?.cliCommand ?? provider;
  return discoverCliPathSync(command, customPath, provider) ?? customPath?.trim() ?? command;
}
