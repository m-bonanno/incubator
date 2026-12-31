const ON_WINDOWS = ['PATH', 'APPDATA', 'LOCALAPPDATA', 'SystemRoot'];
const ELSEWHERE = ['PATH', 'HOME'];
const ON_BOTH = ['GH_CONFIG_DIR', 'XDG_CONFIG_HOME', 'XDG_STATE_HOME'];
const PROXIES = ['HTTPS_PROXY', 'HTTP_PROXY', 'NO_PROXY'];

type Variables = Readonly<Record<string, string | undefined>>;

/**
 * What `gh` needs to be found, to find the person's sign-in and to keep its own files in their
 * place. Picked by name, so that a token found in a variable is never passed on. A proxy's address
 * can hold a password: it is never logged.
 */
export function ghVariables(from: Variables, platform: NodeJS.Platform): Record<string, string> {
  const names =
    platform === 'win32'
      ? [...ON_WINDOWS, ...ON_BOTH, ...PROXIES]
      : // On Windows a name has no case, and both would be the same variable twice.
        [...ELSEWHERE, ...ON_BOTH, ...PROXIES, ...PROXIES.map((name) => name.toLowerCase())];
  return Object.fromEntries(
    names.flatMap((name) => {
      const value = from[name];
      return value === undefined ? [] : [[name, value]];
    }),
  );
}

export function ghEnv(from: Variables, platform: NodeJS.Platform): Record<string, string> {
  return { ...ghVariables(from, platform), GH_TELEMETRY: '0' };
}
