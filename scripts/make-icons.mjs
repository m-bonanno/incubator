// Makes the pictures of the window from the logo of docs/brand. Electron draws them: `npm run icons`.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { app, BrowserWindow } from 'electron';

const BRAND = join(import.meta.dirname, '../docs/brand');
const ICONS = join(import.meta.dirname, '../packages/shell/icons');

/** Those that Electron advises for Windows: https://www.electronjs.org/docs/latest/api/native-image */
const SIZES = [16, 20, 24, 32, 40, 48, 64, 256];

// The same points on every computer, whatever its graphics card.
app.disableHardwareAcceleration();

/** An .ico is a list of pictures: a header, 16 bytes to say what each one is, then the PNGs. */
function icoOf(pictures) {
  const header = Buffer.alloc(6 + 16 * pictures.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pictures.length, 4);
  let offset = header.length;
  pictures.forEach(({ size, png }, index) => {
    const entry = 6 + 16 * index;
    // One byte each: 256 is written as 0.
    header.writeUInt8(size % 256, entry);
    header.writeUInt8(size % 256, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(png.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...pictures.map(({ png }) => png)]);
}

async function draw(window, size) {
  const svg = await readFile(join(BRAND, size < 32 ? 'logo-small.svg' : 'logo.svg'), 'base64');
  const address = await window.webContents.executeJavaScript(`(async () => {
    const logo = new Image();
    logo.src = 'data:image/svg+xml;base64,${svg}';
    await logo.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = ${size};
    canvas.getContext('2d').drawImage(logo, 0, 0, ${size}, ${size});
    return canvas.toDataURL('image/png');
  })()`);
  return { size, png: Buffer.from(address.split(',')[1], 'base64') };
}

async function makeIcons() {
  const window = new BrowserWindow({ show: false });
  await window.loadURL('about:blank');
  const pictures = [];
  for (const size of SIZES) pictures.push(await draw(window, size));
  await mkdir(ICONS, { recursive: true });
  await writeFile(join(ICONS, 'icon.ico'), icoOf(pictures));
  await writeFile(join(ICONS, 'icon.png'), pictures.at(-1).png);
}

// Not awaited at the top of a module: Electron waits for the module before it is ready.
app
  .whenReady()
  .then(makeIcons)
  .then(
    () => app.exit(0),
    (error) => {
      console.error(error);
      app.exit(1);
    },
  );
