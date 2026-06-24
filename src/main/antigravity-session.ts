import * as nodePty from 'node-pty';
import { BaseSession } from './base-session';
import type { SessionPhase } from './base-session';
import type { ProviderId } from '../shared/providers';
import type { PermissionMode } from '../shared/types';

export interface AntigravitySessionOptions {
  jobId: string;
  projectPath: string;
  prompt: string;
  phase: SessionPhase;
  cliCommand?: string;
  antigravityModel?: string;
  permissionMode?: PermissionMode;
}

/** Strip ANSI escapes and TUI spinner noise from agy PTY output. */
function stripAgyTuiNoise(raw: string): string {
  let text = raw.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '');
  text = text.replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '');

  const lines = text.split('\n');
  const cleaned = lines.map((line) => {
    if (line.includes('\r')) {
      const parts = line.split('\r');
      return parts[parts.length - 1] ?? '';
    }
    return line;
  });

  return cleaned.join('\n');
}

function buildAntigravityArgs(opts: AntigravitySessionOptions): string[] {
  const args: string[] = [];

  const mode = opts.permissionMode ?? 'auto';
  if (mode === 'bypassPermissions' || mode === 'dontAsk') {
    args.push('--dangerously-skip-permissions');
  }

  args.push('--print-timeout', '45m');
  args.push('-p', opts.prompt);
  return args;
}

function buildEffectivePrompt(opts: AntigravitySessionOptions): string {
  if (opts.phase === 'plan') {
    return `You are in read-only planning mode. Produce a detailed implementation plan only — do not modify files or run destructive commands.\n\n${opts.prompt}`;
  }
  return opts.prompt;
}

/**
 * Session that drives Google Antigravity CLI via a pseudo-terminal.
 *
 * `agy -p` requires a TTY — spawning through node-pty avoids the silent stdout
 * drop that occurs when stdout is a pipe (see google-antigravity/antigravity-cli#76).
 */
export class AntigravitySession extends BaseSession {
  readonly provider: ProviderId = 'antigravity';
  readonly jobId: string;

  private pty: nodePty.IPty | null = null;
  private killed = false;
  private readonly phase: SessionPhase;
  private rawBuffer = '';
  private emittedLength = 0;
  private planBuffer = '';
  private devTextBuffer = '';
  private summaryEmitted = false;

  constructor(private options: AntigravitySessionOptions) {
    super();
    this.jobId = options.jobId;
    this.phase = options.phase;
  }

  start(): void {
    const cliCommand = this.options.cliCommand || 'agy';
    const prompt = buildEffectivePrompt(this.options);
    const args = buildAntigravityArgs({ ...this.options, prompt });

    this.emit('output', {
      timestamp: new Date().toISOString(),
      type: 'system',
      content: 'Starting Antigravity agent...',
    });

    console.log(`[antigravity-session] Spawning PTY: ${cliCommand} ${args.join(' ')}`);
    console.log(`[antigravity-session] CWD: ${this.options.projectPath}`);

    this.pty = nodePty.spawn(cliCommand, args, {
      name: process.platform === 'win32' ? 'windows-terminal' : 'xterm-256color',
      cols: 120,
      rows: 40,
      cwd: this.options.projectPath,
      env: { ...process.env, PATH: process.env.PATH } as Record<string, string>,
    });

    this.pty.onData((data) => this.handlePtyData(data));
    this.pty.onExit(({ exitCode }) => {
      this.pty = null;
      this.flushRemainingOutput();
      if (this.phase === 'plan' && this.planBuffer.trim()) {
        this.emit('plan-text', this.planBuffer.trim());
        this.emit('plan-complete');
      }
      if (this.phase === 'dev' && !this.summaryEmitted && exitCode === 0) {
        const summary = this.devTextBuffer.trim();
        if (summary) {
          this.summaryEmitted = true;
          this.emit('summary-text', summary);
        }
      }
      if (!this.killed) {
        this.emit('close', exitCode ?? 0);
      }
    });
  }

  private handlePtyData(data: string): void {
    this.rawBuffer += data;
    const cleaned = stripAgyTuiNoise(this.rawBuffer);
    if (cleaned.length <= this.emittedLength) return;

    const delta = cleaned.slice(this.emittedLength);
    this.emittedLength = cleaned.length;

    const trimmed = delta.trim();
    if (!trimmed) return;

    this.emit('output', {
      timestamp: new Date().toISOString(),
      type: 'text',
      content: delta,
    });

    if (this.phase === 'plan') {
      this.planBuffer += delta;
    } else {
      this.devTextBuffer += delta;
    }
  }

  private flushRemainingOutput(): void {
    const cleaned = stripAgyTuiNoise(this.rawBuffer);
    if (cleaned.length > this.emittedLength) {
      const delta = cleaned.slice(this.emittedLength);
      this.emittedLength = cleaned.length;
      if (delta.trim()) {
        if (this.phase === 'plan') {
          this.planBuffer += delta;
        } else {
          this.devTextBuffer += delta;
        }
      }
    }
  }

  kill(): void {
    if (this.killed) return;
    this.killed = true;
    this.pty?.kill();
    this.pty = null;
  }

  interrupt(): void {
    this.kill();
  }

  get isRunning(): boolean {
    return this.pty !== null && !this.killed;
  }
}
