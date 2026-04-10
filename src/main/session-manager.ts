import type { BaseSession } from './base-session';

class SessionManager {
  private sessions = new Map<string, BaseSession>();

  /**
   * Register a pre-built session. Kills any existing session for the same job.
   * The caller is responsible for calling session.start() after registration.
   */
  register(session: BaseSession): BaseSession {
    // Kill existing session for this job if any
    this.kill(session.jobId);

    this.sessions.set(session.jobId, session);

    session.on('close', () => {
      this.sessions.delete(session.jobId);
    });

    return session;
  }

  get(jobId: string): BaseSession | undefined {
    return this.sessions.get(jobId);
  }

  kill(jobId: string): void {
    const session = this.sessions.get(jobId);
    if (session) {
      session.kill();
      this.sessions.delete(jobId);
    }
  }

  killAll(): void {
    for (const session of this.sessions.values()) {
      session.kill();
    }
    this.sessions.clear();
  }

  get activeCount(): number {
    return this.sessions.size;
  }
}

export const sessionManager = new SessionManager();
