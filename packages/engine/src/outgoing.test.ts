import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { toldOf, treeOf, type Files } from './fixtures/made-up-objects.cjs';
import { proven, type Told } from './outgoing.ts';

function told(before: Files, after: Files): { told: Told; tree: string } {
  return toldOf(before, after);
}
const blobOf = (text: string) =>
  createHash('sha1')
    .update(`blob ${String(Buffer.byteLength(text))}\0${text}`)
    .digest('hex');
const BEFORE = { 'a.ts': 'one', 'src/b.ts': 'two', 'src/c.ts': 'three' };

describe('what goes out', () => {
  it('is every file that is different, and no other', () => {
    const one = told(BEFORE, { 'a.ts': 'one', 'src/b.ts': '2', 'src/deep/new è.ts': 'new' });
    expect(proven(one.told, one.tree)).toEqual([
      {
        path: 'src/b.ts',
        before: { mode: '100644', blob: blobOf('two'), bytes: Buffer.from('two') },
        after: { mode: '100644', blob: blobOf('2'), bytes: Buffer.from('2') },
      },
      {
        path: 'src/c.ts',
        before: { mode: '100644', blob: blobOf('three'), bytes: Buffer.from('three') },
      },
      {
        path: 'src/deep/new è.ts',
        after: { mode: '100644', blob: blobOf('new'), bytes: Buffer.from('new') },
      },
    ]);
  });

  it('tells the mode of each, and a file that became a folder', () => {
    const one = told({ x: 'one' }, { 'x/y': { mode: '120000', text: '/made-up' } });
    expect(proven(one.told, one.tree)).toMatchObject([
      { path: 'x', before: { mode: '100644' } },
      { path: 'x/y', after: { mode: '120000' } },
    ]);
  });

  it.each<[string, (objects: Record<string, string>, tree: string) => void]>([
    [
      'the bytes of a file',
      (objects) => (objects[blobOf('2')] = Buffer.from('3').toString('base64')),
    ],
    [
      'the list of the files',
      (objects, tree) => (objects[tree] = treeOf({ 'a.ts': 'lie' }).objects[tree] ?? ''),
    ],
    ['one that is missing', (objects) => Reflect.deleteProperty(objects, blobOf('2'))],
  ])('is not believed when it is not what was checked: %s', (_, lie) => {
    const { told: one, tree } = told(BEFORE, { ...BEFORE, 'src/b.ts': '2' });
    const objects = { ...one.objects };
    lie(objects, tree);
    expect(() => proven({ ...one, objects }, tree)).toThrow('Not what was checked');
  });

  it.each(['..', '.', '.git', '.GIT', 'a\\b', ''])('has no file called “%s”', (name) => {
    const one = told({}, { [`src/${name}`]: 'made-up' });
    expect(() => proven(one.told, one.tree)).toThrow('Not what was checked');
  });
});
