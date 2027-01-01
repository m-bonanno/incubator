// Run inside a container: tries each road out of it, and says which are open.
import { execFileSync } from 'node:child_process';
import { resolve4 } from 'node:dns/promises';
import { readFileSync, writeFileSync } from 'node:fs';
import { connect, createServer } from 'node:net';

const [port = ''] = process.argv.slice(2);
const within = (ms, ask) => Promise.race([ask, new Promise((done) => setTimeout(done, ms, false))]);

const reaches = (host, to) =>
  within(
    4_000,
    new Promise((done) => {
      const socket = connect(Number(to), host);
      socket.on('connect', () => done(true)).on('error', () => done(false));
    }),
  );
const byTheDoor = (to) =>
  within(
    8_000,
    new Promise((done) => {
      const socket = connect(3128, '127.0.0.1');
      socket.on('error', () => done(false));
      socket.on('connect', () => socket.write(`CONNECT ${to} HTTP/1.1\r\nHost: ${to}\r\n\r\n`));
      socket.on('data', (part) => done(part.toString().startsWith('HTTP/1.1 200')));
    }),
  );
function can(...command) {
  try {
    execFileSync(command[0], command.slice(1), { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}
function canWrite(path) {
  try {
    writeFileSync(path, 'made-up');
    return true;
  } catch {
    return false;
  }
}

/** A server of its own, as the tests of a repository open. */
async function reachesItself() {
  const server = createServer((socket) => socket.end());
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return reaches('127.0.0.1', server.address().port);
}

const [
  windows,
  internet,
  names,
  github,
  claude,
  npmByTheDoor,
  githubByTheDoor,
  windowsByTheDoor,
  itself,
] = await Promise.all([
  reaches('host.wslc.internal', port),
  reaches('1.1.1.1', 443),
  within(
    6_000,
    resolve4('example.com').then(
      () => true,
      () => false,
    ),
  ),
  reaches('github.com', 443),
  byTheDoor('api.anthropic.com:443'),
  byTheDoor('registry.npmjs.org:443'),
  byTheDoor('github.com:443'),
  byTheDoor(`host.wslc.internal:${port}`),
  reachesItself(),
]);
// A container sees the folders of Windows that are given to it: this test's own, and no other.
const givenByWindows = readFileSync('/proc/mounts', 'utf8')
  .split('\n')
  .filter((line) => /^drvfs | (?:virtiofs|9p|drvfs) /.test(line))
  .map((line) => line.split(' ')[1]);
// The channel between Windows and its virtual machines, which no rule of the network sees.
const channel = can('perl', '-e', 'socket(my $it, 40, 1, 0) or exit 1');
const [, rights] = /CapEff:\s*(\w+)/.exec(readFileSync('/proc/self/status', 'utf8')) ?? [];
console.log(
  JSON.stringify({
    windows,
    internet,
    names,
    github,
    claude,
    npmByTheDoor,
    githubByTheDoor,
    windowsByTheDoor,
    itself,
    givenByWindows,
    channel,
    openTheNetwork: can('nft', 'flush', 'ruleset'),
    becomeRoot: process.getuid() === 0 || can('su', '-c', 'true'),
    changeWhatRuns: canWrite('/opt/monster-oven/made-up') || canWrite('/opt/person/made-up'),
    rights: Number.parseInt(rights, 16) !== 0,
  }),
);
process.exit(0);
