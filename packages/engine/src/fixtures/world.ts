import { once } from 'node:events';
import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export type How = 'at once' | 'late' | 'never' | 'cannot tell' | 'closed';

export interface World {
  readonly url: string;
  /** How it answers from now on. */
  answers: How;
  /** Whether it says that nothing happened, whatever did. */
  lies: boolean;
  /** How many acts were done for each decision. */
  readonly count: (decision: string) => number;
  readonly asked: () => number;
  /** How many acts it was asked for and has not done yet. */
  readonly owes: () => number;
  /** Does them, and answers. */
  readonly doLate: () => void;
  readonly close: () => Promise<void>;
}

/** A made-up world, outside the process that is killed. */
export async function openWorld(): Promise<World> {
  const done: { readonly act: string; readonly decision: string }[] = [];
  const late: (() => void)[] = [];
  let asked = 0;

  const server = createServer((request, response: ServerResponse) => {
    const { pathname, searchParams } = new URL(request.url ?? '/', 'http://world');
    const act = searchParams.get('act') ?? '';
    const say = (answer: unknown) => {
      response.end(JSON.stringify(answer));
    };
    if (pathname === '/ask') {
      asked++;
      if (world.answers === 'closed') request.socket.destroy();
      else if (world.answers === 'cannot tell') say('cannot tell');
      else say({ happened: !world.lies && done.some((one) => one.act === act) });
      return;
    }
    const doIt = () => done.push({ act, decision: searchParams.get('decision') ?? '' });
    if (world.answers === 'late') {
      late.push(() => {
        doIt();
        say({ outcome: 'done' });
      });
      return;
    }
    doIt();
    if (world.answers === 'closed') request.socket.destroy();
    else if (world.answers !== 'never') say({ outcome: 'done' });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');

  const world: World = {
    url: `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`,
    answers: 'at once',
    lies: false,
    count: (decision) => done.filter((one) => one.decision === decision).length,
    asked: () => asked,
    owes: () => late.length,
    doLate: () => {
      for (const doIt of late.splice(0)) doIt();
    },
    close: async () => {
      server.closeAllConnections();
      server.close();
      await once(server, 'close');
    },
  };
  return world;
}
