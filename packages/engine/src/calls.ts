/** One read of GitHub, as `gh` is asked for it. */
export interface Call {
  readonly name: string;
  readonly args: readonly string[];
  readonly input?: string;
}

// The person can have signed in to another host too: only this one is ever asked.
const ASK = ['api', '--include', '--hostname', 'github.com'];

/** What GitHub and the person write goes in the address encoded, so `gh` replaces nothing in it. */
function rest(name: string, id: number, rest: string): Call {
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('Not the number of a repository');
  return { name, args: [...ASK, `repositories/${String(id)}/${rest}`] };
}

/** Of what a repository has in it. */
function numbered(number: number): string {
  if (!Number.isSafeInteger(number) || number <= 0) throw new Error('Not a number of GitHub');
  return String(number);
}

export const branch = (id: number, name: string): Call =>
  rest('branch', id, `branches/${encodeURIComponent(name)}`);

export const protection = (id: number, name: string): Call =>
  rest('protection', id, `branches/${encodeURIComponent(name)}/protection`);

export const rules = (id: number, name: string, page: number): Call =>
  rest('rules', id, `rules/branches/${encodeURIComponent(name)}?per_page=100&page=${String(page)}`);

/** One set of rules, which says whether the person may go round it. */
export const ruleset = (id: number, number: number): Call =>
  rest('ruleset', id, `rulesets/${numbered(number)}`);

export const workflows = (id: number, page: number): Call =>
  rest('workflows', id, `actions/workflows?per_page=100&page=${String(page)}`);

/** The files of a branch as they are now, with nothing of their history. */
export const files = (id: number, name: string): Call =>
  rest('files', id, `tarball/${encodeURIComponent(name)}`);

/** The newest issues, closed ones too. GitHub puts the pull requests among them. */
export const newestIssues = (id: number): Call =>
  rest('newest issues', id, 'issues?state=all&sort=created&direction=desc&per_page=100');

/** Those that changed since then, in milliseconds. */
export const issuesSince = (id: number, since: number): Call =>
  rest(
    'issues since',
    id,
    `issues?state=all&sort=created&direction=desc&per_page=100&since=${encodeURIComponent(new Date(since).toISOString())}`,
  );

/** The one call that writes on GitHub. What it writes travels on the standard input. */
export function createIssue(id: number, title: string, body: string): Call {
  const { name, args } = rest('create issue', id, 'issues');
  return {
    name,
    args: [...args.slice(0, -1), '--method', 'POST', '--input', '-', ...args.slice(-1)],
    input: JSON.stringify({ title, body }),
  };
}

/** The query is constant and the values travel beside it, on the standard input. */
function graphql(name: string, query: string, variables: Readonly<Record<string, unknown>>): Call {
  return {
    name,
    args: ['api', 'graphql', ...ASK.slice(1), '--input', '-'],
    input: JSON.stringify({ query, variables }),
  };
}

const RATE = 'rateLimit{cost remaining limit resetAt}';
const PAGE = 'pageInfo{hasNextPage endCursor}';

// Without the second filter the repositories of organisations are left out, with no error.
const MINE = `query mine($after:String){${RATE} viewer{repositories(first:100,after:$after,
  affiliations:[OWNER,COLLABORATOR,ORGANIZATION_MEMBER],
  ownerAffiliations:[OWNER,COLLABORATOR,ORGANIZATION_MEMBER],
  orderBy:{field:PUSHED_AT,direction:DESC}){${PAGE} nodes{
    id databaseId nameWithOwner isPrivate isArchived isEmpty hasIssuesEnabled
    hasPullRequestsEnabled viewerPermission defaultBranchRef{name}}}}}`;

export const mine = (after?: string): Call => graphql('mine', MINE, { after: after ?? null });

const PROFILE = `query profile($id:ID!,$ref:String!,$root:String!,$flows:String!){${RATE}
  node(id:$id){... on Repository{
    databaseId nameWithOwner viewerPermission
    squashMergeAllowed mergeCommitAllowed rebaseMergeAllowed
    defaultBranchRef{name}
    ref(qualifiedName:$ref){name refUpdateRule{
      requiredApprovingReviewCount requiresCodeOwnerReviews requiresConversationResolution
      requiresLinearHistory requiresSignatures requiredStatusCheckContexts}}
    tags:refs(refPrefix:"refs/tags/"){totalCount}
    releases{totalCount}
    root:object(expression:$root){... on Tree{entries{name}}}
    flows:object(expression:$flows){... on Tree{entries{name object{... on Blob{text isTruncated}}}}}
  }}}`;

export const profile = (nodeId: string, base: string): Call =>
  graphql('profile', PROFILE, {
    id: nodeId,
    ref: `refs/heads/${base}`,
    root: `refs/heads/${base}:`,
    flows: `refs/heads/${base}:.github/workflows`,
  });

const BRANCHES = `query branches($id:ID!,$after:String){${RATE}
  node(id:$id){... on Repository{refs(refPrefix:"refs/heads/",first:100,after:$after){
    ${PAGE} nodes{name}}}}}`;

export const branches = (nodeId: string, after?: string): Call =>
  graphql('branches', BRANCHES, { id: nodeId, after: after ?? null });

const CONTEXTS = `contexts(first:100){totalCount nodes{
  __typename
  ... on CheckRun{name status conclusion
    checkSuite{app{databaseId} workflowRun{runNumber event workflow{databaseId}}}}
  ... on StatusContext{context state}}}`;

/** What is asked of a pull request, in a list and alone. */
const PULL = `number title url isDraft mergeable baseRefName author{login}
  mergeStateStatus reviewDecision viewerDidAuthor viewerLatestReview{state}
  closingIssuesReferences(first:10){nodes{number title repository{databaseId}}}
  commits(last:1){nodes{commit{oid committedDate statusCheckRollup{${CONTEXTS}}}}}
  potentialMergeCommit{statusCheckRollup{state}}`;

