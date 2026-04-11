import { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';

interface LoginTerminalProps {
  onComplete: () => void;
  /** Whether to auto-start login on mount (default: true) */
  autoStart?: boolean;
}

export function LoginTerminal({ onComplete, autoStart = true }: LoginTerminalProps) {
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

    const unsubData = api.onCliLoginData((data) => {
      term?.write(data);
    });

    const unsubExit = api.onCliLoginExit((exitCode) => {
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
    api.cliStartLogin();
  }, [onComplete, t]);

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

      // Forward user keyboard input to the PTY
      term.onData((data) => {
        window.electronAPI.cliLoginWrite(data);
      });

      terminalRef.current = term;
      fitAddonRef.current = fitAddon;

      // Start login after terminal is ready (if autoStart)
      if (autoStart) {
        startLogin();
      }
    }

    init();

    // Resize observer to keep terminal fitted
    const resizeObserver = new ResizeObserver(() => {
      fitAddonRef.current?.fit();
    });
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    return () => {
      mounted = false;
      cleanupRef.current.forEach((fn) => fn());
      window.electronAPI.cliLoginKill();
      resizeObserver.disconnect();
      terminalRef.current?.dispose();
      terminalRef.current = null;
      fitAddonRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="w-full rounded-lg border border-chrome-subtle overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 bg-surface-tertiary border-b border-chrome-subtle">
        <span className="text-xs font-medium text-content-secondary">{t('loginTerminal.title')}</span>
        {running && (
          <span className="flex items-center gap-1.5 text-xs text-content-tertiary">
            <span className="w-1.5 h-1.5 rounded-full bg-semantic-success animate-pulse" />
            {t('loginTerminal.running')}
          </span>
        )}
        {exited && !running && (
          <button
            type="button"
            onClick={startLogin}
            className="text-xs text-content-tertiary hover:text-content-primary transition-colors"
          >
            {t('loginTerminal.retry')}
          </button>
        )}
      </div>
      <div ref={containerRef} className="h-52" />
    </div>
  );
}
