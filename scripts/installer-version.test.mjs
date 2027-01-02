import semver from 'semver';
import { describe, expect, it } from 'vitest';
import { installerVersion } from './installer-version.mjs';

describe('installerVersion', () => {
  it('is that of the release, when nothing came after it', () => {
    expect(installerVersion('v1.0.0-beta.18-0-g112fab9')).toBe('1.0.0-beta.18');
    expect(installerVersion('v1.2.3-0-g112fab9')).toBe('1.2.3');
  });

  it('says how many commits came after the release', () => {
    expect(installerVersion('v1.0.0-beta.18-3-g112fab9')).toBe('1.0.0-beta.18.3');
    expect(installerVersion('v1.2.3-4-g112fab9')).toBe('1.2.4-0.4');
  });

  // An update is offered by this order alone.
  it('comes after the release it was made from, and before any that follows', () => {
    const inOrder = [
      '1.0.0-beta.18',
      installerVersion('v1.0.0-beta.18-3-g112fab9'),
      installerVersion('v1.0.0-beta.18-12-g112fab9'),
      '1.0.0-beta.19',
      '1.0.0',
      installerVersion('v1.0.0-4-g112fab9'),
      '1.0.1-beta.1',
      '1.0.1',
    ];
    expect(semver.sort([...inOrder].reverse())).toEqual(inOrder);
  });

  it('refuses changes that are in no commit, which no version can name', () => {
    expect(() => installerVersion('v1.0.0-beta.18-0-g112fab9-dirty')).toThrow('not committed');
  });

  it('refuses what is not a release', () => {
    for (const other of ['', '112fab9', 'v1-3-g112fab9', 'v1.0.0', 'x1.0.0-3-g112fab9']) {
      expect(() => installerVersion(other)).toThrow('No release');
    }
  });
});
