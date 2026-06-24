import { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import type { ProviderId } from '../../shared/providers';

interface LoginTerminalProps {
  onComplete: () => void;
  /** Which provider login flow to run (default: claude). */
  provider?: Extract<ProviderId, 'claude' | 'antigravity'>;
  /** Whether to auto-start login on mount (default: true) */
  autoStart?: boolean;
}

export function LoginTerminal({ onComplete, provider = 'claude', autoStart = true }: LoginTerminalProps) {
  const { t } = useTranslation();
  const [running, setRunning] = useState(false);
  const [exited, setExited] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<import('@xterm/xterm').Terminal | null>(null);
  const fitAddonRef = useRef<import('@xterm/addon-fit').FitAddon | null>(null);
  const cleanupRef = useRef<Array<() => void>>([]);

  const startLogin = useCallback(() => {
    setRunning(true);
    setExited(false);

    const api = window.electronAPI;
    const term = terminalRef.current;

    term?.clear();

    const unsubData =
      provider === 'antigravity'
        ? api.onAntigravityLoginData((data) => {
            term?.write(data);
          })
        : api.onCliLoginData((data) => {
            term?.write(data);
          });

    const unsubExit =
      provider === 'antigravity'
        ? api.onAntigravityLoginExit((exitCode) => {
            setRunning(false);
            setExited(true);
            if (exitCode === 0) {
              term?.writeln(`\r\n${t('loginTerminal.loginSuccessful')}`);
              setTimeout(onComplete, 800);
            } else {
              term?.writeln(`\r\n${t('loginTerminal.loginExited', { code: exitCode })}`);
            }
          })
        : api.onCliLoginExit((exitCode) => {
            setRunning(false);
            setExited(true);
            if (exitCode === 0) {
              term?.writeln(`\r\n${t('loginTerminal.loginSuccessful')}`);
              setTimeout(onComplete, 800);
            } else {
              term?.writeln(`\r\n${t('loginTerminal.loginExited', { code: exitCode })}`);
            }
          });

    cleanupRef.current = [unsubData, unsubExit];

    if (provider === 'antigravity') {
      void api.antigravityStartLogin();
    } else {
      void api.cliStartLogin();
    }
  }, [onComplete, provider, t]);

  // Initialize xterm.js
  useEffect(() => {
    let mounted = true;

    async function init() {
      const { Terminal } = await import('@xterm/xterm');
      const { FitAddon } = await import('@xterm/addon-fit');

      if (!mounted || !containerRef.current) return;

      const fitAddon = new FitAddon();
      const term = new Terminal({
        cursorBlink: true,
        fontSize: 12,
        fontFamily: 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace',
        theme: {
          background: '#1a1a1a',
          foreground: '#e0e0e0',
          cursor: '#e0e0e0',
        },
        rows: 12,
        convertEol: true,
        allowProposedApi: true,
      });

      term.loadAddon(fitAddon);
      term.open(containerRef.current);
      fitAddon.fit();

      term.onData((data) => {
        if (provider === 'antigravity') {
          void window.electronAPI.antigravityLoginWrite(data);
        } else {
          void window.electronAPI.cliLoginWrite(data);
        }
      });

      terminalRef.current = term;
      fitAddonRef.current = fitAddon;

      if (autoStart) {
        startLogin();
      }
    }

    void init();

    return () => {
      mounted = false;
      cleanupRef.current.forEach((fn) => fn());
      cleanupRef.current = [];
      if (provider === 'antigravity') {
        void window.electronAPI.antigravityLoginKill();
      } else {
        void window.electronAPI.cliLoginKill();
      }
      terminalRef.current?.dispose();
      terminalRef.current = null;
      fitAddonRef.current = null;
    };
  }, [autoStart, provider, startLogin]);

  useEffect(() => {
    const fitAddon = fitAddonRef.current;
    if (!fitAddon) return;

    const observer = new ResizeObserver(() => {
      try {
        fitAddon.fit();
      } catch {
        /* terminal not ready */
      }
    });

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => observer.disconnect();
  }, []);

  return (
    <div className="space-y-2">
      <div
        ref={containerRef}
        className="rounded-md border border-chrome/40 bg-[#1a1a1a] overflow-hidden"
        style={{ height: 200 }}
      />
      {!running && !exited && (
        <button
          type="button"
          onClick={startLogin}
          className="w-full px-3 py-1.5 rounded-md bg-btn-primary text-content-inverted text-[11px] font-medium hover:bg-btn-primary-hover transition-colors"
        >
          {t('settings.providers.logIn')}
        </button>
      )}
    </div>
  );
}
