import { EventEmitter } from 'events';
import type { ProviderId } from '../shared/providers';
import type { OutputEntry, PendingQuestion, ThinkingMode, PermissionMode, JobImage } from '../shared/types';

export type SessionPhase = 'plan' | 'dev';

/**
 * Minimal options shared by every provider session.
 * Provider-specific sessions extend this with their own fields.
 */
export interface BaseSessionOptions {
  jobId: string;
  projectPath: string;
  prompt: string;
  phase: SessionPhase;
  sessionId?: string;
  model?: string;
}

/**
 * Abstract session that every provider must implement.
 *
 * Events (all providers):
 *   output(entry: OutputEntry)   — streaming output for the UI
 *   close(code: number)          — session ended
 *   error(message: string)       — fatal error
 *
 * Events (optional, Claude-specific unless a CLI provider emits them):
 *   session-id(id: string)
 *   raw-message(msg: RawMessage)
 *   context-update({ inputTokens, contextWindow })
 *   needs-input(question: PendingQuestion)
 *   plan-text(text: string)
 *   plan-complete()
 *   summary-text(text: string)
 *   pre-tool-call({ name, input })
 *   user-message-uuid(uuid: string)
 *   supported-models(models[])
 *   skills(skills[])
 *   account-info(info)
 */
export abstract class BaseSession extends EventEmitter {
  abstract readonly jobId: string;
  abstract readonly provider: ProviderId;

  abstract start(): void;
  abstract kill(): void;
  abstract interrupt(): void;
  abstract get isRunning(): boolean;

  /** Token usage — providers without tracking return zeroes. */
  get tokenUsage(): { inputTokens: number; outputTokens: number; contextWindow: number } {
    return { inputTokens: 0, outputTokens: 0, contextWindow: 0 };
  }

  /**
   * Respond to a pending question / permission prompt.
   * Only meaningful for sessions that block on user input (Claude SDK).
   * CLI sessions override to write to stdin if applicable.
   */
  sendResponse(_answers: Record<string, string>): void {
    // Default no-op
  }

  /** User message UUIDs for file checkpointing (Claude-only). */
  get userMessages(): string[] {
    return [];
  }

  /** Rewind files to a checkpoint (Claude-only). */
  async rewindFiles(
    _userMessageId: string,
    _options?: { dryRun?: boolean },
  ): Promise<{ canRewind: boolean; error?: string; filesChanged?: string[]; insertions?: number; deletions?: number }> {
    return { canRewind: false, error: 'Not supported by this provider' };
  }
}
