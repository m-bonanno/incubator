// A session in the container of the stand-in: at each turn it gives the next thing of `gives.json`,
// also when another container takes the session up again. With an issue at work what it leaves is in
// the volume, and a turn can end with that alone. With `says.forEach` each session has them all, and
// with `says.work` beside it those of an issue at work have what is there for their task. The
// review and the text of an issue have answers of their own, and so has why it stopped: with none
// said, nothing is found, a text is written, and it says something.
const { appendFileSync, existsSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { createInterface } = require('node:readline');

const ANSWERS = {
  review: { findings: [], notTried: '' },
  text: { title: 'fix: made-up title', body: 'Made-up words of the change.', language: 'en' },
  why: { words: 'Made-up words of why it stopped.' },
};
const SAID = {
  review: (review) => ({ is: 'reviewed', review }),
  text: (written) => ({ is: 'wrote', written }),
  why: ({ words }) => ({ is: 'told why', words }),
};

/** Of the task that the session was told last, what the turn after as many others gives. */
function ofWork(work, heard) {
  const tasks = heard.map((text) => /^\/execute-plan-tasks \S+ (\S+)$/.exec(text)?.[1]);
  const at = tasks.findLastIndex((task) => task !== undefined);
  const all = work[tasks[at]] ?? [];
  return all[heard.length - 1 - at] ?? all.at(-1);
}

module.exports = ({ folder, args }) => {
  const tell = (what) => process.stdout.write(`${JSON.stringify(what)}\n`);
  const heard = join(folder, 'heard.jsonl');
  const others = join(folder, 'others.jsonl');
  const mounted = args[args.lastIndexOf('-v') + 1].split(':')[0];
  const linesOf = (path) => readFileSync(path, 'utf8').split('\n').filter(Boolean);
  let does;
  /** What a turn of one of these gives. */
  const answer = (text) => {
    const before = linesOf(others).filter((line) => JSON.parse(line).does === does).length;
    appendFileSync(others, `${JSON.stringify({ does, text })}\n`);
    const says = JSON.parse(readFileSync(join(folder, 'says.json'), 'utf8'));
    const given = says.others?.[does]?.[before] ?? ANSWERS[does];
    if (given === 'nothing ever') return;
    const { change, ...rest } = given;
    if (change) writeFileSync(join(folder, 'volumes', mounted), JSON.stringify({ change }));
    tell(SAID[does](rest));
    tell({ is: 'ended', how: 'done' });
  };
  createInterface({ input: process.stdin }).on('line', (line) => {
    const { do: what, text, language, does: kind } = JSON.parse(line);
    if (what === 'begin') {
      does = kind;
      tell({ is: 'ready' });
      return;
    }
    appendFileSync(join(folder, 'languages.jsonl'), `${JSON.stringify(language ?? 'none')}\n`);
    if (does in SAID) {
      answer(text);
      return;
    }
    const { forEach, work } = JSON.parse(readFileSync(join(folder, 'says.json'), 'utf8'));
    const counted = forEach ? join(folder, `${mounted}.jsonl`) : heard;
    const turn = existsSync(counted) ? linesOf(counted).length : 0;
    for (const file of new Set([heard, counted])) appendFileSync(file, `${JSON.stringify(text)}\n`);
    const given =
      work && does === 'issue'
        ? ofWork(
            work,
            linesOf(counted).map((one) => JSON.parse(one)),
          )
        : JSON.parse(readFileSync(join(folder, 'gives.json'), 'utf8'))[turn];
    if (given === undefined || given === 'nothing ever') return;
    if (given.change) {
      writeFileSync(join(folder, 'volumes', mounted), JSON.stringify(given));
    }
    if (given.answer) tell({ is: 'answered', answer: given.answer });
    else if (given.issues) tell({ is: 'proposed', proposed: given });
    else if (given.gaveUp) tell({ is: 'gave up', gaveUp: given.gaveUp });
    else if (given.question) tell({ is: 'asked', asked: given });
    tell({ is: 'ended', how: given.how ?? 'done' });
  });
};
