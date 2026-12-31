import { describe, expect, it } from 'vitest';
import { engineEnv } from './engine-env.ts';

const own = { pageDir: '/made-up/page', dataDir: '/made-up/data' };
const ofTheApp = { MONSTER_OVEN_PAGE: '/made-up/page', MONSTER_OVEN_DATA: '/made-up/data' };
const refused = {
  GH_TOKEN: 'made-up',
  GITHUB_TOKEN: 'made-up',
  GH_HOST: 'made-up',
  GH_TELEMETRY: '1',
  ANTHROPIC_API_KEY: 'made-up',
  MADE_UP_VARIABLE: 'made-up',
};

describe('what the engine gets', () => {
  it.each<[NodeJS.Platform, Record<string, string>]>([
    ['win32', { PATH: 'C:\\made-up', APPDATA: 'C:\\roaming', SystemRoot: 'C:\\Windows' }],
    ['linux', { PATH: '/made-up', HOME: '/home/made-up', https_proxy: 'http://127.0.0.1:9' }],
  ])('is its two folders and what gh needs, on %s', (platform, needed) => {
    expect(engineEnv({ ...own, from: { ...needed, ...refused }, platform })).toEqual({
      ...ofTheApp,
      ...needed,
    });
  });

  it('is never empty', () => {
    expect(engineEnv({ ...own, from: {}, platform: 'linux' })).toEqual(ofTheApp);
  });
});
