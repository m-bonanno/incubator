import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { OpenedApp } from './open-app.ts';

const run = promisify(execFile);

/** What the system itself holds as the picture of a window: Electron cannot be asked for it. */
export interface WindowIcon {
  readonly size: number;
  /** Red, green, blue and opacity, at a point of the logo's own drawing, which is 128 wide. */
  readonly at: (x: number, y: number) => readonly number[];
}

function iconOf(size: number, argb: readonly number[]): WindowIcon {
  return {
    size,
    at: (x, y) => {
      const column = Math.floor((x * size) / 128);
      const row = Math.floor((y * size) / 128);
      const value = argb[row * size + column] ?? 0;
      return [(value >>> 16) & 255, (value >>> 8) & 255, value & 255, value >>> 24];
    },
  };
}

// WM_GETICON: 0 is the small picture, of the title, and 1 the big one, of the taskbar and Alt+Tab.
const ON_WINDOWS = `
Add-Type -AssemblyName System.Drawing
Add-Type -Name User -Namespace Win -MemberDefinition '[DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr window, uint message, IntPtr kind, IntPtr dpi);'
foreach ($kind in 0, 1) {
  $handle = [Win.User]::SendMessage([IntPtr][long]$env:WINDOW, 0x7F, [IntPtr]$kind, [IntPtr]::Zero)
  if ($handle -eq [IntPtr]::Zero) { continue }
  $picture = [Drawing.Icon]::FromHandle($handle).ToBitmap()
  $points = foreach ($y in 0..($picture.Height - 1)) { foreach ($x in 0..($picture.Width - 1)) { $picture.GetPixel($x, $y).ToArgb() } }
  "$($picture.Width) $points"
}`;

async function onWindows(window: string): Promise<WindowIcon[]> {
  const { stdout } = await run('powershell', ['-NoProfile', '-Command', ON_WINDOWS], {
    env: { ...process.env, WINDOW: window },
  });
  return stdout
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const [size = 0, ...argb] = line.trim().split(' ').map(Number);
      return iconOf(size, argb);
    });
}

async function onLinux(window: string): Promise<WindowIcon[]> {
  const { stdout } = await run(
    'xprop',
    ['-id', window, '-notype', '-f', '_NET_WM_ICON', '32c', '_NET_WM_ICON'],
    { maxBuffer: 16 * 1024 * 1024 },
  );
  const numbers = (stdout.split('=')[1] ?? '').split(',').map(Number);
  const icons: WindowIcon[] = [];
  // One after the other: its width, its height, its points.
  while (numbers.length > 2) {
    const [width = 0, height = 0] = numbers.splice(0, 2);
    icons.push(iconOf(width, numbers.splice(0, width * height)));
  }
  return icons;
}

export async function iconsOf(app: OpenedApp): Promise<WindowIcon[]> {
  const window = await app.electron.evaluate(({ BrowserWindow }) => {
    const handle = BrowserWindow.getAllWindows()[0]?.getNativeWindowHandle();
    return String(handle?.readUInt32LE(0) ?? 0);
  });
  return process.platform === 'win32' ? onWindows(window) : onLinux(window);
}
