// One act in the app that `npm run drive` keeps open: `node act.ts press button "Add a repository"`.
import { once } from 'node:events';
import { request, type IncomingMessage } from 'node:http';
import { text } from 'node:stream/consumers';
import { ACTS, type Answer } from './address.ts';

const asked = request({ socketPath: ACTS, method: 'POST' });
asked.end(JSON.stringify(process.argv.slice(2)));
try {
  const [response] = (await once(asked, 'response')) as [IncomingMessage];
  const { failed, says } = JSON.parse(await text(response)) as Answer;
  (failed ? process.stderr : process.stdout).write(`${says}\n`);
  process.exitCode = failed ? 1 : 0;
} catch {
  console.error('No app is open from this checkout. Open one with: npm run drive');
  process.exitCode = 1;
}
