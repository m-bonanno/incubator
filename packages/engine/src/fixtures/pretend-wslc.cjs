// What the stand-in for `wslc` does: a copy of Node with that name, asked `wslc run …`, runs the
// file `run.js` of the folder it is started in, which the test has made to call this one.
const {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} = require('node:fs');
const { join } = require('node:path');
const note = require('./when-asked.cjs');

const COMMANDS = ['run', 'image', 'build', 'list', 'remove', 'volume'];

/** `folder` is outside the data of the app. Without `says.json` all is there, and signed in. */
function prepare(folder, cwd) {
  mkdirSync(join(folder, 'containers'), { recursive: true });
  mkdirSync(join(folder, 'volumes'), { recursive: true });
  for (const command of COMMANDS) {
    writeFileSync(
      join(cwd, `${command}.js`),
      `require(${JSON.stringify(__filename)}).answer(${JSON.stringify(folder)});\n`,
    );
  }
}

const valuesOf = (args, name) => args.flatMap((arg, at) => (arg === name ? [args[at + 1]] : []));

function answer(folder) {
  const args = [require('node:path').basename(process.argv[1], '.js'), ...process.argv.slice(2)];
  appendFileSync(
    join(folder, 'calls.jsonl'),
    `${JSON.stringify({ args, variables: process.env })}\n`,
  );
  // Short words alone: the last can be a whole script.
  const last = /^[\w-]{1,40}$/.test(args.at(-1)) ? ` ${args.at(-1)}` : '';
  note(folder, `wslc ${args[0]}${last}`);
  let says = {};
  try {
    says = JSON.parse(readFileSync(join(folder, 'says.json'), 'utf8'));
  } catch {
    // All as it should be.
  }
  const containers = join(folder, 'containers');
  const volumes = join(folder, 'volumes');
  const exit = (code) => {
    process.exitCode = code;
  };
  if (says.never === args[0]) {
    setInterval(() => undefined, 1_000);
    return;
  }
  if (says.fails === args[0]) {
    exit(1);
    return;
  }

  switch (args[0]) {
    case 'image':
      if (args[1] === 'list') {
        for (const one of says.images ?? []) console.log(JSON.stringify(one));
        return;
      }
      exit(says.prepared === false ? 1 : 0);
      return;
    case 'build':
      writeFileSync(join(folder, 'says.json'), JSON.stringify({ ...says, prepared: true }));
      return;
    case 'list':
      for (const name of readdirSync(containers)) {
        const Labels = readFileSync(join(containers, name), 'utf8');
        const [label] = valuesOf(args, '--filter').map((one) => one.replace('label=', ''));
        if (label === undefined || Labels.split(',').includes(label))
          console.log(JSON.stringify({ Labels, Names: name }));
      }
      return;
    case 'remove':
    case 'volume': {
      const where = args[0] === 'remove' ? containers : volumes;
      const name = args.at(-1);
      if (args[1] === 'list') {
        for (const Name of readdirSync(volumes)) console.log(JSON.stringify({ Name }));
      } else if (readdirSync(where).includes(name)) rmSync(join(where, name));
      else exit(1);
      return;
    }
    default:
  }

  const [mounted] = valuesOf(args, '-v').slice(-1);
  if (args.some((arg) => arg.startsWith('monster-oven.trial='))) {
    trial({ args, says, containers, volumes });
    return;
  }
  if (args.at(-1) === 'sign-in') {
    writeFileSync(join(containers, valuesOf(args, '--name')[0]), '');
    setInterval(() => undefined, 1_000);
  } else if (args.at(-1) === 'signed-in') {
    console.log(says.signedIn === false ? 'no' : 'yes');
  } else if (args.at(-1) === 'session') {
    const [name] = valuesOf(args, '--name');
    if (readdirSync(containers).includes(name)) {
      exit(125);
      return;
    }
    writeFileSync(join(containers, name), valuesOf(args, '-l').join(','));
    // As the real one: with nobody at the other end it ends, and its container stays in the list.
    process.stdin.on('end', () => process.exit(0));
    require(says.session)({ folder, args });
  } else {
    const sent = readFileSync(0);
    writeFileSync(join(volumes, mounted.split(':')[0]), String(sent.length));
  }
}

