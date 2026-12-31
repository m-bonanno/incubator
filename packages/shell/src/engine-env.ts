import { ghVariables } from '@monster-oven/engine';

/**
 * All that the engine gets, built from nothing. Never empty: Electron gives a utility process with
 * an empty list the app's whole environment.
 */
export function engineEnv(options: {
  readonly pageDir: string;
  readonly dataDir: string;
  readonly from: Readonly<Record<string, string | undefined>>;
  readonly platform: NodeJS.Platform;
}): Record<string, string> {
  return {
    MONSTER_OVEN_PAGE: options.pageDir,
    MONSTER_OVEN_DATA: options.dataDir,
    ...ghVariables(options.from, options.platform),
  };
}
