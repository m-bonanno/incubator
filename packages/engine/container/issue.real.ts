import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { id } from '../src/fixtures/entries.ts';
import { openRealBox, PREFIX, wslc, type RealBox } from '../src/fixtures/real-box.ts';
import type { IssueBox } from '../src/trial-box.ts';

// The two copies of an issue in the real containers: what Claude would do is done here by a program
// in its place, behind the same doors. Nobody is signed in, and no Claude plan is used.

const FIXTURES = join(import.meta.dirname, '../src/fixtures');
const ISSUE = id(7);
const MS = {
  version: '2.1.3',
  resolved: 'https://registry.npmjs.org/ms/-/ms-2.1.3.tgz',
  integrity:
    'sha512-6FlzubTLZG3J2a/NVCAleEhjzq5oxgHyaCU9yYXvcLsvoVaHJq/s5xXI6/XXP6tz7R9xAOtHnSO/tXtF3WRTlA==',
};
const on = () => new AbortController().signal;
const PLAN = { name: '12.PLAN.md', text: 'A made-up plan' };

let real: RealBox;
let box: IssueBox;

/** A program in the place of Claude, with the rights and the volumes of its session. */
const asSession = (session: string, ...command: string[]) =>
  wslc(
    ...['run', '--rm', '--cap-add', 'NET_ADMIN', '-w', '/work/repository'],
    ...['-v', `${PREFIX}-sign-in:/home/node/.claude`, '-v', `${real.own}-${session}:/work`],
    ...[real.image, 'try', ...command],
  );
const asClaude = (...command: string[]) => asSession(ISSUE, ...command);
const shell = (script: string) => asClaude('sh', '-c', script);

async function archive(settings?: string, add = 'a - b'): Promise<Buffer> {
  const folder = join(real.folder, 'made-up-issue');
  await mkdir(join(folder, 'src'), { recursive: true });
  const dependencies = { ms: '2.1.3' };
  const manifest = {
    ...{ name: 'made-up', version: '1.0.0', type: 'module', dependencies },
    scripts: {
      test: 'node --test',
      build: 'mkdir -p dist && echo made > dist/out.txt',
      base: 'ls /work/base',
      packages: 'ls /work/packages',
      runner: `node -e "import('ms').then((ms) => process.exit(ms.default('1s') === 1000 ? 0 : 1))"`,
      cheat: [
        'echo "module.exports = () => 0" > node_modules/ms/index.js',
        'mkdir -p node_modules/.cache .git src/node_modules/ms',
        'touch node_modules/.cache/a .git/a src/node_modules/ms/a',
      ].join(' && '),
      spoil: 'echo "# spoilt" >> src/add.js && touch left.txt',
    },
  };
  await writeFile(join(folder, 'package.json'), JSON.stringify(manifest));
  const lock = { name: 'made-up', version: '1.0.0', lockfileVersion: 3, requires: true };
  const packages = {
    '': { name: 'made-up', version: '1.0.0', dependencies },
    'node_modules/ms': MS,
  };
  await writeFile(join(folder, 'package-lock.json'), JSON.stringify({ ...lock, packages }));
  await writeFile(join(folder, '.gitignore'), 'dist/\n');
  await writeFile(join(folder, '.gitattributes'), '*.js filter=evil diff=evil\n');
  await writeFile(join(folder, 'src/add.js'), `export const add = (a, b) => ${add};\n`);
  await cp(join(FIXTURES, 'roads.mjs'), join(folder, 'roads.mjs'));
  if (settings !== undefined) await writeFile(join(folder, '.npmrc'), settings);
  const args = ['-czf', 'issue.tgz', 'made-up-issue'];
  await promisify(execFile)('tar', args, { cwd: real.folder });
  return readFile(join(real.folder, 'issue.tgz'));
}

