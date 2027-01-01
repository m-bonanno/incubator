// Opens an app that a session tries as a person does, and ends once it can be asked with `act.ts`.
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import type { Told } from './address.ts';

const keeper = spawn(process.execPath, [join(import.meta.dirname, 'keeper.ts')], {
  detached: true,
  windowsHide: true,
  stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
});
const died = () => {
  console.error('The app did not open');
  process.exit(1);
};
keeper.once('exit', died);
keeper.on('message', (told: Told) => {
  if (told.is === 'waiting') {
    console.warn('A real app is in use on this computer: waiting for the turn');
  } else if (told.is === 'failed') {
    console.error(told.why);
  } else {
    console.warn(`Ready. Each act is: node packages/shell/e2e/drive/act.ts <act>\n${told.usage}`);
    keeper.off('exit', died);
    keeper.disconnect();
    keeper.unref();
  }
});
