import { writeSync } from 'node:fs';
import { createBox } from '../box.ts';

/** A program that leads a real container, to be killed. */
const [cwd = '', prefix = '', session = '', act = ''] = process.argv.slice(2);
const box = createBox({ env: process.env as Record<string, string>, cwd, prefix });
const led = box.start({ repository: 7, session, act }, ({ is }) => writeSync(1, `${is}\n`));
led.tell({
  ...{
    do: 'begin',
    does: 'interview',
    session,
    resume: false,
    model: 'made-up',
    skill: 'grill-me',
    material: '',
  },
});
setInterval(() => undefined, 1_000);
