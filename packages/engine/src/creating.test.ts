import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { killChildren, startChild } from './fixtures/child.ts';
import { id } from './fixtures/entries.ts';
import { openIdeasFolder } from './ideas-file.ts';

let dataDir: string;
let server: Server;
let url: string;
let created: { readonly number: number; readonly title: string; readonly body: string }[];

beforeEach(async () => {
  created = [];
  dataDir = mkdtempSync(join(tmpdir(), 'monster-oven-creating-'));
  const issue = { body: 'Words', after: [] };
  await openIdeasFolder(dataDir).write({
    ...{ id: id(1), repository: 7, name: 'acme/made-up', createdAt: 1, text: 'Made up' },
    ...{ decided: [], begun: true },
    proposal: {
      ...{ id: id(2), existing: [], none: '' },
      issues: [
        { ...issue, id: id(3), title: 'One' },
        { ...issue, id: id(4), title: 'Two', body: 'It needs #{1}', after: [1] },
      ],
    },
  });
  // GitHub, outside the process that is killed.
  server = createServer((request, response) => {
    let sent = '';
    request.on('data', (part: Buffer) => (sent += part.toString()));
    request.on('end', () => {
      if (request.method === 'POST') {
        const made = { number: 40 + created.length, ...(JSON.parse(sent) as object) };
        created.push(made as (typeof created)[number]);
        response.writeHead(201).end(JSON.stringify(made));
      } else {
        const more = { state: 'open', html_url: 'https://github.com/acme/made-up/issues/1' };
        response.end(JSON.stringify(created.map((one) => ({ ...one, ...more }))));
      }
    });
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  url = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
});
afterEach(async () => {
  await killChildren();
  server.closeAllConnections();
  server.close();
  rmSync(dataDir, { recursive: true, force: true });
});

// Two issues are two looks, two creations and four writings, each with a before and an after.
const steps = Array.from({ length: 16 }, (_, at) => at + 1);

it.each(steps)('creates nothing more once it is taken off, killed at step %i', async (step) => {
  const first = startChild('./creating-process.ts', dataDir, url, String(step));
  await first.said((line) => line === 'stopped');
  await first.kill();
  const before = created.length;
  const second = startChild('./creating-process.ts', dataDir, url, 'none', 'taken off');
  // At the last step both were there, and it was known.
  await second.said((line) => line === (step === steps.length ? 'created' : 'not listed'));
  expect(created).toHaveLength(before);
});

it.each(steps)('creates each issue once, when it is killed at step %i', async (step) => {
  const first = startChild('./creating-process.ts', dataDir, url, String(step));
  await first.said((line) => line === 'stopped');
  await first.kill();
  const second = startChild('./creating-process.ts', dataDir, url, 'none');
  await second.said((line) => line === 'created');
  expect(created.map(({ title }) => title)).toEqual(['One', 'Two']);
  expect(created[1]?.body).toContain('It needs #40');
});
