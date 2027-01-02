import { createHash } from 'node:crypto';
import { fields, text, type Shape } from './shapes.ts';

/** What a container gives of a change: objects of git by their names, as it says. */
export interface Told {
  /** Git's name for the files as they came. */
  readonly base: string;
  /** In base64. */
  readonly objects: Readonly<Record<string, string>>;
}

const isObjects = (value: unknown) =>
  typeof value === 'object' && value !== null && Object.values(value).every(text);
export const isTold = fields({ base: text, objects: isObjects }) as Shape<Told>;

export interface Content {
  readonly mode: string;
  /** Git's name for the bytes. */
  readonly blob: string;
  readonly bytes: Buffer;
}
/** One file that is different. A new one has no `before`, and a deleted one no `after`. */
export interface Outgoing {
  readonly path: string;
  readonly before?: Content;
  readonly after?: Content;
}

const FOLDER = '40000';
const notChecked = () => new Error('Not what was checked');

interface Entry {
  readonly mode: string;
  readonly name: string;
}

/**
 * What changes between the files as they came and `tree`, which were checked. The container is not
 * believed: the name of each object is the fingerprint of what is in it, so from the name of the
 * whole down to each file nothing can be another thing.
 */
export function proven({ base, objects }: Told, tree: string): readonly Outgoing[] {
  function read(type: 'tree' | 'blob', name: string): Buffer {
    const bytes = Buffer.from(objects[name] ?? '', 'base64');
    const own = createHash(name.length === 64 ? 'sha256' : 'sha1')
      .update(`${type} ${String(bytes.length)}\0`)
      .update(bytes)
      .digest('hex');
    if (own !== name) throw notChecked();
    return bytes;
  }

  /** What is in a folder, by its name: the mode of each and the name of its object. */
  function entriesOf(tree: string | undefined): ReadonlyMap<string, Entry> {
    const all = new Map<string, Entry>();
    if (tree === undefined) return all;
    const bytes = read('tree', tree);
    for (let at = 0; at < bytes.length;) {
      const space = bytes.indexOf(' ', at);
      const end = bytes.indexOf(0, space);
      const mode = bytes.toString('latin1', at, space);
      const file = bytes.toString('utf8', space + 1, end);
      at = end + 1 + tree.length / 2;
      const isPlain = Buffer.from(file).equals(bytes.subarray(space + 1, end));
      if (!isPlain || /^(?:\.{0,2}|\.git)$|[\\/]/i.test(file)) throw notChecked();
      all.set(file, { mode, name: bytes.toString('hex', end + 1, at) });
    }
    return all;
  }

  const contentOf = ({ mode, name }: Entry): Content => ({
    mode,
    blob: name,
    bytes: read('blob', name),
  });

  function between(
    before: string | undefined,
    after: string | undefined,
    under: string,
  ): Outgoing[] {
    const [old, now] = [entriesOf(before), entriesOf(after)];
    return [...new Set([...old.keys(), ...now.keys()])].sort().flatMap((file) => {
      const [was, is] = [old.get(file), now.get(file)];
      if (was?.name === is?.name && was?.mode === is?.mode) return [];
      const path = `${under}${file}`;
      const folder = (one: Entry | undefined) => (one?.mode === FOLDER ? one.name : undefined);
      const content = (one: Entry | undefined) =>
        one && one.mode !== FOLDER ? contentOf(one) : undefined;
      const [first, last] = [content(was), content(is)];
      const own = first ?? last;
      return [
        ...(own ? [{ path, ...(first && { before: first }), ...(last && { after: last }) }] : []),
        ...(folder(was) === undefined && folder(is) === undefined
          ? []
          : between(folder(was), folder(is), `${path}/`)),
      ];
    });
  }

  return between(base, tree, '');
}
