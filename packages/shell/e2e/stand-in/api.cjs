// What the stand-in for `gh` does: a copy of Node named `gh`, asked `gh api …`, runs the file
// `api.js` of the folder it is started in, which the test has made to call this one.
const { appendFileSync, existsSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const note = require('../../../engine/src/fixtures/when-asked.cjs');
const { answerOf } = require('../../../engine/src/fixtures/made-up-remote.cjs');

const LIMIT = 5000;

/** From the most precise name to the least: a repository, or one of its branches, can have its own. */
function namesOf(args, input) {
  if (args[0] !== 'graphql') return [args.at(-1), args.at(-1).split('?')[0]];
  const { query, variables } = JSON.parse(input);
  const [, name] = /^query (\w+)/.exec(query) ?? [];
  if (variables.number !== undefined) return [`${name} ${variables.id} ${variables.number}`];
  const base = variables.base ?? variables.ref?.replace('refs/heads/', '');
  return [
    [name, variables.id, base, variables.after],
    [name, variables.id, base],
    [name, variables.id],
    [name],
  ].map((parts) => parts.filter(Boolean).join(' '));
}

function nothing(args) {
  if (args[0] === 'graphql') {
    return { body: { data: { node: null }, errors: [{ type: 'NOT_FOUND', path: ['node'] }] } };
  }
  // Of a branch that is not there GitHub says that no rule holds.
  return args.at(-1).includes('/rules/')
    ? { body: [] }
    : { status: 404, body: { message: 'Not Found', status: '404' } };
}

/** Those that were asked for, in their order, and an error for each that is not there. */
function withAsked({ data, errors = [] }, { next = [] }) {
  const nodes = next.map((id) => data.nodes.find((one) => one.id === id) ?? null);
  const missing = nodes.flatMap((one, at) =>
    one ? [] : [{ type: 'NOT_FOUND', path: ['nodes', at] }],
  );
  const all = [...errors, ...missing];
  return { data: { ...data, nodes }, ...(all.length > 0 && { errors: all }) };
}

/** The issues that were created, as GitHub would give them. */
function issuesOf(folder, args, input) {
  const file = join(folder, 'issues.json');
  const issues = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
  if (input === undefined) return { body: issues };
  const number = 201 + issues.length;
  const url = `https://github.com/made/up/issues/${number}`;
  const issue = { number, state: 'open', html_url: url, ...JSON.parse(input) };
  writeFileSync(file, JSON.stringify([issue, ...issues]));
  return { status: 201, body: issue };
}

/** The pull requests that were merged, each at the commit that was asked for. */
function mergesOf(folder, args, input) {
  const file = join(folder, 'merges.json');
  const merges = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
  const number = Number(/pulls\/(\d+)/.exec(args.at(-1))[1]);
  if (input !== undefined) {
    const { sha: commit } = JSON.parse(input);
    const made = String(merges.length + 1).padStart(40, 'c');
    writeFileSync(file, JSON.stringify([{ number, commit, made, at: Date.now() }, ...merges]));
    return { body: { status: 'merged', details: {} } };
  }
  const one = merges.find((merge) => merge.number === number);
  return {
    body: { merged: one !== undefined, head: { sha: one?.commit }, merge_commit_sha: one?.made },
  };
}

/** What can be written, which the test has given under this name. */
function writtenOf(folder, scenario, args, input) {
  if (!scenario.remote) return undefined;
  const file = join(folder, 'remote.json');
  const state = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : scenario.remote.remote;
  const before = JSON.stringify(state);
  const reply = answerOf(state, args, input);
  // One that only reads at the same time does not write back what was there before.
  if (!existsSync(file) || JSON.stringify(state) !== before) {
    writeFileSync(file, JSON.stringify(state));
  }
  return reply;
}

module.exports = function answer(folder) {
  const args = process.argv.slice(2);
  const input = args.includes('--input') ? readFileSync(0, 'utf8') : undefined;
  appendFileSync(
    join(folder, 'calls.jsonl'),
    `${JSON.stringify({ args, input, variables: process.env })}\n`,
  );

  note(folder, `gh ${namesOf(args, input)[0]}`);

  const scenario = JSON.parse(readFileSync(join(folder, 'scenario.json'), 'utf8'));
  const found = namesOf(args, input).find((name) => Object.hasOwn(scenario, name));
  const said = scenario['*'] ?? (found === undefined ? nothing(args) : scenario[found]);
  const made = said.issues ? issuesOf : said.merges ? mergesOf : undefined;
  const reply =
    (scenario['*'] ? undefined : writtenOf(folder, scenario, args, input)) ??
    (made ? made(folder, args, input) : said);
  if (reply.never) {
    setInterval(() => undefined, 1_000);
    return;
  }
  if (reply.exit !== undefined) {
    process.stderr.write(reply.stderr ?? '');
    process.exitCode = reply.exit;
    return;
  }

  const { status = 200, headers = {} } = reply;
  const body = reply.body.data?.nodes
    ? withAsked(reply.body, JSON.parse(input).variables)
    : reply.body;
  const reset = Math.floor(Date.now() / 1000) + 3600;
  const whole =
    args[0] === 'graphql' && body.data
      ? {
          ...body,
          data: {
            rateLimit: {
              cost: 1,
              remaining: LIMIT - 1,
              limit: LIMIT,
              resetAt: new Date(reset * 1000).toISOString(),
            },
            ...body.data,
          },
        }
      : body;
  const lines = Object.entries({
    'Content-Type': 'application/json; charset=utf-8',
    'X-Ratelimit-Limit': LIMIT,
    'X-Ratelimit-Remaining': LIMIT - 1,
    'X-Ratelimit-Reset': reset,
    ...headers,
  }).map(([name, value]) => `${name}: ${value}`);
  process.stdout.write(
    [`HTTP/2.0 ${status} Made Up`, ...lines, '', JSON.stringify(whole)].join('\r\n'),
  );
  if (status >= 400 || body.errors) {
    process.stderr.write('gh: made up\n');
    process.exitCode = 1;
  }
};
