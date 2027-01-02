// The objects of git for made-up files, as its containers give them: `files` has, by its path, the
// text of each, or `{ mode, text }`.
const { createHash } = require('node:crypto');

const nameOf = (type, bytes) =>
  createHash('sha1').update(`${type} ${bytes.length}\0`).update(bytes).digest('hex');
const plain = (file) => (typeof file === 'string' ? { mode: '100644', text: file } : file);

/** The name of the folder that has them all, and every object in it, in base64. */
function treeOf(files) {
  const objects = {};
  const keep = (type, bytes) => {
    const name = nameOf(type, bytes);
    objects[name] = bytes.toString('base64');
    return name;
  };
  const entries = [];
  const folders = new Map();
  for (const [path, file] of Object.entries(files)) {
    const at = path.indexOf('/');
    if (at !== -1) {
      const folder = path.slice(0, at);
      folders.set(folder, { ...folders.get(folder), [path.slice(at + 1)]: file });
      continue;
    }
    const { mode, text } = plain(file);
    entries.push([mode, path, keep('blob', Buffer.from(text))]);
  }
  for (const [name, inside] of folders) {
    const one = treeOf(inside);
    Object.assign(objects, one.objects);
    entries.push(['40000', name, one.name]);
  }
  const bytes = entries.flatMap(([mode, name, one]) => [
    Buffer.from(`${mode} ${name}\0`),
    Buffer.from(one, 'hex'),
  ]);
  return { name: keep('tree', Buffer.concat(bytes)), objects };
}

/** What is checked, and what a container gives of it. */
function toldOf(before, after) {
  const [base, tree] = [treeOf(before), treeOf(after)];
  return {
    tree: tree.name,
    told: { base: base.name, objects: { ...base.objects, ...tree.objects } },
  };
}

/** The same files as GitHub has them: the mode and the name of each. */
const filesOf = (files) =>
  Object.fromEntries(
    Object.entries(files).map(([path, file]) => {
      const { mode, text } = plain(file);
      return [path, { mode, sha: nameOf('blob', Buffer.from(text)) }];
    }),
  );

module.exports = { blobOf: (bytes) => nameOf('blob', bytes), filesOf, toldOf, treeOf };
