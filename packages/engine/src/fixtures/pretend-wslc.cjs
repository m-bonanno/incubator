// What the stand-in for `wslc` does: a copy of Node with that name, asked `wslc run …`, runs the
// file `run.js` of the folder it is started in, which the test has made to call this one.
const {
  appendFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} = require('node:fs');
const { join } = require('node:path');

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
    trial({ args, says, containers, volume: join(volumes, mounted.split(':')[0]) });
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

/**
 * One container of a trial, taken away as it ends. `says.trial` has, by the name of a step, its
 * `code`, what it `prints`, `waits` for one that has no end, or `silent` for one that ends with
 * no word. `says.trialMs` is how long each takes.
 */
function trial({ args, says, containers, volume }) {
  const [name] = valuesOf(args, '--name');
  const step = args.includes('/opt/monster-oven/copy.sh') ? 'copy' : args.at(-1);
  const { code = 0, prints = '', waits = false, silent = false } = says.trial?.[step] ?? {};
  writeFileSync(join(containers, name), valuesOf(args, '-l').join(','));
  writeFileSync(volume, '');
  const end = (exit, word) => {
    rmSync(join(containers, name), { force: true });
    process.stdout.write(prints, () => {
      process.stderr.write(word, () => process.exit(exit));
    });
  };
  if (step === 'copy') {
    readFileSync(0);
    setTimeout(() => end(code, ''), says.trialMs ?? 0);
    return;
  }
  // As the real one: with nobody at the other end it ends, with no word.
  process.stdin.on('end', () => end(1, '')).resume();
  const word = silent ? '' : `ended ${String(code)}\n`;
  if (!waits) setTimeout(() => end(0, word), says.trialMs ?? 0);
}

module.exports = { prepare, answer };
