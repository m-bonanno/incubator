// A session that does a made-up issue in the container of the stand-in: it leaves a test for the
// first task and a change for the second. That of the review puts something right, and that of the
// text writes one. As the real one it goes on only from what was said.
const { appendFileSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { createInterface } = require('node:readline');

const file = (path) => ({ path, is: 'changed', added: 1, removed: 0, lines: '@@ -1 +1,2 @@\n+x' });
const files = [file('src/seed.test.ts'), file('src/seed.ts')];
const TEST = { tree: '1'.repeat(40), files: files.slice(0, 1) };
const FIXED = { tree: '3'.repeat(40), files };
const WHOLE = { tree: '2'.repeat(40), files };
/** What it does with a hint of the person, where the change was red before. */
const HINTED = { tree: '7'.repeat(40), files };
/** With what the person has asked for, which who reads it again leaves as it is. */
const ASKED = { tree: '6'.repeat(40), files: [...files, file('src/asked.ts')] };

module.exports = ({ folder, args }) => {
  const mounted = args[args.lastIndexOf('-v') + 1].split(':')[0];
  const volume = join(folder, 'volumes', mounted);
  const tell = (what) => process.stdout.write(`${JSON.stringify(what)}\n`);
  const kept = () => {
    const found = JSON.parse(readFileSync(volume, 'utf8'));
    return typeof found === 'object' ? found : {};
  };
  let isThere = true;
  let does = 'issue';
  createInterface({ input: process.stdin }).on('line', (line) => {
    const { do: what, resume, text, does: kind } = JSON.parse(line);
    if (what === 'begin') {
      does = kind;
      isThere = !resume || kept().said === true;
      tell({ is: 'ready' });
      return;
    }
    appendFileSync(join(folder, 'heard.jsonl'), `${JSON.stringify({ of: mounted, text })}\n`);
    const says = JSON.parse(readFileSync(join(folder, 'says.json'), 'utf8'));
    if (!isThere) {
      tell({ is: 'ended', how: 'no session' });
      return;
    }
    if (does === 'why') {
      if (says.stays === does) return;
      tell({ is: 'told why', words: 'Made up: it is red' });
      tell({ is: 'ended', how: 'done' });
      return;
    }
    const given = kept().change;
    const isAsked = text.includes(' 1.4');
    const ofAsked = isAsked && !says.no ? ASKED : given;
    const isItsOwn = isAsked || given?.tree === ASKED.tree;
    const ofHint = text.includes('this hint') && HINTED;
    const change = isItsOwn
      ? ofAsked
      : ofHint || { issue: text.includes(' 1.1') ? TEST : WHOLE, review: FIXED, text: FIXED }[does];
    writeFileSync(volume, JSON.stringify({ said: true, change }));
    if (says.stays === does && !/ 1\.1$/.test(text) && text.startsWith('/')) return;
    if (isAsked) {
      const answer = { words: 'Made up', notTried: '', notTriedInPull: '' };
      tell({ is: 'answered', answer });
    }
    if (text.includes(' 1.3')) tell({ is: 'solved', words: 'Made up: both are kept' });
    if (does === 'review') {
      const finding = { where: 'src/seed.ts', what: 'x', serious: false, is: 'fixed', why: 'x' };
      tell({ is: 'reviewed', review: { findings: [finding], notTried: '' } });
    }
    if (does === 'text') {
      tell({ is: 'wrote', written: { title: 'Made-up title', body: 'x', language: 'en' } });
    }
    tell({ is: 'ended', how: 'done' });
  });
};
module.exports.trees = {
  [WHOLE.tree]: WHOLE,
  [FIXED.tree]: FIXED,
  [ASKED.tree]: ASKED,
  [HINTED.tree]: HINTED,
};
