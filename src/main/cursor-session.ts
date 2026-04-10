import { CliSession } from './cli-session';
import type { ProviderId } from '../shared/providers';
import type { SessionPhase } from './base-session';

export interface CursorSessionOptions {
  jobId: string;
  projectPath: string;
  prompt: string;
  phase: SessionPhase;
  /** Resolved CLI path (defaults to 'agent'). */
  cliCommand?: string;
  /** Cursor model: 'auto', 'max', specific model name, etc. */
  cursorModel?: string;
  /** CURSOR_API_KEY for headless authentication. */
  cursorApiKey?: string;
}

function buildCursorArgs(opts: CursorSessionOptions): string[] {
  // Non-interactive print mode with force (allow file modifications)
  const args = ['-p', '--force'];

  // Output format: stream-json for real-time progress with partial deltas
  args.push('--output-format', 'stream-json', '--stream-partial-output');

  // Mode: plan or agent (default)
  if (opts.phase === 'plan') {
    args.push('--mode', 'plan');
  }

  // Model
  if (opts.cursorModel && opts.cursorModel !== 'auto') {
    args.push('--model', opts.cursorModel);
  }

  // Prompt goes last
  args.push(opts.prompt);

  return args;
}

/**
 * Session that drives Cursor AI via its CLI (`agent` binary).
 *
 * Spawns: `agent -p --force --output-format stream-json --stream-partial-output "prompt" [--model <model>] [--mode plan]`
 *
 * Output is streamed as JSON lines (stream-json format).
 */
export class CursorSession extends CliSession {
  readonly provider: ProviderId = 'cursor';

  /** Accumulates assistant text for plan extraction in plan phase. */
  private planBuffer = '';
  private readonly phase: SessionPhase;
  private lineBuffer = '';
  /** Tracks accumulated text from partial-output events to compute deltas. */
  private lastAssistantText = '';

  constructor(opts: CursorSessionOptions) {
    const env: Record<string, string | undefined> = {};
    if (opts.cursorApiKey) {
      env.CURSOR_API_KEY = opts.cursorApiKey;
    }

    super({
      jobId: opts.jobId,
      projectPath: opts.projectPath,
      prompt: opts.prompt,
      phase: opts.phase,
      cliCommand: opts.cliCommand || 'agent',
      cliArgs: buildCursorArgs(opts),
      env,
    });
    this.phase = opts.phase;

    // One-shot: avoid duplicate plan-text / plan-complete if start() were ever called twice
    this.once('close', () => {
      if (this.lineBuffer.trim()) {
        this.processLine(this.lineBuffer);
        this.lineBuffer = '';
      }
      if (this.phase === 'plan' && this.planBuffer.trim()) {
        this.emit('plan-text', this.planBuffer.trim());
        this.emit('plan-complete');
      }
    });
  }

  start(): void {
    this.emitOutput('system', `Starting Cursor AI agent...`);
    super.start();
  }

