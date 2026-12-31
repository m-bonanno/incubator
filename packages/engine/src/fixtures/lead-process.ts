import { setTimeout as wait } from 'node:timers/promises';
import { takeLead } from '../lead.ts';

const [dataDir = ''] = process.argv.slice(2);

let lead = await takeLead(dataDir);
if (!lead) process.stdout.write('waits\n');
while (!lead) {
  await wait(20);
  lead = await takeLead(dataDir);
}
process.stdout.write('leads\n');
