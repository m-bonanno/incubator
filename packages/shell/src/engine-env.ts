/**
 * All that the engine gets, built from nothing. Never empty: Electron gives a utility process with
 * an empty list the app's whole environment.
 */
export function engineEnv(pageDir: string, systemRoot: string | undefined): Record<string, string> {
  return {
    MONSTER_OVEN_PAGE: pageDir,
    ...(systemRoot === undefined ? {} : { SystemRoot: systemRoot }),
  };
}
