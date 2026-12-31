import { join } from 'node:path';
import { startApp } from './app.ts';

startApp({ engineEntry: join(import.meta.dirname, 'engine-entry.ts') });
