export type PrivateKind = 'email' | 'phone' | 'secret' | 'path' | 'computer';

export interface PrivateFound {
  readonly kind: PrivateKind;
  /** As it is written in the text. */
  readonly text: string;
}

// Each part has a longest length: the text comes from a session, and must not take long to search.
const SIGNS: readonly (readonly [PrivateKind, RegExp])[] = [
  ['email', /(?<![\w.+-])[\w.+-]{1,64}@(?:[\w-]{1,63}\.){1,8}[a-z]{2,24}(?![\w-])/gi],
  ['phone', /(?<![\w.#+])\+\d{1,3}(?:[ .-]?\(?\d{2,4}\)?){2,4}(?![\w])/g],
  ['phone', /(?<![\w.#+-])3\d{2}[ .-]?\d{3}[ .-]?\d{3,4}(?![\w-])/g],
  [
    'secret',
    /(?<!\w)(?:gh[pousr]_\w{20,255}|github_pat_\w{20,255}|glpat-[\w-]{15,255}|sk-[\w-]{20,255}|xox[abeoprs]-[\w-]{10,255}|npm_\w{30,255}|AKIA[0-9A-Z]{16}|AIza[\w-]{30,255}|eyJ[\w-]{10,2000}\.[\w-]{10,2000})/g,
  ],
  ['secret', /-----BEGIN [A-Z ]{0,40}PRIVATE KEY-----/g],
  [
    'secret',
    /(?<!\w)(?:password|passwd|secret|token|api[ _-]?key)["']?\s{0,4}[:=]\s{0,4}["']?(?=[^\s"']{0,64}[^\sa-z"'.,])[^\s"']{8,255}/gi,
  ],
  ['secret', /:\/\/[^\s/:@]{1,100}:[^\s/@]{1,100}@[\w.-]{0,253}/g],
  ['path', /(?<!\w)[a-z]:[\\/]Users[\\/][^\\/\s"'`]{1,100}/gi],
  ['path', /(?<![\w./])\/(?:home|Users)\/[\w.-]{1,100}/g],
];

/** Hosts that are made up to be written, or that hide who it is. */
const OF_NOBODY = ['example.com', 'example.net', 'example.org', 'users.noreply.github.com'];
const MADE_UP_ENDS = ['.example', '.invalid', '.test'];

function isMadeUp(address: string): boolean {
  const [who = '', host = ''] = address.toLowerCase().split('@');
  return (
    ['git', 'noreply'].includes(who) ||
    OF_NOBODY.some((one) => host === one || host.endsWith(`.${one}`)) ||
    MADE_UP_ENDS.some((end) => host.endsWith(end))
  );
}

const escaped = (name: string) => name.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

/** A person's name is often in that of their repository, where everybody sees it. */
export const notPublic = (own: readonly string[], repository: string): readonly string[] =>
  own.filter((one) => !repository.toLowerCase().includes(one.toLowerCase()));

/** What should not be read by others. It can be wrong: the person has the last word. */
export function findPrivate(text: string, own: readonly string[]): readonly PrivateFound[] {
  const names = own.filter((name) => name.length > 2).map(escaped);
  const signs: typeof SIGNS = [
    ...SIGNS,
    ...(names.length === 0
      ? []
      : ([['computer', new RegExp(`(?<![\\w-])(?:${names.join('|')})(?![\\w-])`, 'gi')]] as const)),
  ];
  const found = new Map<string, PrivateFound>();
  for (const [kind, sign] of signs) {
    for (const [one] of text.matchAll(sign)) {
      if (kind === 'email' && isMadeUp(one)) continue;
      if (!found.has(one)) found.set(one, { kind, text: one });
    }
  }
  // One sign can see a part of what another has seen.
  const all = [...found.values()];
  return all.filter(({ text: one }) => !all.some(({ text: it }) => it !== one && it.includes(one)));
}