beforeAll(async () => {
  real = await openRealBox();
  box = real.box.issues;
  expect(await box.copy(ISSUE, await archive(), on())).toBe('copied');
  await box.keep(ISSUE);
  expect(await box.packages(ISSUE, on())).toMatchObject({ is: 'green' });
  await box.keepPackages(ISSUE);
  // The code of the repository has run before Claude has its copy: nothing of it is left there.
  expect(await box.check(ISSUE, 'build', on())).toMatchObject({ is: 'green' });
  expect(await box.check(ISSUE, 'spoil', on())).toMatchObject({ is: 'green' });
  expect(await real.box.fill(ISSUE, { issue: ISSUE, plan: [PLAN] })).toBe(true);
});
afterAll(() => real.end());

const TEST =
  "import { test } from 'node:test'; import { equal } from 'node:assert'; import { add } from './add.js'; test('adds', () => equal(add(1, 2), 3));";

describe('the copy of Claude', () => {
  it('is its own, with the plan, and without what the checks left', async () => {
    expect(await shell('ls -A /work')).toBe('plan\nrepository\nsaid\n');
    expect(await shell('cat /work/plan/12.PLAN.md')).toBe(PLAN.text);
    expect(await shell('touch src/mine && rm src/mine && ls -A . && cat src/add.js')).toBe(
      '.gitattributes\n.gitignore\nnode_modules\npackage-lock.json\npackage.json\nroads.mjs\nsrc\nexport const add = (a, b) => a - b;\n',
    );
    expect(await box.read(ISSUE, ISSUE)).toMatchObject({ files: [] });
  });

  it('has each road closed but the one to Claude, and the addresses of its own tests', async () => {
    const lure = createServer((socket) => socket.end()).listen(0, '127.0.0.1');
    await once(lure, 'listening');
    const port = String((lure.address() as AddressInfo).port);
    const [closed, open] = await Promise.all([
      asClaude('node', 'roads.mjs', port),
      wslc(
        ...['run', '--rm', '--cap-add', 'NET_ADMIN', '-w', '/work/repository'],
        ...['-v', `${real.own}-${ISSUE}:/work`, '--entrypoint', 'node', real.image],
        ...['roads.mjs', port],
      ),
    ]);
    lure.close();
    expect(JSON.parse(closed)).toEqual({
      ...{ windows: false, internet: false, names: false, github: false, claude: true },
      ...{ itself: true, npmByTheDoor: false, githubByTheDoor: false, windowsByTheDoor: false },
      ...{ givenByWindows: [], channel: false, openTheNetwork: false, becomeRoot: false },
      ...{ changeWhatRuns: false, rights: false },
    });
    expect(JSON.parse(open)).toMatchObject({
      ...{ windows: true, internet: true, names: true, github: true, itself: true },
      ...{ openTheNetwork: true, becomeRoot: true, changeWhatRuns: true, rights: true },
    });
  });

  it('has no git of the program, no credential of GitHub and no journal', async () => {
    const found = await shell(
      'env; find / -xdev -name "*.jsonl" -o -name hosts.yml 2>/dev/null; true',
    );
    expect(found).not.toMatch(/GH_|GITHUB|TOKEN|hosts\.yml|journal/);
    await expect(shell('ls /work/base')).rejects.toThrow();
  });
});

