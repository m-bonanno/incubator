import { Server, type IncomingMessage } from 'node:http';

// The real one, whose first state comes late: the page is there, with nothing in it yet.
let late = false;
// eslint-disable-next-line @typescript-eslint/unbound-method -- called with its own server below
const { emit } = Server.prototype;
Server.prototype.emit = function (this: Server, name: string | symbol, ...rest: unknown[]) {
  const isFirst = name === 'request' && (rest[0] as IncomingMessage).url === '/api/state' && !late;
  if (!isFirst) return Reflect.apply(emit, this, [name, ...rest]) as boolean;
  late = true;
  setTimeout(() => {
    Reflect.apply(emit, this, [name, ...rest]);
  }, 3_000);
  return true;
};
await import('../../src/engine-entry.ts');
