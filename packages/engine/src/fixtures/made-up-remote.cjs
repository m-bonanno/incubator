// A made-up repository on GitHub that can be written: it refuses and answers as GitHub's schema
// says. `state` is all that is there, as JSON, so that it can also be kept in a file.
const { createHash } = require('node:crypto');
const { blobOf, filesOf } = require('./made-up-objects.cjs');

/**
 * With one branch, `main`, and these files. `issue`: its number, and its text. `account` is who is
 * signed in, and with `isLarge` its files are too many for one answer.
 */
function remoteWith({ id, files, issue }) {
  const commit = 'a'.repeat(40);
  return {
    ...{ id, nodeId: `R_${id}`, refs: { main: commit }, pulls: [], ...(issue && { issue }) },
    commits: { [commit]: { parents: [], files: filesOf(files) } },
  };
}

const no = (message) => ({
  status: 422,
  body: { message: 'Validation Failed', errors: [{ message }] },
});
const missing = { status: 404, body: { message: 'Not Found' } };
/** With GraphQL a refusal has the status of a yes. */
const fault = (type, message) => ({
  body: {
    data: { createCommitOnBranch: null },
    errors: [{ type, path: ['createCommitOnBranch'], message }],
  },
});
const onlyHas = (what, ...names) => Object.keys(what).every((name) => names.includes(name));

function changedIn(state, sha) {
  const { parents, files } = state.commits[sha];
  const before = state.commits[parents[0]]?.files ?? {};
  return [...new Set([...Object.keys(before), ...Object.keys(files)])].flatMap((filename) => {
    const [was, is] = [before[filename], files[filename]];
    if (was?.sha === is?.sha) return [];
    return [
      { filename, sha: (is ?? was).sha, status: !is ? 'removed' : was ? 'modified' : 'added' },
    ];
  });
}

function createRef(state, { ref, sha }) {
  const [, name] = /^refs\/heads\/(.+)$/.exec(ref) ?? [];
  if (name === undefined) return no('Reference name must start with refs/heads');
  if (state.refs[name]) return { status: 422, body: { message: 'Reference already exists' } };
  // For git a name cannot be a branch and a folder of branches.
  const isIn = (one, other) => one.startsWith(`${other}/`);
  if (Object.keys(state.refs).some((one) => isIn(one, name) || isIn(name, one))) {
    return { status: 422, body: { message: 'Reference update failed' } };
  }
  if (!state.commits[sha]) return { status: 422, body: { message: 'Object does not exist' } };
  state.refs[name] = sha;
  return { status: 201, body: { ref, object: { sha } } };
}

function createPull(state, what) {
  const { title, body, head, base } = what;
  if (!onlyHas(what, 'title', 'body', 'head', 'base') || !title) return no('title is missing');
  if (!state.refs[head]) return no('head is invalid');
  if (!state.refs[base]) return no('base is invalid');
  if (state.refs[head] === state.refs[base]) return no(`No commits between ${base} and ${head}`);
  if (state.pulls.some((one) => one.head === head && one.state === 'open')) {
    return no(`A pull request already exists for acme:${head}.`);
  }
  const number = 300 + state.pulls.length;
  state.pulls.push({ number, title, body, head, base, state: 'open' });
  return { status: 201, body: { number, draft: false } };
}

function createCommit(state, { input }) {
  const { branch, expectedHeadOid, message, fileChanges } = input;
  const [name] = Object.keys(state.refs).filter((one) => branch.id === `REF_${one}`);
  if (name === undefined) return fault('NOT_FOUND', 'Could not resolve to a node');
  if (!onlyHas(input, 'branch', 'expectedHeadOid', 'message', 'fileChanges') || !message.headline) {
    return fault('UNPROCESSABLE', 'A commit message is required');
  }
  if (state.refs[name] !== expectedHeadOid) {
    return fault('STALE_DATA', `Expected branch to point to "${state.refs[name]}"`);
  }
  const { additions, deletions } = fileChanges;
  const left = { ...state.commits[expectedHeadOid].files };
  const paths = [...additions, ...deletions].map(({ path }) => path);
  if (new Set(paths).size < paths.length) return fault('UNPROCESSABLE', 'A path is there twice');
  const missed = deletions.find(({ path }) => !left[path]);
  if (missed) return fault('UNPROCESSABLE', `The path ${missed.path} does not exist`);
  const deleted = new Set(deletions.map(({ path }) => path));
  const files = Object.fromEntries(Object.entries(left).filter(([path]) => !deleted.has(path)));
  for (const { path, contents } of additions) {
    const mode = files[path]?.mode ?? '100644';
    files[path] = { mode, sha: blobOf(Buffer.from(contents, 'base64')) };
  }
  const oid = createHash('sha1')
    .update(JSON.stringify([expectedHeadOid, files]))
    .digest('hex');
  state.commits[oid] = { parents: [expectedHeadOid], files, message };
  state.refs[name] = oid;
  return { body: { data: { createCommitOnBranch: { commit: { oid } } } } };
}

