// A session in the container of the stand-in: at each turn it gives the next thing of `gives.json`,
// also when another container takes the session up again.
const { appendFileSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { createInterface } = require('node:readline');

module.exports = ({ folder }) => {
  const tell = (what) => process.stdout.write(`${JSON.stringify(what)}\n`);
  const heard = join(folder, 'heard.jsonl');
  createInterface({ input: process.stdin }).on('line', (line) => {
    const { do: what, text } = JSON.parse(line);
    if (what === 'begin') {
      tell({ is: 'ready' });
      return;
    }
    const turn = readFileSync(heard, 'utf8').split('\n').filter(Boolean).length;
    appendFileSync(heard, `${JSON.stringify(text)}\n`);
    const given = JSON.parse(readFileSync(join(folder, 'gives.json'), 'utf8'))[turn];
    if (given === undefined || given === 'nothing ever') return;
    tell(given.issues ? { is: 'proposed', proposed: given } : { is: 'asked', asked: given });
    tell({ is: 'ended', how: 'done' });
  });
};
