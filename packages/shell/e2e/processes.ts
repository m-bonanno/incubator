import { execFile } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);

interface Listed {
  readonly pid: number;
  readonly parent: number;
  /** Milliseconds. With the id it names one process: an id alone is used again by another. */
  readonly started: number;
}

async function listProcesses(): Promise<Listed[]> {
  const { stdout } =
    process.platform === 'win32'
      ? await run('powershell', [
          '-NoProfile',
          '-Command',
          'Get-CimInstance -Query "SELECT ProcessId,ParentProcessId,CreationDate FROM Win32_Process" | Where-Object CreationDate | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId) $($_.CreationDate.ToUniversalTime().ToString(\'o\'))" }',
        ])
      : await run('ps', ['-eo', 'pid=,ppid=,lstart='], { env: { ...process.env, LC_ALL: 'C' } });
  return stdout
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const [pid, parent, ...started] = line.trim().split(/\s+/);
      return { pid: Number(pid), parent: Number(parent), started: Date.parse(started.join(' ')) };
    });
}

/** Windows can list a process for seconds after its end: this says whether it still runs. */
function runs(pid: number): boolean {
  try {
    return process.kill(pid, 0);
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== 'ESRCH';
  }
}

/** The process and every descendant of it. */
export async function processTree(root: number): Promise<Listed[]> {
  if (!runs(root)) return [];
  const all = await listProcesses();
  const tree = all.filter(({ pid }) => pid === root);
  // The list grows while it is walked. A child older than its parent only has a used-again id.
  for (const parent of tree) {
    tree.push(
      ...all.filter(
        (child) =>
          child.parent === parent.pid &&
          child.started >= parent.started &&
          !tree.some(({ pid }) => pid === child.pid),
      ),
    );
  }
  return tree;
}

/** Those that still run. The list, slow on Windows, is asked for only to tell a used-again id. */
async function running(processes: readonly Listed[]): Promise<Listed[]> {
  const possible = processes.filter(({ pid }) => runs(pid));
  if (possible.length === 0) return [];
  const all = await listProcesses();
  return possible.filter((one) =>
    all.some(
      // `ps` gives whole seconds, and can move by one between two calls.
      ({ pid, started }) => pid === one.pid && Math.abs(started - one.started) <= 2_000,
    ),
  );
}

/**
 * On a busy computer Electron was seen to end 14 seconds after its window, with the engine long gone.
 * What is really left does not end in this time either.
 */
const END_MS = 30_000;

/** What still runs of them once they have had the time to end. */
export async function leftAfter(processes: readonly Listed[]): Promise<Listed[]> {
  const end = Date.now() + END_MS;
  while (Date.now() < end && processes.some(({ pid }) => runs(pid))) await wait(50);
  return running(processes);
}

/** All at once, as when the computer stops. */
export async function killAtOnce(pids: readonly number[]): Promise<void> {
  for (const pid of pids) {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // It ended meanwhile.
    }
  }
  while (pids.some(runs)) await wait(20);
}

export async function endThem(processes: readonly Listed[]): Promise<void> {
  const left = await running(processes);
  for (const { pid } of left) {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // It ended meanwhile.
    }
  }
  await leftAfter(left);
}
