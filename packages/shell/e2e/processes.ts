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
          'Get-CimInstance Win32_Process | Where-Object CreationDate | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId) $($_.CreationDate.ToUniversalTime().ToString(\'o\'))" }',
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

/** The process and every descendant of it. */
export async function processTree(root: number): Promise<Listed[]> {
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

export async function stillThere(processes: readonly Listed[]): Promise<Listed[]> {
  const all = await listProcesses();
  return processes.filter((one) =>
    all.some(({ pid, started }) => pid === one.pid && started === one.started),
  );
}

/** What is left of them after the time given, at most. */
export async function leftAfter(processes: readonly Listed[], ms: number): Promise<Listed[]> {
  const end = Date.now() + ms;
  let left = await stillThere(processes);
  while (left.length > 0 && Date.now() < end) {
    await wait(100);
    left = await stillThere(left);
  }
  return left;
}

export async function endThem(processes: readonly Listed[]): Promise<void> {
  for (const { pid } of await stillThere(processes)) {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // It ended meanwhile.
    }
  }
}
