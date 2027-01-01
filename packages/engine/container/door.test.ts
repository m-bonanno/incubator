import { once } from 'node:events';
import { connect, createServer, type AddressInfo, type Server } from 'node:net';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { createDoor } from './door.ts';

let door: Server;
let there: Server;
let dialled: string[];

const portOf = (server: Server) => (server.address() as AddressInfo).port;

async function listening(server: Server): Promise<Server> {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server;
}

beforeEach(async () => {
  dialled = [];
  there = await listening(createServer((socket) => socket.pipe(socket)));
  door = await listening(
    createDoor(['allowed.example'], (host, port) => {
      dialled.push(`${host}:${String(port)}`);
      return connect(portOf(there), '127.0.0.1');
    }),
  );
});
afterEach(() => {
  door.close();
  there.close();
});

/** What comes back until it has all of `expected`, or the connection ends. */
async function ask(head: string, then = ''): Promise<string> {
  const socket = connect(portOf(door), '127.0.0.1');
  let back = '';
  socket.write(`${head}\r\nHost: made-up\r\n\r\n`);
  socket.on('data', (part: Buffer) => {
    if (back === '' && then !== '') socket.write(then);
    back += part.toString();
    if (then !== '' && back.endsWith(then)) socket.end();
  });
  socket.on('error', () => undefined);
  await once(socket, 'close');
  return back;
}

it('opens a connection to a host of the list, and carries what goes through', async () => {
  const back = await ask('CONNECT allowed.example:443 HTTP/1.1', 'made-up words');
  expect(back).toMatch(/^HTTP\/1\.1 200 .*made-up words$/s);
  expect(dialled).toEqual(['allowed.example:443']);
});

it.each([
  'CONNECT other.example:443 HTTP/1.1',
  'CONNECT allowed.example:80 HTTP/1.1',
  'CONNECT allowed.example.other.example:443 HTTP/1.1',
  'CONNECT 127.0.0.1:443 HTTP/1.1',
  'GET http://allowed.example/ HTTP/1.1',
])('refuses anything else, and reaches nobody: %s', async (head) => {
  const socket = ask(head.startsWith('GET') ? `${head}\r\nConnection: close` : head);
  expect(await socket).toMatch(/^HTTP\/1\.1 403 /);
  expect(dialled).toEqual([]);
});
