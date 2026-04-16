/**
 * Wrapped re-export of the Claude Agent SDK query function.
 *
 * The SDK resolves `pathToClaudeCodeExecutable` via `createRequire(import.meta.url)` when
 * omitted. After **electron-vite bundles the main process**, `import.meta.url` no longer
 * points at the SDK package, so resolution fails with "Native CLI binary for … not found".
 *
 * This module always injects `pathToClaudeCodeExecutable` to the real **`cli.js`** next to
 * the installed package (and **`app.asar.unpacked`** when packaged — see electron-builder
 * `asarUnpack` for `@anthropic-ai/claude-agent-sdk`).
 *
 * All main-process code must import `query` from this module (or "./sdk")
 * rather than directly from "@anthropic-ai/claude-agent-sdk".
 * Type-only imports from the SDK are fine.
 */
import fs from "fs";
import path from "path";
import { app } from "electron";
import { query as rawQuery } from "@anthropic-ai/claude-agent-sdk";

let cachedCliPath: string | undefined;
let cliPathResolved = false;

function getClaudeCodeCliPath(): string | undefined {
  if (cliPathResolved) return cachedCliPath;
  cliPathResolved = true;

  const sdkEntryPath = require.resolve("@anthropic-ai/claude-agent-sdk");
  let sdkDir = path.dirname(sdkEntryPath);
  if (app.isPackaged) {
    sdkDir = sdkDir.replace("app.asar", "app.asar.unpacked");
  }
  const cliPath = path.join(sdkDir, "cli.js");
  if (!fs.existsSync(cliPath)) {
    if (app.isPackaged) {
      throw new Error(
        `[claude-sdk] Claude CLI not found at "${cliPath}". ` +
          `Ensure electron-builder unpacks node_modules/@anthropic-ai/claude-agent-sdk/**.`,
      );
    }
    cachedCliPath = undefined;
    return undefined;
  }
  cachedCliPath = cliPath;
  return cachedCliPath;
}

type QueryArgs = Parameters<typeof rawQuery>[0];
type QueryOptions = NonNullable<QueryArgs["options"]>;

function withResolvedClaudeCliPath<T extends Record<string, unknown>>(options: T): T {
  const cliPath = getClaudeCodeCliPath();
  if (!cliPath || options.pathToClaudeCodeExecutable) {
    return options;
  }
  return { ...options, pathToClaudeCodeExecutable: cliPath };
}

export function withProjectScopedClaudeCodeOptions<T extends Record<string, unknown>>(options: T): T {
  return withResolvedClaudeCliPath({
    ...options,
    systemPrompt: options.systemPrompt ?? { type: "preset", preset: "claude_code" },
  });
}

export function query(args: QueryArgs): ReturnType<typeof rawQuery> {
  const opts = withResolvedClaudeCliPath({ ...((args.options ?? {}) as QueryOptions) });
  args = { ...args, options: opts };
  return rawQuery(args);
}

/**
 * Fetch the list of supported models from the SDK without starting a real session.
 * Spawns a lightweight query, grabs initializationResult (or supportedModels),
 * and immediately closes it.
 */
export async function fetchSupportedModels(): Promise<
  {
    value: string;
    displayName: string;
    description: string;
    supportsEffort?: boolean;
    supportedEffortLevels?: string[];
    supportsAdaptiveThinking?: boolean;
  }[]
> {
  const q = query({ prompt: "", options: { maxTurns: 0 } });
  try {
    const initResult = await q.initializationResult();
    if (initResult?.models?.length) {
      return initResult.models;
    }
    // Fallback to dedicated method
    const models = await q.supportedModels();
    return models ?? [];
  } finally {
    q.close();
  }
}
