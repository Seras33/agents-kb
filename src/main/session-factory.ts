import type { BaseSession, SessionPhase } from './base-session';
import { ClaudeSession, ClaudeSessionOptions } from './claude-session';
import { CursorSession, CursorSessionOptions } from './cursor-session';
import { CodexSession, CodexSessionOptions } from './codex-session';
import { AntigravitySession, AntigravitySessionOptions } from './antigravity-session';
import type { ProviderId, ProviderSettings } from '../shared/providers';
import { resolveProviderCliPath } from './discover-cli-path';
import type { JobImage, ThinkingMode, PermissionMode } from '../shared/types';
import { CAVEMAN_PROMPT_PREFIX } from '../shared/caveman';

/**
 * All the fields that startSession can pass to the factory.
 * The factory picks the relevant subset for each provider.
 */
export interface CreateSessionParams {
  jobId: string;
  projectPath: string;
  prompt: string;
  phase: SessionPhase;
  provider: ProviderId;
  providerSettings?: ProviderSettings;
  // Claude-specific
  sessionId?: string;
  images?: JobImage[];
  model?: string;
  thinkingMode?: ThinkingMode;
  effort?: string;
  permissionMode?: PermissionMode;
  allowedTools?: string[];
  // Cursor-specific
  cursorModel?: string;
  /** Codex-specific */
  codexModel?: string;
  /** Antigravity-specific */
  antigravityModel?: string;
  /** When true, non-Claude providers get caveman instructions prepended to the prompt (Claude uses ~/.claude/skills/caveman). */
  cavemanMode?: boolean;
}

// Caveman mode disabled — always return prompt unchanged.
function applyCavemanToPrompt(prompt: string, _provider: ProviderId, _cavemanMode?: boolean): string {
  return prompt;
}

/** Resolve the CLI command for a provider, respecting custom path overrides and auto-discovery. */
function resolveCliCommand(provider: ProviderId, providerSettings?: ProviderSettings): string {
  const custom = providerSettings?.customPaths?.[provider];
  return resolveProviderCliPath(provider, custom);
}

/**
 * Create a session for the given provider.
 * Returns a BaseSession subclass ready to be registered with the SessionManager.
 */
export function createSession(params: CreateSessionParams): BaseSession {
  const prompt = applyCavemanToPrompt(params.prompt, params.provider, params.cavemanMode);
  switch (params.provider) {
    case 'claude':
      return new ClaudeSession({
        jobId: params.jobId,
        projectPath: params.projectPath,
        prompt,
        phase: params.phase,
        sessionId: params.sessionId,
        images: params.images,
        model: params.model,
        thinkingMode: params.thinkingMode,
        effort: params.effort,
        permissionMode: params.permissionMode,
        allowedTools: params.allowedTools,
      } satisfies ClaudeSessionOptions);

    case 'cursor':
      return new CursorSession({
        jobId: params.jobId,
        projectPath: params.projectPath,
        prompt,
        phase: params.phase,
        cliCommand: resolveCliCommand('cursor', params.providerSettings),
        cursorModel: params.cursorModel,
        cursorApiKey: params.providerSettings?.cursorApiKey,
      } satisfies CursorSessionOptions);

    case 'codex':
      return new CodexSession({
        jobId: params.jobId,
        projectPath: params.projectPath,
        prompt,
        phase: params.phase,
        cliCommand: resolveCliCommand('codex', params.providerSettings),
        codexModel: params.codexModel ?? params.providerSettings?.codexModel,
        permissionMode: params.permissionMode,
      } satisfies CodexSessionOptions);

    case 'antigravity':
      return new AntigravitySession({
        jobId: params.jobId,
        projectPath: params.projectPath,
        prompt,
        phase: params.phase,
        cliCommand: resolveCliCommand('antigravity', params.providerSettings),
        antigravityModel: params.antigravityModel ?? params.providerSettings?.antigravityModel,
        permissionMode: params.permissionMode,
      } satisfies AntigravitySessionOptions);

    default:
      throw new Error(`Unknown provider: ${params.provider}`);
  }
}
