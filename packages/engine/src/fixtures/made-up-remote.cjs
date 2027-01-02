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
  return changedBetween(state.commits[parents[0]]?.files ?? {}, files);
}

function changedBetween(before, files) {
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

/** A commit and all those before it, the nearest first. */
function until(state, last) {
  const all = [last];
  for (const one of all) {
    for (const parent of state.commits[one].parents) if (!all.includes(parent)) all.push(parent);
  }
  return all;
}

/** How `later` is to `first`, and what it changes since the two have gone apart. */
function compared(state, first, later) {
  const [from, to] = [first, later].map((one) => state.refs[one.replace('refs/heads/', '')] ?? one);
  if (!state.commits[from] || !state.commits[to]) return missing;
  const isBehind = until(state, from).includes(to);
  const status = until(state, to).includes(from) ? 'ahead' : isBehind ? 'behind' : 'diverged';
  const both = until(state, to).find((one) => until(state, from).includes(one));
  return {
    body: {
      status: from === to ? 'identical' : status,
      merge_base_commit: { sha: both },
      files: changedBetween(state.commits[both]?.files ?? {}, state.commits[to].files),
    },
  };
}

const isTreeOf = (files) => createHash('sha1').update(JSON.stringify(Object.entries(files).sort()));
const treeSha = (files) => isTreeOf(files).digest('hex');

/** The same, for objects that no branch has yet: GitHub gives them to nobody. */
function createObject(state, what, sentBody) {
  state.loose ??= { blobs: {}, trees: {} };
  const { blobs, trees } = state.loose;
  const made = (sha) => ({ status: 201, body: { sha } });
  if (what === 'blobs') {
    const sha = blobOf(Buffer.from(sentBody.content, sentBody.encoding));
    blobs[sha] = true;
    return made(sha);
  }
  if (what === 'trees') {
    const on = Object.values(state.commits).find(
      ({ files }) => treeSha(files) === sentBody.base_tree,
    );
    if (!on) return { status: 422, body: { message: 'base_tree is not a valid tree oid' } };
    const all = new Map(Object.entries(on.files));
    for (const { path, mode, type, sha } of sentBody.tree) {
      if (type !== 'blob' || mode !== '100644') return no('tree.type is not as made up');
      if (sha === null && !all.has(path)) return no('GitRPC::BadObjectState');
      if (sha !== null && !blobs[sha]) return no(`tree.sha ${sha} is not a valid blob`);
      if (sha === null) all.delete(path);
      else all.set(path, { mode, sha });
    }
    const files = Object.fromEntries(all);
    trees[treeSha(files)] = files;
    return made(treeSha(files));
  }
  const { message, tree, parents } = sentBody;
  if (!message || !trees[tree]) return no('Tree SHA does not exist');
  if (!parents.every((one) => state.commits[one])) return no('Parent SHA does not exist');
  const sha = createHash('sha1')
    .update(JSON.stringify([message, tree, parents]))
    .digest('hex');
  state.commits[sha] = { parents, files: trees[tree], message: { headline: message } };
  return made(sha);
}

function moveRef(state, name, { sha, force }) {
  if (!state.refs[name]) return { status: 422, body: { message: 'Reference does not exist' } };
  if (!state.commits[sha]) return { status: 422, body: { message: 'Object does not exist' } };
  if (state.isLinear && state.commits[sha].parents.length > 1) {
    return { status: 422, body: { message: 'This branch must not contain merge commits.' } };
  }
  if (!force && !until(state, sha).includes(state.refs[name])) {
    return { status: 422, body: { message: 'Update is not a fast forward' } };
  }
  state.refs[name] = sha;
  return { body: { ref: `refs/heads/${name}`, object: { sha } } };
}

/** Only one of which it is said whether it is in conflict. */
function pullOf(state, { id, number }) {
  const one = state.pulls.find((pull) => pull.number === number);
  if (id !== state.nodeId || one?.conflict === undefined) return undefined;
  const { title, body, head, base, conflict } = one;
  const nodes = [{ commit: { oid: state.refs[head], committedDate: '2027-01-01T09:00:00Z' } }];
  const pullRequest = {
    ...{ number, title, body, state: one.state.toUpperCase(), url: `https://github.com/${number}` },
    ...{ isDraft: false, mergeable: conflict ? 'CONFLICTING' : 'MERGEABLE', baseRefName: base },
    ...{ headRefName: head, changedFiles: 1, viewerMergeHeadlineText: title, commits: { nodes } },
    ...{ mergeStateStatus: conflict ? 'DIRTY' : 'CLEAN', viewerDidAuthor: true },
  };
  const viewer = { login: state.account ?? 'made-up-person' };
  return { body: { data: { viewer, node: { databaseId: state.id, pullRequest } } } };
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
    if (/^query pull\b/.test(query)) return pullOf(state, variables);
    return /^mutation createCommit\b/.test(query) ? createCommit(state, variables) : undefined;
  }
  const [, id, path = ''] = /^repositories\/(\d+)\/(.*)$/.exec(args.at(-1)) ?? [];
  if (Number(id) !== state.id) return undefined;
  if (args.includes('POST')) {
    if (path === 'git/refs') return createRef(state, sentBody);
    const [, object] = /^git\/(blobs|trees|commits)$/.exec(path) ?? [];
    if (object) return createObject(state, object, sentBody);
    return path === 'pulls' ? createPull(state, sentBody) : undefined;
  }
  if (args.includes('PATCH')) {
    const [, name] = /^git\/refs\/heads\/(.+)$/.exec(path) ?? [];
    return name && moveRef(state, decodeURIComponent(name), sentBody);
  }
  const [, first, later] = /^compare\/([^.]+)\.\.\.([^?]+)/.exec(path) ?? [];
  if (first) return compared(state, decodeURIComponent(first), decodeURIComponent(later));
  const [, number] = /^pulls\/(\d+)$/.exec(path) ?? [];
  if (number) {
    const one = state.pulls.find((pull) => pull.number === Number(number));
    if (!one) return undefined;
    return { body: { state: one.state, base: { ref: one.base }, merged: false } };
  }
  const [, bare] = /^git\/commits\/(\w+)$/.exec(path) ?? [];
  if (bare) {
    const one = state.commits[bare];
    return one ? { body: { sha: bare, tree: { sha: treeSha(one.files) } } } : missing;
  }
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
