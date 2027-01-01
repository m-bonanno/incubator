import { once } from 'node:events';
import { createServer, type Server } from 'node:net';
import { setTimeout as wait } from 'node:timers/promises';

const PLACES = 20;

/** Of this computer only, with no file and no port: the system takes it back when its program ends. */
export const addressOf = (name: string): string =>
  process.platform === 'win32' ? `\\\\.\\pipe\\${name}` : `\0${name}`;

export const turnName = (): string => process.env.APP_TURN ?? 'monster-oven-app';

async function listenAt(address: string): Promise<Server | undefined> {
  const server = createServer();
  try {
    await once(server.listen(address), 'listening');
    return server.unref();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EADDRINUSE') return undefined;
    throw error;
  }
}

/**
 * One at a time on this computer, whatever the checkout: apps that open together slow each other
 * down until a test fails. It is a row of places: each one holds its own until the next is free, so
 * nobody passes in front. Gives how to leave.
 */
export async function takeTurn(name = turnName(), waiting?: () => void): Promise<() => void> {
  let held: Server | undefined;
  let told = false;
  for (let at = PLACES - 1; at >= 0;) {
    const next = await listenAt(addressOf(`${name}-${String(at)}`));
    if (next) {
      held?.close();
      held = next;
      at -= 1;
      continue;
    }
    if (!told) waiting?.();
    told = true;
    await wait(300);
  }
  return () => {
    held?.close();
  };
}