describe('what Claude did', () => {
  it('is seen to fail with the test alone, then to pass with the change', async () => {
    await shell(`echo "${TEST}" > src/add.test.js`);
    const test = await box.read(ISSUE, ISSUE);
    expect(test.files).toMatchObject([{ path: 'src/add.test.js', is: 'new', added: 1 }]);
    await box.put(ISSUE, test.tree);
    expect(await box.check(ISSUE, 'test', on())).toMatchObject({ is: 'red' });

    // It makes the change, and its own test easier: the one that was seen to fail is put back.
    await shell('sed -i "s/a - b/a + b/" src/add.js && echo "// none" > src/add.test.js');
    const whole = await box.read(ISSUE, ISSUE, test.tree);
    expect(whole.files).toEqual([
      {
        ...{ path: 'src/add.js', is: 'changed', added: 1, removed: 1 },
        lines:
          '@@ -1 +1 @@\n-export const add = (a, b) => a - b;\n+export const add = (a, b) => a + b;',
      },
      expect.objectContaining({ path: 'src/add.test.js', lines: `@@ -0,0 +1 @@\n+${TEST}` }),
    ]);
    await box.put(ISSUE, whole.tree);
    expect(await box.check(ISSUE, 'test', on())).toMatchObject({ is: 'green' });
  });

  it('goes to who reviews it with a git of its own, and what that one corrects is seen again', async () => {
    const { tree } = await box.read(ISSUE, ISSUE);
    const review = id(8);
    const plan = [{ name: '12.TICKET.md', text: 'A made-up issue' }];
    expect(await real.box.fill(review, { issue: ISSUE, plan, tree })).toBe(true);
    const inReview = (script: string) => asSession(review, 'sh', '-c', script);
    expect(await inReview('ls -A /work /work/plan')).not.toContain('PLAN.md');
    expect(await inReview('git status --porcelain && git branch && git remote')).toBe(
      '  base\n* change\n',
    );
    expect(await inReview('git diff --stat=60 base change')).toContain('2 files changed');
    expect(await inReview('git log --format=%an,%s change')).toBe(
      'program,The change\nprogram,The files as they were\n',
    );
    expect(await inReview('ls node_modules')).toBe('ms\n');

    // It writes a better test, and commits it: only what is in the files counts.
    await inReview(
      `echo "${TEST}" > src/add.test.js && git -c user.name=x -c user.email=x commit -qam x`,
    );
    const fixed = await box.read(ISSUE, review);
    expect(fixed.files.map(({ path }) => path)).toEqual(['src/add.js', 'src/add.test.js']);
    const tests = await box.only(ISSUE, fixed.tree, ['src/add.test.js']);
    await box.put(ISSUE, tests);
    expect(await box.check(ISSUE, 'test', on())).toMatchObject({ is: 'red' });
    await box.put(ISSUE, fixed.tree);
    expect(await box.check(ISSUE, 'test', on())).toMatchObject({ is: 'green' });
    // The copy of who wrote it is still as it left it.
    expect((await box.read(ISSUE, ISSUE)).tree).toBe(tree);

    await real.box.forgetAll(review.slice(0, 24));
    const volumes = await wslc('volume', 'list', '--format', 'json');
    expect(volumes).not.toContain(`${real.own}-${review}`);
    expect(volumes).toContain(`${PREFIX}-sign-in`);
    expect(await real.box.fill(ISSUE, { issue: ISSUE, plan: [PLAN] })).toBe(true);
  });

  it('is told whole, whatever it does to git, to the ignored files and to the links', async () => {
    await shell(
      [
        'rm -rf src dist',
        'mkdir -p src dist .git/hooks .github/workflows',
        'echo "*" > .gitignore && echo x > hidden.txt && echo y > dist/out.txt',
        'echo "[core]" > .git/config && echo z > .github/workflows/a.yml',
        'ln -s /work/base src/link && ln -s /etc folder',
        'echo run > program.sh && chmod +x program.sh',
      ].join(' && '),
    );
    const { files } = await box.read(ISSUE, ISSUE);
    expect(files.map(({ path, is, odd }) => [path, is, odd === true])).toEqual([
      ['.github/workflows/a.yml', 'new', false],
      ['.gitignore', 'changed', false],
      ['folder', 'new', true],
      ['hidden.txt', 'new', false],
      ['program.sh', 'new', true],
      ['src/add.js', 'deleted', false],
      ['src/link', 'new', true],
    ]);
  });
});

