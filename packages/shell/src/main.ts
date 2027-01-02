import { extname, join } from 'node:path';
import { startApp } from './app.ts';

// In an installed app both are JavaScript.
const entry = `engine-entry${extname(import.meta.filename)}`;
await startApp({ engineEntry: join(import.meta.dirname, entry) });
