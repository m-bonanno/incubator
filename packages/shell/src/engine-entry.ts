import { hostname, userInfo } from 'node:os';
import {
  createBox,
  createGh,
  createWork,
  ghEnv,
  ghVariables,
  startEngine,
} from '@monster-oven/engine';
import { openLanguage } from './language.ts';

const { MONSTER_OVEN_PAGE: pageDir, MONSTER_OVEN_DATA: dataDir } = process.env;
if (pageDir === undefined) throw new Error('MONSTER_OVEN_PAGE is missing');
if (dataDir === undefined) throw new Error('MONSTER_OVEN_DATA is missing');

const { platform } = process;
const gh = createGh({ env: ghEnv(process.env, platform), cwd: dataDir, platform });
const box = createBox({ env: ghVariables(process.env, platform), cwd: dataDir });
// Read anew each time: the window writes it when the person chooses another.
const language = () => openLanguage(dataDir).now();
const work = createWork({ dataDir, gh, box, language });
const own = [userInfo().username, hostname()];
const { port, secret, stopped } = await startEngine({ pageDir, dataDir, gh, work, own });
// The secret's only way out: never an argument, a variable or a line of the log.
process.parentPort.postMessage({ port, secret });
await stopped;
process.exit(0);
