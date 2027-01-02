// Makes the installer for Windows, in release/: `npm run installer`. Nothing is published.
// What is in it, and why: docs/adr/0011-an-installer-for-windows.md.
import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { installerVersion } from './installer-version.mjs';

if (process.platform !== 'win32')
  throw new Error('The installer is for Windows, and is made there');

const ROOT = join(import.meta.dirname, '..');
const SHELL = join(ROOT, 'packages/shell');
const ofShell = createRequire(join(SHELL, 'package.json'));
const ofPage = createRequire(join(ROOT, 'packages/page/package.json'));

const described = () =>
  execFileSync('git', ['describe', '--tags', '--long', '--dirty', '--match', 'v*'], {
    cwd: ROOT,
    encoding: 'utf8',
  }).trim();

const { productName } = JSON.parse(await readFile(join(SHELL, 'package.json'), 'utf8'));
// The options are for the tests, which never touch the app of who runs them.
const { values } = parseArgs({
  options: {
    name: { type: 'string', default: productName },
    version: { type: 'string' },
    out: { type: 'string', default: join(ROOT, 'release') },
    quick: { type: 'boolean', default: false },
  },
});
const { name, quick } = values;
const version = values.version ?? installerVersion(described());
const out = resolve(values.out);
const id = name.toLowerCase().replaceAll(' ', '-');

/**
 * The code in two files of JavaScript, since Node refuses TypeScript in `node_modules`, where the
 * packages of this repository would be. Around them each folder is where the code looks for it.
 */
async function gather(app) {
  const { build } = ofPage('vite');
  await build({
    root: SHELL,
    configFile: false,
    logLevel: 'warn',
    ssr: { noExternal: true, external: ['electron'] },
    build: {
      ssr: true,
      target: 'node24',
      outDir: join(app, 'shell/src'),
      emptyOutDir: true,
      rolldownOptions: {
        input: [join(SHELL, 'src/main.ts'), join(SHELL, 'src/engine-entry.ts')],
        output: { entryFileNames: '[name].js', chunkFileNames: '[name].js' },
      },
    },
  });
  await cp(join(SHELL, 'src/preload.cjs'), join(app, 'shell/src/preload.cjs'));
  await cp(join(SHELL, 'icons'), join(app, 'shell/icons'), { recursive: true });
  await cp(join(ROOT, 'packages/page/dist'), join(app, 'page/dist'), { recursive: true });
  await cp(join(ROOT, 'packages/engine/container'), join(app, 'shell/container'), {
    recursive: true,
    filter: (file) => !/\.(?:test|real)\.ts$/.test(file),
  });
  const about = { name: id, productName: name, version, type: 'module', main: 'shell/src/main.js' };
  const more = { description: name, author: 'Monster Oven', license: 'MIT' };
  await writeFile(join(app, 'package.json'), JSON.stringify({ ...about, ...more }));
}

const folder = await mkdtemp(join(tmpdir(), 'monster-oven-installer-'));
try {
  const app = join(folder, 'app');
  await gather(app);
  const { build } = ofShell('electron-builder');
  const made = await build({
    projectDir: app,
    publish: 'never',
    x64: true,
    win: ['nsis'],
    config: {
      appId: `io.github.m-bonanno.${id}`,
      productName: name,
      directories: { app, output: join(folder, 'out') },
      electronVersion: ofShell('electron/package.json').version,
      // The one that the tests of the app use. In Node, the package is the path of its program.
      electronDist: dirname(ofShell('electron')),
      electronLanguages: ['en-US', 'it'],
      // `wslc` reads the files of the container from the disk, and so cannot from an archive.
      asar: false,
      npmRebuild: false,
      compression: quick ? 'store' : 'normal',
      win: { icon: join(SHELL, 'icons/icon.ico'), signExecutable: false },
      nsis: {
        include: join(SHELL, 'installer/installer.nsh'),
        installerLanguages: ['en_US', 'it_IT'],
        artifactName: `${id}-\${version}.\${ext}`,
        createDesktopShortcut: false,
        deleteAppDataOnUninstall: false,
        differentialPackage: false,
        packElevateHelper: false,
      },
    },
  });
  const installer = made.find((file) => file.endsWith('.exe'));
  if (installer === undefined) throw new Error('No installer was made');
  await mkdir(out, { recursive: true });
  await cp(installer, join(out, basename(installer)));
  console.log(`The installer of ${version}: ${join(out, basename(installer))}`);
} finally {
  await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
