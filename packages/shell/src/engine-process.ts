/** What is used of Electron's UtilityProcess. */
export interface EngineChild {
  readonly pid?: number | undefined;
  once(event: 'message', listener: (message: unknown) => void): unknown;
  once(event: 'exit', listener: (code: number) => void): unknown;
}

export interface EngineAddress {
  readonly port: number;
  readonly secret: string;
}

export type Ending = 'asked' | 'forced' | 'by itself' | 'not ended';

export interface FollowedEngine {
  readonly ready: Promise<EngineAddress>;
  readonly ended: Promise<number>;
  readonly stop: () => Promise<Ending>;
}

const LIMITS = {
  // The first start after an install is slow: never tuned on a warm one.
  readyMs: 30_000,
  stopMs: 5_000,
  // After a kill, Electron on Windows was seen to tell the end up to 5.5 s later.
  exitMs: 10_000,
};

/** To be called as the process starts, before any of its events can be lost. */
export function followEngine(child: EngineChild, limits = LIMITS): FollowedEngine {
  const ready = Promise.withResolvers<EngineAddress>();
  const ended = Promise.withResolvers<number>();
  let asked = false;
  let forced = false;

  // Not UtilityProcess.kill(), which on Linux only sends SIGTERM.
  function force(): void {
    forced = true;
    if (child.pid === undefined) return;
    try {
      process.kill(child.pid, 'SIGKILL');
    } catch {
      // It ended meanwhile: `exit` says so.
    }
  }

  const silent = setTimeout(() => {
    ready.reject(new Error(`no answer within ${String(limits.readyMs / 1000)} s`));
    force();
  }, limits.readyMs);
  child.once('message', (message) => {
    clearTimeout(silent);
    ready.resolve(message as EngineAddress);
  });
  child.once('exit', (code) => {
    clearTimeout(silent);
    ready.reject(new Error(`it ended with code ${String(code)}`));
    ended.resolve(code);
  });
  // Its failure can come when nobody waits for it any more.
  ready.promise.catch(() => undefined);

  async function ask(): Promise<void> {
    const { port, secret } = await ready.promise;
    asked = true;
    await fetch(`http://127.0.0.1:${String(port)}/api/stop`, {
      method: 'POST',
      headers: { authorization: `Bearer ${secret}` },
    });
  }

  async function endsWithin(ms: number): Promise<boolean> {
    const late = Promise.withResolvers<false>();
    const timer = setTimeout(late.resolve, ms, false);
    const inTime = await Promise.race([ended.promise.then(() => true), late.promise]);
    clearTimeout(timer);
    return inTime;
  }

  return {
    ready: ready.promise,
    ended: ended.promise,
    async stop() {
      // Whether it ends is what counts, not what it answers.
      ask().catch(() => undefined);
      if (!(await endsWithin(limits.stopMs))) {
        force();
        if (!(await endsWithin(limits.exitMs))) return 'not ended';
      }
      if (forced) return 'forced';
      return asked ? 'asked' : 'by itself';
    },
  };
}
