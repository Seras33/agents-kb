import { CliSession, CliSessionOptions } from './cli-session';
import type { ProviderId } from '../shared/providers';
import type { SessionPhase } from './base-session';

export interface CodexSessionOptions {
  jobId: string;
  projectPath: string;
  prompt: string;
  phase: SessionPhase;
  /** Resolved CLI path (defaults to 'codex'). */
  cliCommand?: string;
  /** Whether to run in full-auto mode (no confirmation prompts). */
  fullAuto?: boolean;
}

function buildCodexArgs(opts: CodexSessionOptions): string[] {
  const args: string[] = [];

  // Prompt
  args.push('--prompt', opts.prompt);

  // Full-auto mode skips confirmations (analogous to Claude's bypassPermissions)
  if (opts.fullAuto) {
    args.push('--full-auto');
  }

  return args;
}

/**
 * Session that drives OpenAI Codex CLI.
 *
 * Spawns: `codex --prompt "..." [--full-auto]`
 *
 * Requires OPENAI_API_KEY in the environment (checked at provider-health level).
 */
export class CodexSession extends CliSession {
  readonly provider: ProviderId = 'codex';

  /** Accumulates text for plan extraction in plan phase. */
  private planBuffer = '';
  private readonly phase: SessionPhase;
  private lineBuffer = '';

  constructor(opts: CodexSessionOptions) {
    super({
      jobId: opts.jobId,
      projectPath: opts.projectPath,
      prompt: opts.prompt,
      phase: opts.phase,
      cliCommand: opts.cliCommand || 'codex',
      cliArgs: buildCodexArgs(opts),
      env: {
        OPENAI_API_KEY: process.env.OPENAI_API_KEY,
      },
    });
    this.phase = opts.phase;
  }

  start(): void {
    this.emitOutput('system', `Starting OpenAI Codex agent...`);
    super.start();

    // When the process closes, emit plan text if we were in plan phase
    this.on('close', () => {
      if (this.phase === 'plan' && this.planBuffer.trim()) {
        this.emit('plan-text', this.planBuffer.trim());
        this.emit('plan-complete');
      }
    });
  }

  protected handleStdout(data: string): void {
    // Buffer partial lines and emit complete lines
    this.lineBuffer += data;
    const lines = this.lineBuffer.split('\n');
    this.lineBuffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trimEnd();
      if (!trimmed) continue;

      this.emitOutput('text', trimmed);

      if (this.phase === 'plan') {
        this.planBuffer += trimmed + '\n';
      }
    }
  }

  protected handleStderr(data: string): void {
    const trimmed = data.trim();
    if (!trimmed) return;
    this.emitOutput('system', trimmed);
  }
}