const keptOf = ({ outgoing }, args) =>
  args.at(-1) === 'files' ? (outgoing?.base ?? 'a'.repeat(40)) : '';

/** The files of the second of two changes that the first does not have. */
function betweenOf({ trees = {} }, args) {
  const [from, to] = args.slice(-2);
  const had = new Set(trees[from]?.files.map(({ path }) => path));
  const files = (trees[to]?.files ?? []).filter(({ path }) => !had.has(path));
  return JSON.stringify({ tree: to, files });
}

/**
 * One container of a trial, taken away as it ends. `says.trial` has, by the name of a step, its
 * `code`, what it `prints`, `waits` for one that has no end, or `silent` for one that ends with
 * no word. `says.trialMs` is how long each takes. Of an issue the volume holds the content that
 * was put there, `says.red` the checks that are red for it, and `says.outgoing` what goes out.
 */
function trial({ args, says, containers, volumes }) {
  const [name] = valuesOf(args, '--name');
  const [volume, mine] = valuesOf(args, '-v').map((one) => join(volumes, one.split(':')[0]));
  const ours = args.indexOf('/opt/monster-oven/copies.ts');
  const isCopy = args.includes('/opt/monster-oven/copy.sh');
  const step = isCopy ? 'copy' : ours === -1 ? args.at(-1) : args[ours + 1];
  const content = existsSync(volume) ? readFileSync(volume, 'utf8') : '';
  const said = says.trial?.[step] ?? {};
  const isRed = ours === -1 && says.red?.[content]?.includes(step);
  const { code = isRed ? 1 : 0, waits = false, silent = false } = said;
  const isOurs = ours !== -1;
  const isOutgoing = step === 'outgoing' && isOurs;
  const prints = isOutgoing
    ? JSON.stringify(says.outgoing ?? { base: '', objects: {} })
    : step === 'read' && isOurs
      ? changeIn(mine)
      : (said.prints ??
        { only: () => TESTS, keep: () => keptOf(says, args), between: () => betweenOf(says, args) }[
          step
        ]?.() ??
        '');
  writeFileSync(join(containers, name), valuesOf(args, '-l').join(','));
  writeFileSync(volume, step === 'put' && ours !== -1 ? args.at(-1) : content);
  const end = (exit, word) => {
    rmSync(join(containers, name), { force: true });
    process.stdout.write(prints, () => {
      process.stderr.write(word, () => process.exit(exit));
    });
  };
  if (step === 'hand' && ours !== -1) {
    const { tree } = JSON.parse(readFileSync(0, 'utf8'));
    writeFileSync(mine, JSON.stringify({ change: says.trees?.[tree] }));
  }
  if (step === 'copy') {
    readFileSync(0);
    // With all of its input it goes on, also when nobody is at the other end, until it is removed.
    if (waits) setInterval(() => existsSync(join(containers, name)) || process.exit(137), 50);
    else setTimeout(() => end(code, ''), says.trialMs ?? 0);
    return;
  }
  // As the real one: with nobody at the other end it ends, with no word. What the program itself
  // does goes on to its end.
  if (ours === -1) process.stdin.on('end', () => end(1, '')).resume();
  const word = silent ? '' : `ended ${String(code)}\n`;
  if (!waits) setTimeout(() => end(0, word), says.trialMs ?? 0);
}

/** What a made-up Claude has left in the volume of its session: `{ said, change }`. */
function changeIn(volume) {
  const { change } = JSON.parse(readFileSync(volume, 'utf8'));
  return JSON.stringify(change ?? { tree: '0'.repeat(40), files: [] });
}

/** The tests of a change, alone: the same tree as what is left after the first task. */
const TESTS = '1'.repeat(40);

module.exports = { prepare, answer };
