// node scripts/end-within.mjs <minutes> <command>: runs the command, and ends it when it stands still.
// For Windows, the only system where the gates were seen to.
//
// GitHub keeps no log of a step that it cannot cancel itself. This ends the step while GitHub still
// listens, and says what ran. It is of no help when the whole computer stands still, as it did in issue
// 105. The log is public: it says names of programs and numbers, and never a command line.
import { execFile, spawn } from 'node:child_process';
import { freemem, totalmem } from 'node:os';
import { promisify } from 'node:util';

const NAMES = /^(node|electron|gh)(\.exe)?$/i;
const LISTING =
  'Get-CimInstance Win32_Process | Where-Object CreationDate | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId) $([int]((Get-Date) - $_.CreationDate).TotalSeconds) $([int](($_.KernelModeTime + $_.UserModeTime) / 1e7)) $($_.Name)" }';

/**
 * On GitHub's Windows the list takes half a second when the processors are free, and up to 30 when they
 * are full, whatever asks for it (issue 134). The limits of the gates leave it this much.
 */
const LIST_MS = 90_000;

async function listAll(signal) {
  const asked = ['-NoProfile', '-Command', LISTING];
  const { stdout } = await promisify(execFile)('powershell', asked, { signal });
  return stdout
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const [pid, parent, age, processor, ...name] = line.trim().split(/\s+/);
      return {
        ...{ pid: Number(pid), parent: Number(parent) },
        ...{ age: Number(age), processor: Number(processor), name: name.join(' ') },
      };
    });
}

/** The one and all that it started. An older child only has the id of a parent that is gone. */
function treeOf(root, all) {
  const tree = all.filter(({ pid }) => pid === root);
  for (const { pid, age } of tree)
    tree.push(
      ...all.filter((one) => one.parent === pid && one.age <= age + 1 && !tree.includes(one)),
    );
  return tree;
}

/** What `list` gives in time, or why not. Never the words of an error: they can hold a command line. */
async function askFor(list, listMs) {
  const over = AbortSignal.timeout(listMs);
  const late = new Promise((_, reject) => over.addEventListener('abort', reject));
  try {
    const all = await Promise.race([list(over), late]);
    return all.length > 0 ? { all } : { all, why: 'it named none' };
  } catch (error) {
    const why = over.aborted ? `no answer in ${listMs / 1000} s` : `it ended with ${error.code}`;
    return { all: [], why };
  }
}

/** `list` can stand still as well: what holds the command up can hold up whoever looks at it. */
export function endWithin(minutes, command, { list = listAll, listMs = LIST_MS } = {}) {
  // npm is a script on Windows, and only a shell starts it. What it says goes through here, so that
  // a program that is left does not hold the step open.
  const child = spawn(command, { shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.pipe(process.stdout);
  child.stderr.pipe(process.stderr);

  const limit = setTimeout(async () => {
    console.error(`\nStood still for ${minutes} minutes. What still runs:`);
    const gib = (bytes) => (bytes / 2 ** 30).toFixed(1);
    console.error(`Free memory: ${gib(freemem())} of ${gib(totalmem())} GiB`);
    const { all, why } = await askFor(list, listMs);
    if (why) console.error(`The programs could not be listed: ${why}`);
    const tree = treeOf(child.pid, all);
    const nameOf = (id) => all.find(({ pid }) => pid === id)?.name ?? 'one that ended';
    for (const one of all)
      if (tree.includes(one) || NAMES.test(one.name))
        console.error(
          `${one.name} of ${nameOf(one.parent)}, ${one.age} s old, ${one.processor} s of the processor`,
        );
    for (const pid of new Set([child.pid, ...tree.map((one) => one.pid)])) {
      try {
        process.kill(pid, 'SIGKILL');
      } catch {
        // It ended meanwhile.
      }
    }
    // On Windows what is said to a pipe is still on its way.
    for (const output of [process.stdout, process.stderr])
      await new Promise((resolve) => output.write('', resolve));
    process.exit(1);
  }, minutes * 60_000);

  child.on('close', (code) => {
    clearTimeout(limit);
    process.exitCode = code ?? 1;
  });
}

if (import.meta.main) {
  const [minutes, ...command] = process.argv.slice(2);
  endWithin(Number(minutes), command.join(' '));
}
