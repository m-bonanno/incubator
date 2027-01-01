// A session that does a made-up issue in the container of the stand-in: it leaves a test for the
// first task and a change for the second, and as the real one it goes on only from what was said.
const { appendFileSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { createInterface } = require('node:readline');

const file = (path) => ({ path, is: 'changed', added: 1, removed: 0, lines: '@@ -1 +1,2 @@\n+x' });
const files = [file('src/seed.test.ts'), file('src/seed.ts')];
const TEST = { tree: '1'.repeat(40), files: files.slice(0, 1) };
const WHOLE = { tree: '2'.repeat(40), files };

module.exports = ({ folder, args }) => {
  const mounted = args[args.lastIndexOf('-v') + 1].split(':')[0];
  const volume = join(folder, 'volumes', mounted);
  const tell = (what) => process.stdout.write(`${JSON.stringify(what)}\n`);
  const kept = () => {
    const found = JSON.parse(readFileSync(volume, 'utf8'));
    return typeof found === 'object' ? found : {};
  };
  let isThere = true;
  createInterface({ input: process.stdin }).on('line', (line) => {
    const { do: what, resume, text } = JSON.parse(line);
    if (what === 'begin') {
      isThere = !resume || kept().said === true;
      tell({ is: 'ready' });
      return;
    }
    appendFileSync(join(folder, 'heard.jsonl'), `${JSON.stringify(text)}\n`);
    if (!isThere) {
      tell({ is: 'ended', how: 'no session' });
      return;
    }
    const change = text.includes(' 1.1') ? TEST : WHOLE;
    writeFileSync(volume, JSON.stringify({ said: true, change }));
    const says = JSON.parse(readFileSync(join(folder, 'says.json'), 'utf8'));
    if (says.stays === true && / 1\.2$/.test(text) && text.startsWith('/')) return;
    tell({ is: 'ended', how: 'done' });
  });
};