  protected handleStdout(data: string): void {
    // Buffer partial lines — stream-json emits one JSON object per line
    this.lineBuffer += data;
    const lines = this.lineBuffer.split('\n');
    // Keep the last (possibly incomplete) chunk in the buffer
    this.lineBuffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      this.processLine(trimmed);
    }
  }

  private processLine(line: string): void {
    let parsed: StreamJsonEvent;
    try {
      parsed = JSON.parse(line);
    } catch {
      // We use --output-format stream-json, so all meaningful content arrives
      // as JSON. Non-JSON lines are plain-text echoes that Cursor emits
      // alongside the structured stream — skip them to avoid duplicates.
      return;
    }

    switch (parsed.type) {
      case 'system': {
        if (parsed.subtype === 'init' && parsed.model) {
          this.emitOutput('system', `Model: ${parsed.model}`);
        }
        break;
      }

      case 'assistant': {
        const text = parsed.message?.content?.[0]?.text;
        if (text) {
          this.appendAssistantText(text);
        }
        break;
      }

      case 'tool_call': {
        if (parsed.subtype === 'started') {
          // New tool round: following assistant chunks are not a prefix of pre-tool text
          this.lastAssistantText = '';
          const toolCall = parsed.tool_call || {};
          const toolName = this.extractToolName(toolCall);
          const toolPath = this.extractToolPath(toolCall);
          const detail = toolPath ? `${toolName}: ${toolPath}` : toolName;
          this.emitOutput('tool-use', detail, { toolName });
        } else if (parsed.subtype === 'completed') {
          const toolCall = parsed.tool_call || {};
          const toolName = this.extractToolName(toolCall);
          const result = this.extractToolResult(toolCall);
          if (result) {
            this.emitOutput('tool-use', result, { toolName });
          }
        }
        break;
      }

      case 'result': {
        if (parsed.duration_ms !== undefined) {
          this.emitOutput('system', `Completed in ${(parsed.duration_ms / 1000).toFixed(1)}s`);
        }
        break;
      }
    }
  }

  /**
   * Cursor interleaves raw incremental chunks with full snapshots (model_call_id).
   * Empty-string prefix is special: "".startsWith("") is true for any text, so we must
   * not use startsWith/slice until we have a non-empty previous snapshot.
   */
  private appendAssistantText(text: string): void {
    if (!text) return;

    const prev = this.lastAssistantText;
    if (text === prev) return;

    const normEq =
      prev.length > 0 &&
      text.length === prev.length &&
      text.normalize('NFC') === prev.normalize('NFC');
    if (normEq) {
      this.lastAssistantText = text;
      return;
    }

    if (prev === '') {
      this.lastAssistantText = text;
      this.emitAssistantDelta(text);
      return;
    }

    if (text.startsWith(prev)) {
      const delta = text.slice(prev.length);
      this.lastAssistantText = text;
      this.emitAssistantDelta(delta);
      return;
    }

    if (prev.startsWith(text)) {
      this.lastAssistantText = text;
      return;
    }

    this.lastAssistantText = prev + text;
    this.emitAssistantDelta(text);
  }

  private emitAssistantDelta(delta: string): void {
    if (!delta) return;
    this.emitOutput('text', delta);
    if (this.phase === 'plan') {
      this.planBuffer += delta;
    }
  }

  /** Extract the tool name from a stream-json tool_call object. */
  private extractToolName(toolCall: Record<string, unknown>): string {
    // Tool calls are keyed like: { writeToolCall: {...}, readToolCall: {...} }
    for (const key of Object.keys(toolCall)) {
      if (key.endsWith('ToolCall')) {
        return key.replace('ToolCall', '');
      }
    }
    return 'tool';
  }

  /** Extract file path from a tool call if available. */
  private extractToolPath(toolCall: Record<string, unknown>): string | undefined {
    for (const key of Object.keys(toolCall)) {
      if (key.endsWith('ToolCall')) {
        const inner = toolCall[key] as Record<string, unknown> | undefined;
        const args = inner?.args as Record<string, unknown> | undefined;
        return (args?.path as string) || undefined;
      }
    }
    return undefined;
  }

  /** Extract a brief result summary from a completed tool call. */
  private extractToolResult(toolCall: Record<string, unknown>): string | undefined {
    for (const key of Object.keys(toolCall)) {
      if (!key.endsWith('ToolCall')) continue;
      const inner = toolCall[key] as Record<string, unknown> | undefined;
      const result = inner?.result as Record<string, unknown> | undefined;
      if (!result) continue;
      const success = result.success as Record<string, unknown> | undefined;
      if (!success) continue;

      if (success.linesCreated !== undefined) {
        return `Created ${success.linesCreated} lines (${success.fileSize ?? '?'} bytes)`;
      }
      if (success.totalLines !== undefined) {
        return `Read ${success.totalLines} lines`;
      }
    }
    return undefined;
  }

  protected handleStderr(data: string): void {
    const trimmed = data.trim();
    if (!trimmed) return;
    // Cursor may emit progress/status on stderr
    this.emitOutput('system', trimmed);
  }
}

/* ─── stream-json event types (subset) ─── */

interface StreamJsonEvent {
  type: 'system' | 'assistant' | 'tool_call' | 'result';
  subtype?: string;
  model?: string;
  duration_ms?: number;
  message?: {
    content?: Array<{ text?: string }>;
  };
  tool_call?: Record<string, unknown>;
}
