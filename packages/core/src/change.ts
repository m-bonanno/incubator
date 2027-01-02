/** A file that Claude changed, read by the program and not told by Claude. */
export interface ChangedFile {
  readonly path: string;
  readonly is: 'new' | 'changed' | 'deleted';
  /** A link, or a file that became a program or is one no more: neither can go in a pull request. */
  readonly odd?: true;
  /** Of its lines. Not there when it is not text. */
  readonly added?: number;
  readonly removed?: number;
  /** As git writes them, each with its sign. Not there when they are too many to be shown. */
  readonly lines?: string;
  /** The marks of a conflict are in the lines that are new, shown or not. */
  readonly marked?: true;
}

/** All that changed from the files as GitHub gave them. */
export interface ReadChange {
  /** Git's own name for the files as they are with the change: another name is another change. */
  readonly tree: string;
  readonly files: readonly ChangedFile[];
}

/** What is more than this is not a small issue. */
export const SMALL = { files: 10, lines: 400 };

/** How many files, and how many lines that are new or taken away. */
export const extentOf = (files: readonly ChangedFile[]) => ({
  files: files.length,
  lines: files.reduce((sum, { added = 0, removed = 0 }) => sum + added + removed, 0),
});

export function isTooLarge(all: readonly ChangedFile[]): boolean {
  const { files, lines } = extentOf(all);
  return files > SMALL.files || lines > SMALL.lines;
}

/** Nobody can tell what is in it: one byte that is not text is enough to hide all the others. */
export const isHidden = ({ is, added }: ChangedFile): boolean =>
  is !== 'deleted' && added === undefined;

const FOLDERS = ['.github', '.claude', '.husky', '.githooks'];
const FILES = [
  ...['claude.md', 'claude.local.md', 'agents.md', '.mcp.json', 'package.json', '.npmrc'],
  ...['package-lock.json', 'npm-shrinkwrap.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lock'],
  ...['bun.lockb', '.gitmodules', '.gitattributes', 'codeowners'],
];
/** What runs at a commit, for those that are not in a folder of hooks. */
const HOOKS =
  /^(?:\.?lefthook(?:-local)?\.(?:ya?ml|toml|json)|\.pre-commit-config\.ya?ml|\.lintstagedrc(?:\..+)?|lint-staged\.config\..+)$/;

/** The rules of the work, the scripts and the packages: none of them changes without the owner. */
export function isProtected({ path, odd }: Pick<ChangedFile, 'path' | 'odd'>): boolean {
  const parts = path.toLowerCase().split('/');
  const name = parts.at(-1) ?? '';
  return (
    odd === true ||
    parts.slice(0, -1).some((part) => FOLDERS.includes(part)) ||
    FILES.includes(name) ||
    HOOKS.test(name)
  );
}

const TEST_FOLDERS = new Set([
  ...['test', 'tests', '__tests__', 'e2e', 'fixtures', '__fixtures__', '__snapshots__'],
]);

/** By its name. */
export function isTestFile(path: string): boolean {
  const parts = path.toLowerCase().split('/');
  const name = parts.pop() ?? '';
  return /\.(?:test|spec)\./.test(name) || parts.some((part) => TEST_FOLDERS.has(part));
}

/** Of the checks of a repository, those that run its tests. */
export const isTestCheck = (name: string): boolean => /^tests?(?:$|[:._-])/i.test(name);
