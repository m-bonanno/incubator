// A session in the container of the stand-in: at each turn it gives the next thing of `gives.json`,
// also when another container takes the session up again. With an issue at work what it leaves is in
// the volume, and a turn can end with that alone. With `says.forEach` each session has them all.
const { appendFileSync, existsSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { createInterface } = require('node:readline');

module.exports = ({ folder, args }) => {
  const tell = (what) => process.stdout.write(`${JSON.stringify(what)}\n`);
  const heard = join(folder, 'heard.jsonl');
  const mounted = args[args.lastIndexOf('-v') + 1].split(':')[0];
  createInterface({ input: process.stdin }).on('line', (line) => {
    const { do: what, text } = JSON.parse(line);
    if (what === 'begin') {
      tell({ is: 'ready' });
      return;
    }
    const { forEach } = JSON.parse(readFileSync(join(folder, 'says.json'), 'utf8'));
    const counted = forEach ? join(folder, `${mounted}.jsonl`) : heard;
    const before = existsSync(counted) ? readFileSync(counted, 'utf8') : '';
    const turn = before.split('\n').filter(Boolean).length;
    for (const file of new Set([heard, counted])) appendFileSync(file, `${JSON.stringify(text)}\n`);
    const given = JSON.parse(readFileSync(join(folder, 'gives.json'), 'utf8'))[turn];
    if (given === undefined || given === 'nothing ever') return;
    if (given.change) {
      writeFileSync(join(folder, 'volumes', mounted), JSON.stringify(given));
    } else if (given.issues) tell({ is: 'proposed', proposed: given });
    else if (given.gaveUp) tell({ is: 'gave up', gaveUp: given.gaveUp });
    else if (given.question) tell({ is: 'asked', asked: given });
    tell({ is: 'ended', how: given.how ?? 'done' });
  });
};
