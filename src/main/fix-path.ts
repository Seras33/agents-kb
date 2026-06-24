import { execSync } from 'child_process';
import { app } from 'electron';
import os from 'os';

/**
 * On macOS, packaged Electron apps launched via Finder get a minimal PATH
 * (just /usr/bin:/bin:/usr/sbin:/sbin). On Windows, packaged apps may also
 * miss user-installed CLI tools. This function enriches process.env.PATH
 * so that CLIs like `claude` can be found.
 *
 * Must be called early in the main process before any CLI invocations.
 */
export function fixPath(): void {
  if (process.platform === 'darwin') {
    if (app.isPackaged) {
      fixPathDarwinFromShell();
    }
    augmentPathDarwin();
  } else if (process.platform === 'win32') {
    augmentPathWin32();
  } else if (process.platform === 'linux') {
    if (app.isPackaged) {
      fixPathLinuxFromShell();
    }
    augmentPathLinux();
  }
}

function fixPathDarwinFromShell(): void {
  try {
    const shell = process.env.SHELL || '/bin/zsh';
    const result = execSync(`${shell} -ilc 'echo -n "$PATH"'`, {
      timeout: 5000,
      encoding: 'utf-8',
      env: { ...process.env },
    });
    if (result.trim()) {
      process.env.PATH = result.trim();
      console.log('[fix-path] PATH set from shell:', process.env.PATH);
    }
  } catch (err) {
    console.warn('[fix-path] Could not get PATH from shell:', err);
  }
}

function augmentPathDarwin(): void {
  const home = os.homedir();
  const extraPaths = [
    `${home}/.local/bin`,
    `${home}/.bun/bin`,
    `${home}/.cargo/bin`,
    '/usr/local/bin',
    '/opt/homebrew/bin',
    '/opt/homebrew/sbin',
  ];
  appendToPath(extraPaths, ':');
}

function fixPathLinuxFromShell(): void {
  try {
    const shell = process.env.SHELL || '/bin/bash';
    const result = execSync(`${shell} -ilc 'echo -n "$PATH"'`, {
      timeout: 5000,
      encoding: 'utf-8',
      env: { ...process.env },
    });
    if (result.trim()) {
      process.env.PATH = result.trim();
      console.log('[fix-path] PATH set from shell:', process.env.PATH);
    }
  } catch (err) {
    console.warn('[fix-path] Could not get PATH from shell:', err);
  }
}

function augmentPathLinux(): void {
  const home = os.homedir();
  const extraPaths = [
    `${home}/.local/bin`,
    `${home}/.bun/bin`,
    `${home}/.cargo/bin`,
    '/usr/local/bin',
    '/snap/bin',
  ];
  appendToPath(extraPaths, ':');
}

function augmentPathWin32(): void {
  const home = os.homedir();
  const appData = process.env.APPDATA || `${home}\\AppData\\Roaming`;
  const localAppData = process.env.LOCALAPPDATA || `${home}\\AppData\\Local`;
  const extraPaths = [
    `${appData}\\npm`,
    `${localAppData}\\pnpm`,
    `${localAppData}\\agy\\bin`,
    `${home}\\.cargo\\bin`,
  ];
  appendToPath(extraPaths, ';');
}

function appendToPath(extraPaths: string[], separator: string): void {
  const currentPath = process.env.PATH || '';
  const missing = extraPaths.filter((p) => p && !currentPath.split(separator).includes(p));
  if (missing.length > 0) {
    process.env.PATH = [...missing, currentPath].filter(Boolean).join(separator);
    console.log('[fix-path] PATH augmented:', missing.join(', '));
  }
}
