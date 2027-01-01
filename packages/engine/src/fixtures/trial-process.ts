import { writeSync } from 'node:fs';
import { createBox } from '../box.ts';

/** A program that leads one check in a real container, to be killed. */
const [cwd = '', prefix = '', trial = '', name = ''] = process.argv.slice(2);
const box = createBox({ env: process.env as Record<string, string>, cwd, prefix });
void box.trials.check(trial, name, new AbortController().signal);
writeSync(1, 'begun\n');
setInterval(() => undefined, 1_000);
