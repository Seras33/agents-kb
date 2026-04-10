import { spawn, ChildProcess } from 'child_process';
import { BaseSession, BaseSessionOptions, SessionPhase } from './base-session';
import type { ProviderId } from '../shared/providers';
import type { OutputEntry } from '../shared/types';

export interface CliSessionOptions extends BaseSessionOptions {
  /** Resolved path to the CLI binary (e.g. 'cursor', 'codex', or a custom path). */
  cliCommand: string;
  /** Arguments to pass to the CLI. */
  cliArgs: string[];
  /** Extra environment variables merged with process.env. */
  env?: Record<string, string | undefined>;
}

/**
 * Shared base for providers that are driven by spawning a CLI child process.
 * Subclasses implement `handleStdout` to parse provider-specific output.
 */
export abstract class CliSession extends BaseSession {
  readonly jobId: string;
  abstract readonly provider: ProviderId;

  protected process: ChildProcess | null = null;
  protected killed = false;

  constructor(protected options: CliSessionOptions) {
    super();
    this.jobId = options.jobId;
  }

  start(): void {
    const env = { ...process.env, ...this.options.env };
    // Remove undefined values
    for (const key of Object.keys(env)) {
      if (env[key] === undefined) delete env[key];
    }

    console.log(`[cli-session] Spawning: ${this.options.cliCommand} ${this.options.cliArgs.join(' ')}`);
    console.log(`[cli-session] CWD: ${this.options.projectPath}`);

    const proc = spawn(this.options.cliCommand, this.options.cliArgs, {
      cwd: this.options.projectPath,
      env,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    this.process = proc;

    proc.stdout?.on('data', (chunk: Buffer) => {
      if (!this.killed) this.handleStdout(chunk.toString());
    });

    proc.stderr?.on('data', (chunk: Buffer) => {
      if (!this.killed) this.handleStderr(chunk.toString());
    });

    proc.on('close', (code) => {
      this.process = null;
      if (!this.killed) {
        this.emit('close', code ?? 0);
      }
    });

    proc.on('error', (err) => {
      this.process = null;
      this.emit('error', err.message);
      this.emit('close', 1);
    });
  }

  kill(): void {
    if (this.killed) return;
    this.killed = true;
    if (this.process) {
      this.process.kill('SIGTERM');
      // Force kill after 5s if still alive
      const forceTimer = setTimeout(() => {
        try { this.process?.kill('SIGKILL'); } catch { /* already dead */ }
      }, 5000);
      this.process.on('close', () => clearTimeout(forceTimer));
    }
  }

  interrupt(): void {
    this.kill();
  }

  get isRunning(): boolean {
    return this.process !== null && !this.killed;
  }

  /** Subclasses parse provider-specific stdout. */
  protected abstract handleStdout(data: string): void;

  /** Default stderr handling — emit as system output. */
  protected handleStderr(data: string): void {
    const trimmed = data.trim();
    if (!trimmed) return;
    this.emitOutput('system', trimmed);
  }

  /** Convenience: emit an OutputEntry. */
  protected emitOutput(type: OutputEntry['type'], content: string, extra?: Partial<OutputEntry>): void {
    this.emit('output', {
      timestamp: new Date().toISOString(),
      type,
      content,
      ...extra,
    } satisfies OutputEntry);
  }

  /** Write to the child process stdin (for interactive CLI responses). */
  protected writeStdin(text: string): void {
    this.process?.stdin?.write(text + '\n');
  }
}
