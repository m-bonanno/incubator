# ADR 0004 — GitHub, through `gh`

- **Date**: 31 December 2026
- **Status**: proposed with the plan of [issue 12](https://github.com/m-bonanno/monster-oven/issues/12)

## Context

Monster Oven has to read the person's repositories, their issues, their pull requests (PRs) and their checks. It never reads, keeps or passes on a credential. The person already has [`gh`](https://cli.github.com), GitHub's own program, signed in on their computer.

## Decision

### The process

**`gh` is a process of the engine, one for each call.** It starts in one place, `packages/engine/src/gh.ts`, never through a shell, and it is given 30 seconds at most.

**What it can be asked is a closed list**, `packages/engine/src/calls.ts`, on `github.com` only. All of it reads, but for five, each an act of the journal that follows the person's yes: [a new issue](./0005-the-journal.md#a-new-issue), [a branch, a commit and a pull request](./0010-a-change-goes-to-github.md), and [a merge](./0005-the-journal.md#a-merge). Only the merge changes what is there, and none deletes anything. A test lists them all. It is never asked for its credential. A query is constant, and its values travel beside it on the standard input. A name in an address is encoded. So nothing that GitHub or the person wrote is ever an argument, and `gh` replaces nothing in it.

**A repository is asked for by GitHub's number, never by its name**: a renamed one is still found, and another that takes its old name is never read in its place.

**It ends with the engine**:

| System  | How                                                                                                                                                              |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Both    | At the stop, the engine kills what still runs before it closes                                                                                                   |
| Windows | Node puts what it starts in a job that ends with its process, so a killed engine leaves none                                                                     |
| Linux   | A child outlives a parent that is killed. So `gh` is started as `setpriv --pdeathsig KILL -- gh …`: the system ends it. `setpriv` is in the package `util-linux` |

**It starts in the app's data folder**, not where the app was started: nothing of its own is left there, and Windows, which looks in the current folder before `PATH`, takes no other `gh.exe`.

**How it failed is told from what GitHub answered and from the exit code.** The words of `gh` are looked at for one case, a configuration that it cannot read, and are never logged or shown: they can hold the address of a proxy, password included. The log has the name of the read and the kind of failure.

### The variables

The engine's closed list of [ADR 0003](./0003-the-engine-the-page-and-the-window.md) grows by name:

| Variable                                                                                       | Why                                                                                            | Does `gh` get it? |
| ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ----------------- |
| `MONSTER_OVEN_PAGE`                                                                            | The folder of the page                                                                         | No                |
| `MONSTER_OVEN_DATA`                                                                            | The app's data folder: `gh` starts there, and the profiles are kept there                      | No                |
| `PATH`                                                                                         | To find `gh`                                                                                   | Yes               |
| `SystemRoot`, `APPDATA`, `LOCALAPPDATA`, on Windows                                            | What Windows needs, where `gh` finds its sign-in, and where it keeps its own files             | Yes               |
| `HOME`, elsewhere                                                                              | The same                                                                                       | Yes               |
| `GH_CONFIG_DIR`, `XDG_CONFIG_HOME`, `XDG_STATE_HOME`                                           | The same, where the person has moved them                                                      | Yes               |
| `HTTPS_PROXY`, `HTTP_PROXY`, `NO_PROXY`, and the same in small letters where a name has a case | Without them `gh` finds no network behind a proxy. An address can hold a password: see above   | Yes               |
| `GH_TELEMETRY=0`                                                                               | Monster Oven's reads send no usage statistics to GitHub, whatever the person set for their own | Only `gh`         |
| `DBUS_SESSION_BUS_ADDRESS`, that Chromium sets on Linux to `disabled:`                         | It would keep `gh` from the system's keyring                                                   | No                |
| `GH_TOKEN`, `GITHUB_TOKEN`, `GH_HOST` and anything else                                        | A token found in a variable is not passed on                                                   | Neither gets it   |

### The answers

**A list that is not whole says so.** An organisation can ask for its single sign-on (SAML), and GitHub then leaves its repositories out. The others are listed, and the answer has `whole: false`. GitHub documents this for REST, in the header `X-GitHub-SSO`. In GraphQL it was seen only in [an issue of `gh`](https://github.com/cli/cli/issues/11001), as an error beside the data. Both are looked for, and any other error is a failure: a part never passes for the whole.

Every answer under `/api/` has `cache-control: no-store`. Without it Chromium writes the answers, with the titles that they will hold, inside the app's data.

### The profiles

- **They are kept in a file of their own**, `profiles.json`, in the app's data folder, apart from the journal of [issue 13](https://github.com/m-bonanno/monster-oven/issues/13): a journal only grows, and a profile has to be forgotten when its repository is taken off. It is written whole beside the old one, then takes its place. One that cannot be read is never written over: the page says where it is, and nothing can be added until it is put right.
- **A new dependency, `yaml`**: it reads the workflow files, to see which ones make a release. It is ISC and has no dependency of its own.

### What is open, over and over

- **One query for each repository gives its open issues, its open pull requests and their checks.** It costs 2 points of GitHub's 5,000 an hour, measured on four public repositories. It has the 100 newest issues and the 50 newest pull requests, with GitHub's own count of all of them.
- **All are read one after the other, once a minute at most.** The pause grows with what a round cost, so that it stays at a fifth of the hourly limit: from about nine repositories on, each is read less often. With less than a fifth left, whoever used it, nothing is read until the limit starts again.
- **What was read stays in the memory of the engine.** No title is on the disk or in the log, but for [the issues that the person put in "next"](#what-comes-next), those that Claude names beside an idea, and the one that it works on ([ADR 0008](./0008-an-issue-done-by-claude.md#when-it-stops)). When a read fails the last values stay, with their time.
- **What GitHub gives in part is not taken for the whole**: a pull request whose checks are not all told is never called green (`packages/core/src/checks.ts`).
- **The same query tells which of the open issues the person wrote**, at no more points. Only those can start without a plan, and the page does not offer a start for the others.
- **The same query tells what a merge still needs**, at the same 2 points: the approval, the update from the base, and the issues of the same repository that the pull request closes. `packages/core/src/waits.ts` says from it what the pull request waits for. Who may merge without an approval is [read with the rules](#the-rules-again).

### What was merged

- **One more query for each repository, of 1 point, gives the last that were merged in the base branch**, what ran on each, and the 20 newest tags. It is read after what is open, and its cost lengthens the pause in the same way.
- **A change is out when a tag holds its commit**, and not when its own run is green: a later release can hold one whose run failed. Only a name with a version in it counts. Whether a tag holds a commit is asked once for the two, since it never changes. For each change five tags are asked about in one reading, and the next one goes on from there.
- **A tag alone does not say that the release went well**: it is pushed before the rest. When the run of a change failed, a later version brought it out only if it came out after that run. Where the repository has tags and no releases, the date of the tag's commit says it. Otherwise the release failed half way, and the page says both things.
- **That no version holds a change is said only when it is known**: every tag after it was asked about, and none was left out. In the same way, that no version is for everybody is said only when all the tags were read.
- **A skipped run that began after another workflow is left out**: GitHub puts it on the last commit of the branch, whatever change it ran for. **A known limit**: GitHub puts there also one of another pull request that ends well, and the two cannot be told apart. So with a release that starts with `workflow_run` a failure can be hidden by it.
- **What became of a release follows from the workflow that the person chose in the profile** (`packages/core/src/release.ts`). When GitHub leaves something out, it is said not to be known.
- **Nothing of it is on the disk**: GitHub has it all, also of what was merged elsewhere.
- **What a merge will bring out is told before only with semantic-release**, by the type in the title, and only when the way is a squash. With the other ways the commits of the branch decide. Whether it is a beta follows from what came out of the last ones merged there: first from a version that the run of one of them made, since the others can be of another branch. With none, from any beta that holds one of them: a version for everybody says nothing then, because it holds what was in the betas too. The page says "usually", since a repository can have rules of its own.

### What comes next

- **An issue is read alone when the person opens it**, with one query of 1 point. Its text is shown as text, never as HTML, and the characters that cannot be seen are named.
- **The person marks what they read.** The page gives back a fingerprint of the text that it showed. The engine keeps the text that it gave then, and refuses a fingerprint that it does not know.
- **What is marked is in a file of its own**, `next.json`, in the app's data folder: the order, the size, the title and the description. Like `profiles.json`, it is written whole beside the old one, then takes its place, and one that cannot be read is never written over. A choice is taken only once it is on the disk. Taking a repository off deletes its part.
- **The issues that wait are asked for by their id in the query of what is open**, up to 100 for each repository, at no point more. So one that is older than the 100 newest is followed too. One whose title or description is another goes back to "to triage". One that is closed, deleted or moved is forgotten. One that GitHub could not give this time stays.
- **One that an open pull request closes leaves "next" too**, and the page has it in no list ([decision 300](../product/decisions.md)). The same query tells it, and the read of an issue alone asks for its open pull requests. So to mark it then, or to start one whose pull request was opened a moment ago, is refused until the person says that they know. What they knew of is kept beside it in `next.json`. One that Claude is at work on stays: its text is followed there.
- **An issue that a pull request closed is still open for a second or two after the merge**, as seen on twenty of this repository. So for two minutes after a merge the page does not offer the issues that it closes. After that one that is open was opened again.
- **A known limit**: GitHub links an issue to a pull request by its words only when that goes into the default branch. For one into another branch the issue stays in "to triage".
- **A read that began before the person marked an issue does not judge it**: it can hold an older text.
- **What will start a work finds the order, the size and the text that was read in the engine**, with no new read. It has to look at GitHub once more before it starts: up to a minute can have passed.

### The rules, again

- **The rules of each repository are read again at every start, then before five minutes have passed.** One read takes 1 query, of 1 point, and 4 other requests, measured on GitHub. So each repository takes 15 points and 60 requests more in an hour, out of 5,000 of each kind. A set of rules that asks for an approval is one request more.
- **Who may merge without the approval that is missing is told by the rule itself**: `current_user_can_bypass` of a ruleset, or, in the older protection, whether it holds for administrators too. `viewerCanMergeAsAdmin`, which GitHub gives for a pull request, said no on one where the ruleset said yes, with every check green. It is not used. When GitHub does not tell, an administrator is taken to be able to, and the merge itself has the last word.
- **These reads have a share of their own**, a fifth of the limit of those other requests. The five minutes hold for up to 18 repositories. With more, each waits longer, all of them equally: up to ten minutes with 40. With less than a fifth of that limit left, whoever used it, the rules wait until it starts again, and the page says that they could not be read. What is open uses the other limit, and goes on.
- **What GitHub says now is kept beside what was confirmed**, in `profiles.json`, and never takes its place: only the person does that. What changed is worked out from the two each time (`packages/core/src/changes.ts`). There is no mark to put on or take off, so when GitHub goes back nothing is left.
- **What could not be read is not a change**: the last value that is known stays. Of a point that GitHub tells only in part, one check more or one way less is sure, and counts. A tag, a release and a new name never count. A branch that was renamed is read under its new name too, so that what changed with it is told, at twice the requests until it is confirmed.
- **A confirm covers what the person read, and no more.** What GitHub said after that page was opened stays as a change.
- **`isToConfirm` in `packages/core` is the one place that says whether a repository waits to be confirmed again.** What starts work and what merges has to ask it, with the state that the engine gives.
- **From a start to the first read, the engine knows only the changes that it knew before.** What starts work or merges by itself has to wait for that read.
- **The checks that a pull request needs are those confirmed and those required now**, together. If the last read could not tell which are required now, no pull request is called green.

### The way out of the window

An address of `https://github.com/` opens in the person's own browser. Since [issue 78](https://github.com/m-bonanno/monster-oven/issues/78) so does one of any other site, when it is `https://` and has no name or password in it: the text of an issue can have links, and the page shows their whole address ([ADR 0009](./0009-the-text-of-an-issue.md)). Nothing else opens, neither `http://` nor the address of a program. The window itself goes nowhere.

## Consequences

- `gh`, signed in, is needed on the computer, and on Linux `util-linux` too. Nothing is installed or signed in by Monster Oven: that is [issue 22](https://github.com/m-bonanno/monster-oven/issues/22)'s.
- The tests of the real app use a stand-in for `gh`, a copy of Node with that name in a `PATH` of its own. Only `npm run test:github`, outside the gates, uses the real one, with the sign-in of who runs it.
- No organisation that asks for its single sign-on was tried.
- `gh` on Linux with a person's sign-in in the system's keyring was not tried yet.
