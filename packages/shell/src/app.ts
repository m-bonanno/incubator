import { join } from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, session, shell, utilityProcess } from 'electron';
import { engineEnv } from './engine-env.ts';
import { followEngine, type Ending, type FollowedEngine } from './engine-process.ts';
import { answer, waitForFolder, type Folder } from './folder.ts';
import { openLanguage } from './language.ts';
import { outsideAddress } from './outside.ts';
import { STILL_CLOSING } from './still-closing.ts';

const PAGE_DIR = join(import.meta.dirname, '../../page/dist');
/** Only Windows reads an .ico, which has a picture for each size. */
const ICON = join(
  import.meta.dirname,
  process.platform === 'win32' ? '../icons/icon.ico' : '../icons/icon.png',
);

/** After the first question. Electron itself tries for 5 s before it says that a folder is held. */
const QUIET_MS = 5_000;

const ENDINGS: Readonly<Record<Ending, string>> = {
  asked: 'The engine stopped when asked',
  forced: 'The engine was ended by force',
  'by itself': 'The engine ended by itself',
  'not ended': 'The engine had not ended when the wait was over',
};

/** `engineEntry` is read at each start of the engine: a test can give the real app another one. */
export async function startApp(options: { readonly engineEntry: string }): Promise<void> {
  if (app.commandLine.hasSwitch('no-sandbox')) {
    console.error('Monster Oven never runs without the sandbox: start it without --no-sandbox');
    app.exit(1);
    return;
  }
  // Before Electron is ready, so that the data of an app that is open is not touched.
  const folder = await firstAsk();
  if (folder === 'open') {
    app.exit(0);
    return;
  }
  app.enableSandbox();
  // Not awaited: Electron waits for this function before it is ready.
  void app.whenReady().then(async () => {
    if (folder === 'taken' || (await askWithMessage()) === 'taken') openApp(options);
    else app.exit(0);
  });
}

const question = () => join(app.getPath('userData'), 'question');
const take = () => app.requestSingleInstanceLock();

async function firstAsk(): Promise<Folder> {
  if (take()) return 'taken';
  if (process.platform !== 'win32') return 'open';
  return waitForFolder({ question: question(), take, signal: AbortSignal.timeout(QUIET_MS) });
}

async function askWithMessage(): Promise<Folder> {
  const { title, text, stop } = STILL_CLOSING[openLanguage(app.getPath('userData')).now()];
  const person = new AbortController();
  const done = new AbortController();
  void dialog
    .showMessageBox({
      type: 'info',
      title: 'Monster Oven',
      message: title,
      detail: text,
      buttons: [stop],
      signal: done.signal,
    })
    .then(() => {
      person.abort();
    });
  const folder = await waitForFolder({ question: question(), take, signal: person.signal });
  done.abort();
  return folder;
}

function openApp(options: { readonly engineEntry: string }): void {
  const window = openWindow();
  const language = openLanguage(app.getPath('userData'));
  let engine: FollowedEngine | undefined;
  let closing = false;
  let stopping = false;

  /** Lasts as long as the engine it starts. */
  async function startEngine(): Promise<void> {
    if (engine || closing) return;
    try {
      engine = forkEngine(options.engineEntry);
      const { port, secret } = await engine.ready;
      if (isClosing()) return;
      console.warn(`The engine listens on 127.0.0.1:${String(port)}`);
      addSecret(port, secret);
      await window.loadURL(`http://127.0.0.1:${String(port)}/`);
    } catch (error) {
      if (isClosing()) return;
      console.warn(`The engine did not start: ${String(error)}`);
      if (engine) console.warn(ENDINGS[await engine.stop()]);
      showStopped('failed');
      return;
    }
    const code = await engine.ended;
    if (isClosing()) return;
    console.warn(`${ENDINGS['by itself']}, with code ${String(code)}`);
    showStopped('lost');
  }

  // A function, so that each wait is followed by a fresh look.
  function isClosing(): boolean {
    return closing;
  }

  function showStopped(why: 'failed' | 'lost'): void {
    if (closing) return;
    engine = undefined;
    window.loadFile(join(PAGE_DIR, 'stopped.html'), { query: { why } }).catch((error: unknown) => {
      if (!closing) console.error(`The page cannot be shown: ${String(error)}`);
    });
  }

  window.on('closed', () => {
    closing = true;
  });
  app.on('before-quit', (event) => {
    closing = true;
    if (!engine) return;
    event.preventDefault();
    if (stopping) return;
    stopping = true;
    void engine.stop().then((ending) => {
      console.warn(ENDINGS[ending]);
      app.exit(0);
    });
  });
  app.on('second-instance', () => {
    if (closing) return;
    answer(question());
    // Asked first: on Windows a minimised window is not visible.
    if (window.isMinimized()) window.restore();
    else if (!window.isVisible()) return;
    window.focus();
  });
  ipcMain.handle('engine:start', () => {
    void startEngine();
  });

  // Started from the code it is no version: that of its package.json is made up.
  ipcMain.handle('version', () => (app.isPackaged ? app.getVersion() : undefined));
  ipcMain.handle('language:now', () => language.now());
  ipcMain.handle('language:choose', (_event, chosen: unknown) => {
    language.choose(chosen);
  });

  void startEngine();
}

function openWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 480,
    minHeight: 360,
    show: false,
    icon: ICON,
    webPreferences: {
      preload: join(import.meta.dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  // Hidden, not removed: without the menu the zoom's shortcuts go too.
  window.setMenuBarVisibility(false);
  window.once('ready-to-show', () => {
    window.show();
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    const address = outsideAddress(url);
    if (address !== undefined) {
      shell.openExternal(address).catch(() => {
        console.error('An address could not be opened in the browser');
      });
    }
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event) => {
    event.preventDefault();
  });
  return window;
}

function forkEngine(entry: string): FollowedEngine {
  const child = utilityProcess.fork(entry, [], {
    env: engineEnv({
      pageDir: PAGE_DIR,
      dataDir: app.getPath('userData'),
      from: process.env,
      platform: process.platform,
    }),
    // Not 'inherit': on Windows what the engine writes would be lost.
    stdio: 'pipe',
    serviceName: 'Monster Oven engine',
  });
  child.stdout?.pipe(process.stderr);
  child.stderr?.pipe(process.stderr);
  return followEngine(child);
}

/** The window adds it to each request, so the page never holds it. */
function addSecret(port: number, secret: string): void {
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: [`http://127.0.0.1:${String(port)}/*`] },
    ({ requestHeaders }, callback) => {
      callback({ requestHeaders: { ...requestHeaders, Authorization: `Bearer ${secret}` } });
    },
  );
}
