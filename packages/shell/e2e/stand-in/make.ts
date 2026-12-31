import { copyFile, link, mkdir, readFile, rename, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const WINDOWS = process.platform === 'win32';

/** Two folders, each the whole PATH of an app: one has the stand-in for `gh`, one has none. */
export async function makePaths(folder: string): Promise<{ with: string; without: string }> {
  const paths = { with: join(folder, 'with-gh'), without: join(folder, 'without-gh') };
  for (const path of Object.values(paths)) {
    await mkdir(path);
    // Its own folder, /usr/bin, can hold the real `gh`.
    if (!WINDOWS) await symlink('/usr/bin/setpriv', join(path, 'setpriv'));
  }
  const gh = join(paths.with, WINDOWS ? 'gh.exe' : 'gh');
  await link(process.execPath, gh).catch(() => copyFile(process.execPath, gh));
  return paths;
}

/** `gh` as it exits, an answer of GitHub, or none ever. */
export type Reply =
  | { readonly status?: number; readonly headers?: Record<string, string>; readonly body: object }
  | { readonly exit: number; readonly stderr?: string }
  | { readonly never: true };

/** By the address, or by the query's name and what it is asked of. `*` is for every call. */
export type Scenario = Readonly<Record<string, Reply>>;

export interface Called {
  readonly args: readonly string[];
  readonly input?: string;
  readonly variables: Readonly<Record<string, string>>;
}

export interface StandIn {
  /** Can be called while the app runs. */
  readonly says: (scenario: Scenario) => Promise<void>;
  readonly calls: () => Promise<Called[]>;
}

/** `folder` is outside the app's data, which must hold nothing of a scenario. */
export async function prepareStandIn(
  folder: string,
  userData: string,
  scenario: Scenario,
): Promise<StandIn> {
  const says = async (next: Scenario) => {
    await writeFile(join(folder, 'scenario.new'), JSON.stringify(next));
    await rename(join(folder, 'scenario.new'), join(folder, 'scenario.json'));
  };
  await says(scenario);
  await writeFile(join(folder, 'calls.jsonl'), '');
  await writeFile(
    join(userData, 'api.js'),
    `require(${JSON.stringify(join(import.meta.dirname, 'api.cjs'))})(${JSON.stringify(folder)});\n`,
  );
  return {
    says,
    calls: async () =>
      (await readFile(join(folder, 'calls.jsonl'), 'utf8'))
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as Called),
  };
}
