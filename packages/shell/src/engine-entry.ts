import { createGh, ghEnv, startEngine } from '@monster-oven/engine';

const { MONSTER_OVEN_PAGE: pageDir, MONSTER_OVEN_DATA: dataDir } = process.env;
if (pageDir === undefined) throw new Error('MONSTER_OVEN_PAGE is missing');
if (dataDir === undefined) throw new Error('MONSTER_OVEN_DATA is missing');

const { platform } = process;
const gh = createGh({ env: ghEnv(process.env, platform), cwd: dataDir, platform });
const { port, secret, stopped } = await startEngine({ pageDir, dataDir, gh });
// The secret's only way out: never an argument, a variable or a line of the log.
process.parentPort.postMessage({ port, secret });
await stopped;
process.exit(0);
