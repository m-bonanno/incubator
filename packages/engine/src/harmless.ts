/** Without the signs that nobody sees. One of them joins the parts of an emoji, and stays. */
const HIDDEN = /(?![\n\t\u200D])[\p{Cc}\p{Cf}\u2028\u2029]/gu;

/** GitHub closes what stands after one of these words, and what an issue says is not trusted. */
const CLOSES =
  /(?<![a-z0-9])(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)(?![a-z0-9])(?=[\s:*_~\\"'([`]*(?:(?:[\w.-]{1,100}\/[\w.-]{1,100})?#\d|gh-\d|\S{0,200}\/(?:issues|pull)\/\d))[\s:]*/gi;

/** Until there is none: without the last of two, the first one closes. */
function closingNothing(text: string): string {
  let left = text;
  for (let was = ''; was !== left;) {
    was = left;
    left = was.replaceAll(CLOSES, '');
  }
  return left;
}

/** What begins HTML, calls a person, or stands for another sign. */
const ACTS = /<(?=[a-z/!?])|(?<![a-z0-9])@(?=[a-z0-9])|&(?=#|num;|commat;)/gi;
/** A code within a line, and nothing of one that is cut. */
const CODE = /(?<!`)(`+)(?!`).+?(?<!`)\1(?!`)/g;
const CODE_OR_ACTS = new RegExp(`${CODE.source}|${ACTS.source}`, 'gi');
/** With these a code can end before it seems to: links, tables, signs taken as they are, formulas. */
const CUTS = /[[|\\$]/;

interface Line {
  readonly text: string;
  readonly isBlock: boolean;
}

/** The blocks of code begin where the line does, so that none is in a list and ends with it. */
function linesOf(text: string): { lines: readonly Line[]; open: string } {
  let open = '';
  const lines = text.split('\n').map((one): Line => {
    const [, mark = '', rest = ''] = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(one) ?? [];
    if (open !== '') {
      if (mark.startsWith(open) && /^[ \t]*$/.test(rest)) open = '';
      return { text: one, isBlock: true };
    }
    if (mark === '' || (mark.startsWith('`') && rest.includes('`'))) {
      return { text: one, isBlock: false };
    }
    open = mark;
    return { text: mark + rest, isBlock: true };
  });
  return { lines, open };
}

/**
 * Words that are not the program's, for GitHub. They close no issue, call nobody, and hide nothing
 * of what comes after them: a sign that would act has a space after it. Only what is surely code is
 * left as it is, since how GitHub reads the rest is not for a few rules to know.
 */
export function harmless(text: string): string {
  const { lines, open } = linesOf(closingNothing(text));
  const isSure = lines.every(
    (one) => one.isBlock || !(CUTS.test(one.text) || one.text.replaceAll(CODE, ' ').includes('`')),
  );
  const said = lines.map((one) => {
    if (one.isBlock) return one.text;
    if (!isSure) return one.text.replaceAll(ACTS, '$& ');
    return one.text.replaceAll(CODE_OR_ACTS, (found) =>
      found.startsWith('`') ? found : `${found} `,
    );
  });
  return [...said, ...(open === '' ? [] : [open])].join('\n');
}

/** With line ends of one kind, and nothing that the person cannot see. */
export const seenWhole = (text: string): string =>
  text.replaceAll(/\r\n?/g, '\n').replaceAll(HIDDEN, '');

/** The title is no Markdown, but it names issues and people all the same. */
export const harmlessTitle = (title: string): string =>
  title
    .replaceAll(/\s+/g, ' ')
    .replaceAll(/[\p{Cc}\p{Cf}]/gu, '')
    .replaceAll(/\S*\/(issues|pull)\/(?=\d)/g, '$1 ')
    .replaceAll(/\bgh-(?=\d)/gi, (found) => `${found.slice(0, 2)} `)
    .replaceAll(/#(?=\d)/g, ' ')
    .replaceAll(/(?<![a-z0-9])@(?=[a-z0-9])/gi, '@ ')
    .replaceAll(/\s+/g, ' ')
    .trim();