function sent(state, { id, ref: qualified, branch }) {
  if (id !== state.nodeId) return undefined;
  const oid = state.refs[qualified.replace('refs/heads/', '')];
  const ref = oid && {
    id: `REF_${branch}`,
    target: { oid, parents: { nodes: state.commits[oid].parents.map((one) => ({ oid: one })) } },
  };
  const nodes = state.pulls
    .filter(({ head }) => head === branch)
    .map(({ number }) => ({ number, isCrossRepository: false }));
  const node = { databaseId: state.id, ref: ref ?? null, pullRequests: { nodes } };
  return { body: { data: { viewer: { login: state.account ?? 'made-up-person' }, node } } };
}

/** How the last commit of a branch is to another one. */
function compared(state, commit, branch) {
  const last = state.refs[branch];
  if (!last || !state.commits[commit]) return missing;
  const before = (one) => [one, ...(state.commits[one]?.parents ?? []).flatMap(before)];
  const isBehind = before(commit).includes(last);
  const status = before(last).includes(commit) ? 'ahead' : isBehind ? 'behind' : 'diverged';
  return { body: { status: last === commit ? 'identical' : status } };
}

const folderSha = (commit, path) => createHash('sha1').update(`${commit} ${path}`).digest('hex');
/** What is in one folder alone, by the commit or by the name of the folder. */
function folderOf(state, sha) {
  for (const [commit, { files }] of Object.entries(state.commits)) {
    const folders = Object.keys(files).flatMap((path) =>
      path.split('/').map((_, at, all) =>
        all
          .slice(0, at)
          .map((name) => `${name}/`)
          .join(''),
      ),
    );
    const under = [...new Set(folders)].find(
      (path) => sha === (path === '' ? commit : folderSha(commit, path)),
    );
    if (under === undefined) continue;
    const names = Object.keys(files).filter((path) => path.startsWith(under));
    const inside = [...new Set(names.map((path) => path.slice(under.length).split('/')[0]))];
    return inside.map((path) => {
      const file = files[under + path];
      if (file) return { path, type: 'blob', ...file };
      return { path, type: 'tree', mode: '040000', sha: folderSha(commit, `${under}${path}/`) };
    });
  }
  return undefined;
}

function issueOf({ id, nodeId, issue }, asked) {
  if (asked.id !== nodeId || asked.number !== issue?.number) return undefined;
  return { body: { data: { node: { databaseId: id, issue: { state: 'OPEN', ...issue } } } } };
}

/** Undefined when it is asked for something else. What is written is written in `state`. */
function answerOf(state, args, input) {
  const sentBody = input === undefined ? undefined : JSON.parse(input);
  if (args.includes('graphql')) {
    const { query, variables } = sentBody;
    if (/^query sent\b/.test(query)) return sent(state, variables);
    if (/^query issue\b/.test(query)) return issueOf(state, variables);
    return /^mutation createCommit\b/.test(query) ? createCommit(state, variables) : undefined;
  }
  const [, id, path = ''] = /^repositories\/(\d+)\/(.*)$/.exec(args.at(-1)) ?? [];
  if (Number(id) !== state.id) return undefined;
  if (args.includes('POST')) {
    if (path === 'git/refs') return createRef(state, sentBody);
    return path === 'pulls' ? createPull(state, sentBody) : undefined;
  }
  const [, first, base] = /^compare\/(\w+)\.\.\.([^?]+)/.exec(path) ?? [];
  if (first) return compared(state, first, decodeURIComponent(base).replace('refs/heads/', ''));
  const [, what, sha] = /^(git\/trees|commits)\/(\w+)/.exec(path) ?? [];
  if (what === undefined) return undefined;
  if (what === 'git/trees' && !path.endsWith('?recursive=1')) {
    const tree = folderOf(state, sha);
    return tree ? { body: { sha, tree, truncated: false } } : missing;
  }
  const commit = state.commits[sha];
  if (!commit) return missing;
  if (what === 'commits') {
    const parents = commit.parents.map((one) => ({ sha: one }));
    return { body: { sha, parents, files: changedIn(state, sha) } };
  }
  const tree = Object.entries(commit.files).map(([path, one]) => ({ path, type: 'blob', ...one }));
  return { body: { sha, tree: state.isLarge ? [] : tree, truncated: state.isLarge === true } };
}

module.exports = { answerOf, remoteWith };
