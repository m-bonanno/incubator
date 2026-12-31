import { describe, expect, it } from 'vitest';
import { ghEnv, ghVariables } from './gh-variables.ts';

const NAMES = [
  'PATH',
  'APPDATA',
  'LOCALAPPDATA',
  'SystemRoot',
  'HOME',
  'GH_CONFIG_DIR',
  'XDG_CONFIG_HOME',
  'XDG_STATE_HOME',
  'HTTPS_PROXY',
  'HTTP_PROXY',
  'NO_PROXY',
  'https_proxy',
  'http_proxy',
  'no_proxy',
  'GH_TOKEN',
  'GITHUB_TOKEN',
  'GH_HOST',
  'GH_TELEMETRY',
  'DBUS_SESSION_BUS_ADDRESS',
  'MONSTER_OVEN_PAGE',
  'MONSTER_OVEN_DATA',
  'MADE_UP_VARIABLE',
];
const everything = Object.fromEntries(NAMES.map((name) => [name, `made-up ${name}`]));

const onBoth = [
  'GH_CONFIG_DIR',
  'XDG_CONFIG_HOME',
  'XDG_STATE_HOME',
  'HTTPS_PROXY',
  'HTTP_PROXY',
  'NO_PROXY',
];
const WINDOWS = ['PATH', 'APPDATA', 'LOCALAPPDATA', 'SystemRoot', ...onBoth];
const LINUX = ['PATH', 'HOME', ...onBoth, 'https_proxy', 'http_proxy', 'no_proxy'];

describe.each<[NodeJS.Platform, string[]]>([
  ['win32', WINDOWS],
  ['linux', LINUX],
])('what gh needs on %s', (platform, names) => {
  it('is picked by name, with its value, and nothing else is', () => {
    expect(ghVariables(everything, platform)).toEqual(
      Object.fromEntries(names.map((name) => [name, `made-up ${name}`])),
    );
  });

  it('is nothing when nothing is set', () => {
    expect(ghVariables({ PATH: undefined }, platform)).toEqual({});
  });

  it('goes to gh with its statistics off, whatever the person set', () => {
    const env = ghEnv(everything, platform);
    expect(Object.keys(env).sort()).toEqual([...names, 'GH_TELEMETRY'].sort());
    expect(env.GH_TELEMETRY).toBe('0');
    expect(ghEnv({ GH_TELEMETRY: '1' }, platform)).toEqual({ GH_TELEMETRY: '0' });
  });
});
