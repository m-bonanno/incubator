import { createServer, type Server } from 'node:http';
import { connect, type Socket } from 'node:net';

/** Where each kind of container goes. */
const HOSTS = {
  /** What Claude Code needs to sign in and to answer (its docs on network access). */
  claude: ['api.anthropic.com', 'platform.claude.com', 'claude.ai', 'claude.com'],
  /** From where the packages of a repository are downloaded. */
  npm: ['registry.npmjs.org'],
};
const PORT = 3128;

/**
 * The only way out of the container: a proxy that opens a connection to the hosts of the list, by
 * name, and to no other. It reads nothing of what goes through.
 */
export function createDoor(
  hosts: readonly string[],
  dial: (host: string, port: number) => Socket = (host, port) => connect(port, host),
): Server {
  const open = new Set(hosts.map((host) => `${host}:443`));
  const server = createServer((_request, response) => {
    response.writeHead(403).end();
  });
  server.on('connect', ({ url = '' }, asker: Socket, first: Buffer) => {
    const end = () => asker.destroy();
    asker.on('error', end);
    if (!open.has(url)) {
      asker.end('HTTP/1.1 403 Forbidden\r\n\r\n');
      return;
    }
    const [host = ''] = url.split(':');
    const there = dial(host, 443);
    there.on('error', end);
    asker.on('close', () => there.destroy());
    there.on('connect', () => {
      asker.write('HTTP/1.1 200 Connection established\r\n\r\n');
      there.write(first);
      there.pipe(asker).pipe(there);
    });
  });
  return server;
}

if (import.meta.main) {
  const [, , to] = process.argv;
  createDoor(HOSTS[to === 'npm' ? 'npm' : 'claude']).listen(PORT, '127.0.0.1');
}
