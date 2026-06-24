import { CliSession } from './cli-session';
import type { ProviderId } from '../shared/providers';
import { resolveCodexCliModel } from '../shared/codex-models';
import type { SessionPhase } from './base-session';
import type { PermissionMode } from '../shared/types';

export interface CodexSessionOptions {
  jobId: string;
  projectPath: string;
  prompt: string;
  phase: SessionPhase;
  /** Resolved CLI path (defaults to 'codex'). */
  cliCommand?: string;
  /** Codex model slug; omit or 'auto' for CLI default. */
  codexModel?: string;
  permissionMode?: PermissionMode;
}

function buildCodexArgs(opts: CodexSessionOptions): string[] {
  const args = ['exec', '--json', '--skip-git-repo-check'];

  const cliModel = resolveCodexCliModel(opts.codexModel);
  if (cliModel) {
    args.push('--model', cliModel);
  }

  const mode = opts.permissionMode ?? 'auto';

  if (opts.phase === 'plan') {
    args.push('--sandbox', 'read-only');
    args.push('--ask-for-approval', 'on-request');
  } else if (mode === 'bypassPermissions') {
    args.push('--dangerously-bypass-approvals-and-sandbox');
  } else if (mode === 'dontAsk') {
    args.push('--sandbox', 'workspace-write');
    args.push('--ask-for-approval', 'never');
  } else {
    args.push('--sandbox', 'workspace-write');
    args.push('--ask-for-approval', 'on-request');
  }

  args.push(opts.prompt);
  return args;
}

/**
 * Session that drives OpenAI Codex CLI via `codex exec --json`.
 *
 * Requires OPENAI_API_KEY in the environment (checked at provider-health level).
 */
export class CodexSession extends CliSession {
  readonly provider: ProviderId = 'codex';

  private planBuffer = '';
  private devTextBuffer = '';
  private summaryEmitted = false;
  private readonly phase: SessionPhase;
  private lineBuffer = '';
  private lastAssistantText = '';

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

