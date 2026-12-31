import { startEngine } from '@monster-oven/engine';

const pageDir = process.env.MONSTER_OVEN_PAGE;
if (pageDir === undefined) throw new Error('MONSTER_OVEN_PAGE is missing');

const { port, secret, stopped } = await startEngine({ pageDir });
// The secret's only way out: never an argument, a variable or a line of the log.
process.parentPort.postMessage({ port, secret });
await stopped;
process.exit(0);
