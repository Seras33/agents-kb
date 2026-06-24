import { CliSession } from './cli-session';
import { resolveCursorCliModel, type ProviderId } from '../shared/providers';
import type { SessionPhase } from './base-session';

  /** Maps canonical display tool names to names used by JobStepHistoryTracker's FILE_TOOLS set. */
const CURSOR_FILE_TOOLS = new Set(['Write', 'Edit', 'NotebookEdit']);

/** Maps Cursor CLI tool keys to canonical display names. */
const CURSOR_TOOL_DISPLAY_NAMES: Record<string, string> = {
  glob: 'Glob',
  grep: 'Grep',
  read: 'Read',
  write: 'Write',
  edit: 'Edit',
  shell: 'Bash',
  create: 'Write',
  createPlan: 'Plan',
  notebookEdit: 'NotebookEdit',
  codebaseSearch: 'Search',
  listDir: 'ListDir',
  parallel: 'Parallel',
  webFetch: 'WebFetch',
  webSearch: 'WebSearch',
  search: 'Search',
  mcp: 'MCP',
  task: 'Task',
  delete: 'Delete',
  rename: 'Rename',
};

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

  // Model — map user-friendly values to CLI slugs (auto/max are not passed)
  const cliModel = resolveCursorCliModel(opts.cursorModel);
  if (cliModel) {
    args.push('--model', cliModel);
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
  /** Full assistant text in dev phase — fallback when stream-json omits `result`. */
  private devTextBuffer = '';
  private summaryEmitted = false;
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
      cliCommand: opts.cliCommand || 'cursor-agent',
      cliArgs: buildCursorArgs(opts),
      env,
    });
    this.phase = opts.phase;

    // One-shot: avoid duplicate plan-text / plan-complete if start() were ever called twice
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
          const content = this.buildToolStartedContent(toolCall);
          this.emitOutput('tool-use', content, { toolName });

          // Capture plan content from createPlanToolCall
          const planText = this.extractCreatePlanContent(toolCall);
          if (planText) {
            this.planBuffer = planText;
            this.emitOutput('plan', planText);
          }

          // Emit pre-tool-call for file-modifying tools so the step history
          // tracker can capture "before" file states (enables diffs & checkpoints).
          if (CURSOR_FILE_TOOLS.has(toolName)) {
            const input = this.extractToolInput(toolCall);
            if (input) this.emit('pre-tool-call', { name: toolName, input });
          }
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
        if (this.phase === 'dev' && !this.summaryEmitted && parsed.subtype === 'success') {
          const fromResult = typeof parsed.result === 'string' ? parsed.result.trim() : '';
          const summary = fromResult || this.devTextBuffer.trim();
          if (summary) {
            this.summaryEmitted = true;
            this.emit('summary-text', summary);
          }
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
    } else {
      this.devTextBuffer += delta;
    }
  }

  /** Extract tool input (args) as { file_path } for step history tracking. */
  private extractToolInput(toolCall: Record<string, unknown>): Record<string, unknown> | null {
    for (const key of Object.keys(toolCall)) {
      if (!key.endsWith('ToolCall')) continue;
      const inner = toolCall[key] as Record<string, unknown> | undefined;
      const args = inner?.args as Record<string, unknown> | undefined;
      if (!args) continue;
      const filePath = args.path ?? args.file_path ?? args.filePath;
      if (typeof filePath === 'string' && filePath.length > 0) {
        return { file_path: filePath };
      }
    }
    return null;
  }

  /** Extract full plan text from a createPlanToolCall, if present. */
  private extractCreatePlanContent(toolCall: Record<string, unknown>): string | undefined {
    const inner = toolCall.createPlanToolCall as Record<string, unknown> | undefined;
    const plan = (inner?.args as Record<string, unknown> | undefined)?.plan;
    if (typeof plan === 'string' && plan.trim()) return plan.trim();
    return undefined;
  }

  /** Extract the tool name from a stream-json tool_call object. */
  private extractToolName(toolCall: Record<string, unknown>): string {
    // Tool calls are keyed like: { writeToolCall: {...}, readToolCall: {...} }
    for (const key of Object.keys(toolCall)) {
      if (key.endsWith('ToolCall')) {
        const raw = key.replace('ToolCall', '');
        return CURSOR_TOOL_DISPLAY_NAMES[raw] ?? raw.charAt(0).toUpperCase() + raw.slice(1);
      }
    }
    return 'Tool';
  }

  /**
   * JSON payload for tool-use rows so StreamingLog can show command / path / pattern
   * (same shape as Claude tool JSON where possible).
   */
  private buildToolStartedContent(toolCall: Record<string, unknown>): string {
    for (const key of Object.keys(toolCall)) {
      if (!key.endsWith('ToolCall')) continue;
      const inner = toolCall[key] as Record<string, unknown> | undefined;
      const args = inner?.args as Record<string, unknown> | undefined;
      if (!args) continue;

      if (key === 'shellToolCall') {
        const cmd = String(args.command ?? '')
          .replace(/\s+/g, ' ')
          .trim();
        if (!cmd) continue;
        const short = cmd.length > 400 ? `${cmd.slice(0, 400)}…` : cmd;
        return JSON.stringify({ command: short });
      }

      if (key === 'createPlanToolCall') {
        const plan = String(args.plan ?? '').trim();
        const headline = plan.split('\n').find((l) => l.trim()) ?? 'Plan';
        return JSON.stringify({ prompt: headline.slice(0, 160) });
      }

      const path = args.path ?? args.file_path ?? args.filePath;
      if (path !== undefined && String(path).length > 0) {
        const p = String(path);
        const pat = args.pattern ?? args.regex;
        if (pat !== undefined) {
          return JSON.stringify({ pattern: String(pat), path: p });
        }
        return JSON.stringify({ file_path: p });
      }

      if (args.pattern !== undefined || args.regex !== undefined) {
        return JSON.stringify({ pattern: String(args.pattern ?? args.regex) });
      }

      if (args.command !== undefined) {
        const cmd = String(args.command)
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 400);
        return JSON.stringify({ command: cmd });
      }
    }
    return '';
  }

  /** Extract a brief result summary from a completed tool call. */
  private extractToolResult(toolCall: Record<string, unknown>): string | undefined {
    for (const key of Object.keys(toolCall)) {
      if (!key.endsWith('ToolCall')) continue;
      const inner = toolCall[key] as Record<string, unknown> | undefined;
      const result = inner?.result as Record<string, unknown> | undefined;
      if (!result) continue;
      const success = result.success as Record<string, unknown> | undefined;
      if (success) {
        if (success.linesCreated !== undefined) {
          return `Created ${success.linesCreated} lines (${success.fileSize ?? '?'} bytes)`;
        }
        if (success.totalLines !== undefined) {
          return `Read ${success.totalLines} lines`;
        }

        const exitCode = success.exitCode as number | undefined;
        const stdout = typeof success.stdout === 'string' ? success.stdout.trim() : '';
        if (exitCode !== undefined || stdout) {
          if (stdout) {
            const preview = stdout.length > 600 ? `${stdout.slice(0, 600)}…` : stdout;
            return exitCode != null && exitCode !== 0
              ? `exit ${exitCode}\n${preview}`
              : preview;
          }
          if (exitCode != null) {
            return `exit ${exitCode}`;
          }
        }
      }

      const errMsg = result.error as string | undefined;
      if (typeof errMsg === 'string' && errMsg.trim()) {
        return errMsg.trim().slice(0, 500);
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
  /** Final assistant text on success (dev / plan runs). */
  result?: string;
  message?: {
    content?: Array<{ text?: string }>;
  };
  tool_call?: Record<string, unknown>;
}
