import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { startApp } from '../../src/app.ts';

const REAL = join(import.meta.dirname, '../../src/engine-entry.ts');
const { TEST_ENGINE = '', TEST_ENGINE_WHILE } = process.env;

/** The real app with the engine named, as long as the file of TEST_ENGINE_WHILE, if any, is there. */
await startApp({
  get engineEntry() {
    if (TEST_ENGINE_WHILE !== undefined && !existsSync(TEST_ENGINE_WHILE)) return REAL;
    return resolve(import.meta.dirname, TEST_ENGINE);
  },
});