const OPEN = `query open($id:ID!,$next:[ID!]!){${RATE}
  node(id:$id){... on Repository{
    databaseId nameWithOwner
    issues(states:OPEN,first:100,orderBy:{field:CREATED_AT,direction:DESC}){
      totalCount nodes{number title url}}
    pullRequests(states:OPEN,first:50,orderBy:{field:CREATED_AT,direction:DESC}){
      totalCount nodes{${PULL}}}}}
  nodes(ids:$next){... on Issue{id title body state repository{databaseId}}}}`;

/** As many as GitHub gives by their `node_id` in one query. */
export const MOST_NEXT = 100;

/** What is open, and how the issues of `next` are now: a closed one too, or one that is gone. */
export const open = (nodeId: string, next: readonly string[]): Call =>
  graphql('open', OPEN, { id: nodeId, next });

const ISSUE = `query issue($id:ID!,$number:Int!){${RATE}
  node(id:$id){... on Repository{databaseId issue(number:$number){
    id number title body url state viewerDidAuthor author{login}}}}}`;

export const issue = (nodeId: string, number: number): Call =>
  graphql('issue', ISSUE, { id: nodeId, number });

const SEEN_CHECKS = `query seenChecks($id:ID!,$base:String!){${RATE}
  node(id:$id){... on Repository{
    pullRequests(first:20,baseRefName:$base,orderBy:{field:CREATED_AT,direction:DESC}){nodes{
      title commits(last:1){nodes{commit{statusCheckRollup{contexts(first:100){nodes{
        __typename
        ... on CheckRun{name checkSuite{app{databaseId name} workflowRun{event}}}
        ... on StatusContext{context}}}}}}}}}}}}`;

export const seenChecks = (nodeId: string, base: string): Call =>
  graphql('seen checks', SEEN_CHECKS, { id: nodeId, base });

// The list of the root too: a file that is not there and one that is a folder are not the same.
const MANIFEST = `query manifest($id:ID!,$root:String!,$file:String!){${RATE}
  node(id:$id){... on Repository{
    root:object(expression:$root){... on Tree{entries{name}}}
    file:object(expression:$file){... on Blob{text isTruncated}}}}}`;

/** What is at the root of a branch, and its `package.json`. */
export const manifest = (nodeId: string, base: string): Call =>
  graphql('manifest', MANIFEST, {
    id: nodeId,
    root: `refs/heads/${base}:`,
    file: `refs/heads/${base}:package.json`,
  });

const ONE_PULL = `query pull($id:ID!,$number:Int!){${RATE} viewer{login}
  node(id:$id){... on Repository{databaseId pullRequest(number:$number){state body changedFiles
    viewerMergeHeadlineText(mergeType:SQUASH) ${PULL}}}}}`;

export const pull = (nodeId: string, number: number): Call =>
  graphql('pull', ONE_PULL, { id: nodeId, number });

/** Whether it was merged, and with which commit. By numbers alone, as the journal keeps them. */
export const pullEnd = (id: number, number: number): Call =>
  rest('pull end', id, `pulls/${numbered(number)}`);

// GitHub cannot order them by when they were merged.
const MERGED = `query merged($id:ID!,$base:String!){${RATE}
  node(id:$id){... on Repository{databaseId nameWithOwner
    pullRequests(states:MERGED,baseRefName:$base,first:10,
      orderBy:{field:UPDATED_AT,direction:DESC}){nodes{
      number title url mergedAt author{login} viewerDidAuthor
      mergeCommit{oid committedDate checkSuites(first:30){totalCount nodes{
        status conclusion createdAt updatedAt workflowRun{url event runNumber file{path}}}}}}}
    releases(first:20,orderBy:{field:CREATED_AT,direction:DESC}){nodes{tagName publishedAt}}
    refs(refPrefix:"refs/tags/",first:20,orderBy:{field:TAG_COMMIT_DATE,direction:DESC}){totalCount nodes{
      name target{oid ... on Commit{committedDate}
        ... on Tag{target{oid ... on Commit{committedDate}}}}}}}}}`;

/** The last that were merged in a branch, what ran on them, and the newest tags. */
export const merged = (nodeId: string, base: string): Call =>
  graphql('merged', MERGED, { id: nodeId, base });

/** Whether `later` holds `commit`. The second page has no files in it. */
export const compare = (id: number, commit: string, later: string): Call =>
  rest(
    'compare',
    id,
    `compare/${encodeURIComponent(commit)}...${encodeURIComponent(later)}?per_page=1&page=2`,
  );

const MERGE = (number: number) => `pulls/${numbered(number)}/merge-async`;

/** GitHub refuses it when `commit` is not the last one, and goes round a rule only when told. */
export function mergePull(
  id: number,
  number: number,
  what: {
    readonly commit: string;
    readonly way: 'squash' | 'merge' | 'rebase';
    readonly round: boolean;
  },
): Call {
  const { name, args } = rest('merge pull', id, MERGE(number));
  return {
    name,
    args: [...args.slice(0, -1), '--method', 'PUT', '--input', '-', ...args.slice(-1)],
    input: JSON.stringify({
      sha: what.commit,
      merge_method: what.way,
      merge_action: 'direct_merge',
      bypass_rules: what.round,
    }),
  };
}

/** How a merge that GitHub does in the background is going. */
export const mergeResult = (id: number, number: number, uuid: string): Call =>
  rest('merge result', id, `${MERGE(number)}/${encodeURIComponent(uuid)}`);