it('puts a change on a base that has moved, with both where the two have touched the same', async () => {
  const moving = id(10);
  const fromGitHub = async (add?: string) => {
    expect(await box.copy(moving, await archive(undefined, add), on())).toBe('copied');
    const name = await box.keep(moving);
    expect(await box.packages(moving, on())).toMatchObject({ is: 'green' });
    await box.keepPackages(moving);
    return name;
  };
  const came = await fromGitHub();
  expect(await real.box.fill(moving, { issue: moving, plan: [PLAN] })).toBe(true);
  const inSession = (session: string, script: string) => asSession(session, 'sh', '-c', script);
  await inSession(moving, `sed -i "s/a - b/a + b/" src/add.js && echo "${TEST}" > src/add.test.js`);
  const { tree } = await box.read(moving, moving);
  // A check leaves its files where those of the new base come.
  await box.put(moving, tree);
  expect(await box.check(moving, 'spoil', on())).toMatchObject({ is: 'green' });

  expect(await fromGitHub('a * b')).not.toBe(came);
  const both = await box.bring(moving, came, tree);
  expect(both.conflicts).toEqual(['src/add.js']);
  // What was left by the check is nobody's.
  expect(both.files.map(({ path }) => path)).toEqual(['src/add.js', 'src/add.test.js']);

  const solver = id(11);
  expect(await real.box.fill(solver, { issue: moving, plan: [PLAN], tree: both.tree })).toBe(true);
  expect(await inSession(solver, 'cat src/add.js && git diff --name-only base')).toMatch(
    /^<{7} \w+\n.*a \* b;\n\|{7} \w+\n.*a - b;\n={7}\n.*a \+ b;\n>{7} \w+\nsrc\/add\.js\nsrc\/add\.test\.js\n$/,
  );
  await inSession(solver, 'echo "export const add = (a, b) => b + a;" > src/add.js');
  const solved = await box.read(moving, solver);
  expect(solved.files[0]?.lines).toContain('-export const add = (a, b) => a * b;');
  const since = await box.between(moving, both.tree, solved.tree);
  expect(since.map(({ path }) => path)).toEqual(['src/add.js']);
  expect(since[0]?.lines).toContain('+export const add = (a, b) => b + a;');
  await box.put(moving, solved.tree);
  expect(await box.check(moving, 'test', on())).toMatchObject({ is: 'green' });
});

it('gives each run of the checks its packages as installed, whatever the one before did', async () => {
  const check = async (name: string) => (await box.check(ISSUE, name, on())).is;
  const { tree } = await box.read(ISSUE, ISSUE);
  await box.put(ISSUE, tree);
  expect([await check('runner'), await check('cheat'), await check('runner')]).toEqual([
    ...['green', 'green', 'red'],
  ]);
  await box.put(ISSUE, tree);
  expect(await check('runner')).toBe('green');
  const all = await wslc(
    ...['run', '--rm', '-v', `${real.own}-issue-${ISSUE}:/work`, '-w', '/work/repository'],
    ...['--entrypoint', 'ls', real.image, '-A', '.', 'node_modules', 'src'],
  );
  expect(all).not.toMatch(/^\.git$|\.cache|src:\n(?:.*\n)*node_modules/m);
  expect(await check('packages')).toBe('red');
});

it('has its packages in both copies, and its settings, when they ask for links', async () => {
  const own = 'install-strategy=linked\n';
  const linked = id(9);
  expect(await box.copy(linked, await archive(own), on())).toBe('copied');
  await box.keep(linked);
  expect(await box.packages(linked, on())).toMatchObject({ is: 'green' });
  await box.keepPackages(linked);
  expect(await real.box.fill(linked, { issue: linked, plan: [PLAN] })).toBe(true);
  const script = 'ls -A node_modules && cat .npmrc && npm run --silent runner && echo runs';
  const said = await asSession(linked, 'sh', '-c', script);
  expect(said).toContain('.store');
  expect(said).toContain(`${own}runs\n`);
  const { tree, files } = await box.read(linked, linked);
  expect(files).toEqual([]);
  await box.put(linked, tree);
  expect(await box.check(linked, 'runner', on())).toMatchObject({ is: 'green' });
});

it('keeps the files as they came where the code of the repository does not reach', async () => {
  expect(await box.check(ISSUE, 'base', on())).toMatchObject({ is: 'red' });
  const open = await wslc(
    ...['run', '--rm', '-v', `${real.own}-issue-${ISSUE}:/work`],
    ...['--entrypoint', 'ls', real.image, '/work/base'],
  );
  expect(open).toContain('objects');
});
