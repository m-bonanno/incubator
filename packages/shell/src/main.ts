import { join } from 'node:path';
import { startApp } from './app.ts';

await startApp({ engineEntry: join(import.meta.dirname, 'engine-entry.ts') });
