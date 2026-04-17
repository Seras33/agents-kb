import { app, BrowserWindow, Menu, nativeTheme } from 'electron';
import fs from 'fs';
import path from 'path';
import { fixPath } from './fix-path';

/** electron-vite (Vite 8) emits `preload.mjs`; older setups used `preload.js` / `preload.cjs`. */
function resolvePreloadScript(): string {
  const names = ['preload.mjs', 'preload.cjs', 'preload.js'] as const;
  const dirs: string[] = [];
  dirs.push(path.join(__dirname, '..', 'preload'));
  try {
    dirs.push(path.join(app.getAppPath(), 'out', 'preload'));
  } catch {
    /* ignore */
  }
  dirs.push(path.join(process.cwd(), 'out', 'preload'));

  for (const dir of dirs) {
    for (const name of names) {
      const full = path.join(dir, name);
      if (fs.existsSync(full)) {
        return full;
      }
    }
  }

  const fallback = path.join(dirs[0]!, 'preload.mjs');
  console.error('[main] Preload not found on disk; tried:', dirs, '— Electron may show a blank window.');
  return fallback;
}

// Fix PATH for packaged apps before any CLI invocations
fixPath();

console.log('[main] Starting Agents-KB...');

import { registerIpcHandlers, initModels } from './ipc-handlers';
import { sessionManager } from './session-manager';
import { terminalManager } from './terminal/index';
import { flushNow, getSettings } from './store';
import { setupAutoUpdater } from './auto-updater';
import { buildAppMenu } from './menu';

import { ipcMain } from 'electron';

let mainWindow: BrowserWindow | null = null;
let shortcutRecordingActive = false;

ipcMain.on('shortcut-recording:set', (_event, active: boolean) => {
  shortcutRecordingActive = active;
});

interface ParsedModifierShortcut {
  mod: boolean;
  shift: boolean;
  alt: boolean;
}

function parseModifierShortcut(keys: string): ParsedModifierShortcut {
  const parts = keys.toLowerCase().split('+');
  return {
    mod: parts.includes('mod'),
    shift: parts.includes('shift'),
    alt: parts.includes('alt'),
  };
}

function modifiersMatch(
  parsed: ParsedModifierShortcut,
  input: Electron.Input,
  ignoreShift = false,
): boolean {
  const modPressed = Boolean(input.meta || input.control);
  const shiftPressed = Boolean(input.shift);
  const altPressed = Boolean(input.alt);

  const modMatch = parsed.mod ? modPressed : !modPressed;
  const shiftMatch = ignoreShift || (parsed.shift ? shiftPressed : !shiftPressed);
  const altMatch = parsed.alt ? altPressed : !altPressed;

  return modMatch && shiftMatch && altMatch;
}

function getShortcutDigit(input: Electron.Input): number | null {
  const code = typeof input.code === 'string' ? input.code : '';
  const codeMatch = /^(?:Digit|Numpad)([1-9])$/.exec(code);
  if (codeMatch) return Number(codeMatch[1]);

  const key = typeof input.key === 'string' ? input.key : '';
  const keyMatch = /^[1-9]$/.exec(key);
  if (keyMatch) return Number(keyMatch[0]);

  return null;
}

function getSwitchTerminalTabDigit(input: Electron.Input): number | null {
  const shortcut = getSettings().shortcuts.find((binding) => binding.id === 'switchTerminalTab');
  if (!shortcut?.enabled || !shortcut.keys) return null;

  const digit = getShortcutDigit(input);
  if (digit === null) return null;

  return modifiersMatch(parseModifierShortcut(shortcut.keys), input, true) ? digit : null;
}

/** Check if any non-modifier shortcut is explicitly mapped to the given mod+digit combo. */
function isDigitClaimedByOtherShortcut(input: Electron.Input): boolean {
  const shortcuts = getSettings().shortcuts;
  for (const binding of shortcuts) {
    if (binding.id === 'switchTerminalTab' || !binding.enabled) continue;
    const parts = binding.keys.toLowerCase().split('+');
    const lastPart = parts[parts.length - 1];
    if (!/^[1-9]$/.test(lastPart)) continue;
    // Check if the modifier prefix matches and the digit matches the input key
    const parsed = parseModifierShortcut(binding.keys);
    if (modifiersMatch(parsed, input) && lastPart === input.key) return true;
  }
  return false;
}

function registerWindowShortcuts(window: BrowserWindow): void {
  window.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (shortcutRecordingActive) return;

    const digit = getSwitchTerminalTabDigit(input);
    if (digit === null) return;

    // Don't intercept if another shortcut explicitly claims this mod+digit combo
    if (isDigitClaimedByOtherShortcut(input)) return;

    event.preventDefault();
    window.webContents.send('shortcut:switch-terminal-tab', digit);
  });
}

const createWindow = () => {
  const isDark = nativeTheme.shouldUseDarkColors;
  const isMac = process.platform === 'darwin';
  const isWin = process.platform === 'win32';
  const isLinux = process.platform === 'linux';

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 600,
    // Linux: default title bar avoids frameless/titleBarOverlay issues on Ubuntu (X11/Wayland).
    titleBarStyle: isMac ? 'hiddenInset' : isLinux ? 'default' : 'hidden',
    ...(isMac ? { trafficLightPosition: { x: 16, y: 16 } } : {}),
    ...(isWin ? { titleBarOverlay: {
      color: isDark ? '#0c0a09' : '#f1f0ee',
      symbolColor: isDark ? '#e7e5e4' : '#1c1917',
      height: 40,
    } } : {}),
    backgroundColor: isDark ? '#0c0a09' : '#f1f0ee',
    webPreferences: {
      preload: resolvePreloadScript(),
      contextIsolation: true,
      nodeIntegration: false,
      // Avoid subtle preload/renderer issues with the default sandbox in newer Electron builds.
      sandbox: false,
    },
  });

  registerWindowShortcuts(mainWindow);

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    console.error('[main] Renderer did-fail-load', { errorCode, errorDescription, validatedURL });
  });
  mainWindow.webContents.on('preload-error', (_event, preloadPath, err) => {
    console.error('[main] preload-error', preloadPath, err);
  });

  // Load the renderer
  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  // Open DevTools in development
  if (!app.isPackaged) {
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
};

// Register IPC handlers before window creation
registerIpcHandlers(() => mainWindow);

app.whenReady().then(() => {
  // Build and apply the native application menu for all platforms.
  const appMenu = buildAppMenu(() => mainWindow);
  Menu.setApplicationMenu(appMenu);

  // Apply saved theme preference
  const settings = getSettings();
  nativeTheme.themeSource = settings.theme;

  createWindow();

  // Fetch supported models from the SDK at startup
  void initModels(() => mainWindow);

  // Set up auto-updater
  setupAutoUpdater(() => mainWindow);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  flushNow();
  sessionManager.killAll();
  terminalManager.killAll();
});