    this.once('close', (code: number) => {
      if (this.lineBuffer.trim()) {
        this.processLine(this.lineBuffer);
        this.lineBuffer = '';
      }
      if (this.phase === 'plan' && this.planBuffer.trim()) {
        this.emit('plan-text', this.planBuffer.trim());
        this.emit('plan-complete');
      }
      if (this.phase === 'dev' && !this.summaryEmitted && code === 0) {
        const fallback = this.devTextBuffer.trim();
        if (fallback) {
          this.summaryEmitted = true;
          this.emit('summary-text', fallback);
        }
      }
    });
  }

  start(): void {
    this.emitOutput('system', 'Starting OpenAI Codex agent...');
    super.start();
  }

  protected handleStdout(data: string): void {
    this.lineBuffer += data;
    const lines = this.lineBuffer.split('\n');
    this.lineBuffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      this.processLine(trimmed);
    }
  }

  private processLine(line: string): void {
    let parsed: CodexJsonEvent;
    try {
      parsed = JSON.parse(line);
    } catch {
      return;
    }

    switch (parsed.type) {
      case 'thread.started':
        break;

      case 'turn.started':
        this.lastAssistantText = '';
        break;

      case 'turn.completed': {
        const usage = parsed.usage;
        if (usage?.output_tokens != null) {
          this.emitOutput('system', `Tokens: ${usage.input_tokens ?? '?'} in / ${usage.output_tokens} out`);
        }
        if (this.phase === 'dev' && !this.summaryEmitted) {
          const summary = this.devTextBuffer.trim();
          if (summary) {
            this.summaryEmitted = true;
            this.emit('summary-text', summary);
          }
        }
        break;
      }

      case 'turn.failed': {
        const err = parsed.error?.message || 'Codex turn failed';
        this.emitOutput('error', err);
        break;
      }

      case 'item.started':
        this.handleItemStarted(parsed.item);
        break;

      case 'item.completed':
        this.handleItemCompleted(parsed.item);
        break;

      case 'item.updated':
        this.handleItemUpdated(parsed.item);
        break;

      case 'error':
        this.emitOutput('error', parsed.message || 'Codex error');
        break;

      default:
        break;
    }
  }

  private handleItemStarted(item: CodexItem | undefined): void {
    if (!item) return;

    if (item.type === 'command_execution') {
      const cmd = String(item.command ?? '').replace(/\s+/g, ' ').trim();
      if (cmd) {
        this.emitOutput('tool-use', JSON.stringify({ command: cmd.slice(0, 400) }), { toolName: 'Bash' });
      }
      return;
    }

    if (item.type === 'file_change') {
      const path = item.path ?? item.file_path;
      if (path) {
        this.emit('pre-tool-call', { name: 'Write', input: { file_path: path } });
        this.emitOutput('tool-use', JSON.stringify({ file_path: path }), { toolName: 'Write' });
      }
    }
  }

  private handleItemCompleted(item: CodexItem | undefined): void {
    if (!item) return;

    switch (item.type) {
      case 'agent_message': {
        const text = String(item.text ?? '').trim();
        if (text) {
          this.appendAssistantText(text);
          if (this.phase === 'dev' && !this.summaryEmitted) {
            this.summaryEmitted = true;
            this.emit('summary-text', text);
          }
        }
        break;
      }

      case 'command_execution': {
        const output = String(item.aggregated_output ?? '').trim();
        const exitCode = item.exit_code;
        if (output || exitCode != null) {
          const preview = output.length > 600 ? `${output.slice(0, 600)}…` : output;
          const content =
            exitCode != null && exitCode !== 0
              ? `exit ${exitCode}${preview ? `\n${preview}` : ''}`
              : preview;
          if (content) {
            this.emitOutput('tool-use', content, { toolName: 'Bash' });
          }
        }
        break;
      }

      case 'file_change': {
        const path = item.path ?? item.file_path;
        if (path) {
          this.emitOutput('tool-use', `Updated ${path}`, { toolName: 'Write' });
        }
        break;
      }

      case 'web_search': {
        const query = item.query ?? item.text;
        if (query) {
          this.emitOutput('tool-use', JSON.stringify({ query: String(query) }), { toolName: 'WebSearch' });
        }
        break;
      }

      case 'mcp_tool_call': {
        const name = item.tool_name ?? item.name ?? 'MCP';
        this.emitOutput('tool-use', JSON.stringify({ tool: name }), { toolName: 'MCP' });
        break;
      }

      case 'todo_list':
      case 'plan_update': {
        const plan = item.plan ?? item.text;
        if (typeof plan === 'string' && plan.trim()) {
          if (this.phase === 'plan') {
            this.planBuffer = plan.trim();
            this.emitOutput('plan', plan.trim());
          } else {
            this.emitOutput('system', plan.trim().slice(0, 500));
          }
        }
        break;
      }

      default:
        break;
    }
  }

  private handleItemUpdated(item: CodexItem | undefined): void {
    if (!item) return;
    if (item.type === 'todo_list' || item.type === 'plan_update') {
      const plan = item.plan ?? item.text;
      if (typeof plan === 'string' && plan.trim() && this.phase === 'plan') {
        this.planBuffer = plan.trim();
        this.emitOutput('plan', plan.trim());
      }
    }
  }

  private appendAssistantText(text: string): void {
    if (!text) return;

    const prev = this.lastAssistantText;
    if (text === prev) return;

    if (prev === '' || !text.startsWith(prev)) {
      this.lastAssistantText = prev ? prev + text : text;
      this.emitAssistantDelta(prev === '' ? text : text.startsWith(prev) ? text.slice(prev.length) : text);
      return;
    }

    const delta = text.slice(prev.length);
    this.lastAssistantText = text;
    this.emitAssistantDelta(delta);
  }

  private emitAssistantDelta(delta: string): void {
    if (!delta) return;
    this.emitOutput('text', delta);
    if (this.phase === 'plan') {
      this.planBuffer += delta;
    } else {
      this.devTextBuffer += delta;
    }
  }

  protected handleStderr(data: string): void {
    const trimmed = data.trim();
    if (!trimmed) return;
    if (trimmed.includes('Reconnecting')) return;
    this.emitOutput('system', trimmed);
  }
}

interface CodexJsonEvent {
  type: string;
  message?: string;
  usage?: { input_tokens?: number; output_tokens?: number; reasoning_output_tokens?: number };
  error?: { message?: string };
  item?: CodexItem;
}

interface CodexItem {
  id?: string;
  type?: string;
  text?: string;
  command?: string;
  aggregated_output?: string;
  exit_code?: number | null;
  path?: string;
  file_path?: string;
  query?: string;
  plan?: string;
  tool_name?: string;
  name?: string;
}
