# ADR 0010 — A change goes to GitHub

- **Date**: 1 January 2027
- **Status**: proposed with the PR of [issue 86](https://github.com/m-bonanno/monster-oven/issues/86), the fourth part of [issue 70](https://github.com/m-bonanno/monster-oven/issues/70)

## Context

A change that is ready is in a volume, in a container where code that is not to be trusted has run ([ADR 0008](./0008-an-issue-done-by-claude.md)). From there it becomes public. What is published cannot be called back, and the program can be killed at any moment.

## Decision

**No `git push`. The engine reads the files out of the container, proves them, and asks GitHub for three things, one after the other: a branch, one commit, a pull request.** No container gets a credential or a road to GitHub, and no git of the repository runs on the computer.

### What is sent is what was checked

The container is not believed. It gives objects of git: the folders and the files that differ between the copy that came and the one that was checked. **The name of each object is the fingerprint of what is in it.** The engine knows the name of the whole that it had checked. From there it works out each fingerprint again, down to each file (`outgoing.ts`). Another byte, another name or a missing file is refused. The files that come out have to be those that the person was shown.

GitHub's archive, from which the copy came, can leave files out and write in others (`export-ignore`, `export-subst`). So each file that changes is compared with the one that GitHub has in the commit from which the work began. If it is another, it stops.

**What GitHub cannot be told stops too.** Its call for a commit takes a name and the bytes, and no mode: so no link and no program, neither new nor there before. The files of the rules are refused again here (`isProtected`).

### What is private

The title, the text, the name of the branch, the names of the new files and the lines that are new are searched, with the search of the ideas. What was there already is not: it is public, or not ours to say. If something is found nothing leaves. The page shows it, with its place, and the person can say that it is not private. That is a yes to what they were shown: if the next look finds something else, they are asked again.

### The three acts

They follow one yes of the person, `send change`, which has in the journal the fingerprint of the files, the commit, the base, the branch, the title and the text. Each waits for the one before.

| Act                 | Call                                             | It is there when                                                                         |
| ------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| `create branch`     | `POST /git/refs`, at the commit of the beginning | The branch has that commit, or ours after it                                             |
| `create commit`     | `createCommitOnBranch`, with `expectedHeadOid`   | The last commit has that one parent, and changes exactly our files, by their fingerprint |
| `open pull request` | `POST /pulls`                                    | The branch has a pull request, closed ones too                                           |

- **The name of the branch ends with the id of the work.** So what has that name is the program's, or nobody's. It is kept from the first try: a change of the profile does not make a second one.
- **Before each act the world is asked**, and so after each answer, also a good one. What is there is not made again. With anything else in the branch it stops, and writes over nothing. GitHub refuses a branch that is there already, and a commit on a branch that has moved.
- **Just before each call the program asks itself whether it is still wanted**: not stopped, its repository still there and with its rules confirmed.
- **Before the first one it also reads the issue again.** With another text than the one that the work was made from, nothing leaves.
- **An answer that is lost is unclear**, and the world is asked ([ADR 0005](./0005-the-journal.md)).
- **With GraphQL a refusal has the status 200**, with `errors` and no data. One that does not say whether it was done is asked about again, three times at the most.
- **GitHub's own words are shown**, up to 300 characters, as text. They are in no log and not in the journal.

What the program never does on GitHub: change, move or delete. So a branch stays there when the commit after it is refused, and the page says so.

### Afterwards

The card of the work goes from Work to Checks, with a link. When the pull request is in the list that is read from GitHub, its own card takes its place, and goes to "Your OK" when its checks are green. Then the issue leaves "next", and the two volumes, the session and what was kept of the work are deleted: all of it is on GitHub.

## What was tried

With a made-up GitHub, which refuses as the schema of the real one says:

- The program was killed at each of its 27 steps, which are its calls, before and after, and the reading of the files. Each time there was one branch, one commit and one pull request at the end. With the repository taken off meanwhile, nothing more was made.
- The same with the answer of each of the three lost, and with the journal lost.
- A branch with the commit of somebody else, with one file more, or with a commit after ours: nothing was written.

With the real one, in a trial repository, with the three acts of this program and a made-up change:

- The program was killed after the branch, before the commit, after the commit and after the pull request. At the end there was one of each.
- The author of the commit is the account of `gh`. GitHub is its committer, and signs it: "Verified".
- The tree of the commit is the one that was worked out here, to the last byte.
- Each act asked twice was refused the second time. A refused commit answers with status 200, no commit and `errors`: `STALE_DATA` when the branch has moved.
- A write took from 4 to 20 seconds. After 30 there is no answer, and GitHub is asked what it has.
- From the window of the app, with one press: the checks started by themselves, and the card went from "Checks" to "Your OK" in less than a minute. The change was made by hand, not by Claude.

## To see in the first real run

- The whole way in the window, with a real turn of Claude.
- The words of a refusal for a rule of the branch, or for an account that cannot write.
- How large a commit GitHub takes in one call. A small issue is at most 10 files and 400 lines.

## Consequences

- **A file that is a program cannot be changed by a small issue.** It stops at the end of the work, when Claude has done it already.
- The pull request begins from the commit of the beginning. If the base has moved on and they conflict, GitHub says it, and the card says "in conflict".
- A work that was sent in part and then thrown away leaves its branch on GitHub.
- The author is the account that `gh` is signed in to. Nothing says that Claude wrote it, unless the text does.
