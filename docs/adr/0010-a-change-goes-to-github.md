# ADR 0010 — A change goes to GitHub

- **Date**: 1 January 2027
- **Status**: proposed with the PR of [issue 86](https://github.com/m-bonanno/monster-oven/issues/86), the fourth part of [issue 70](https://github.com/m-bonanno/monster-oven/issues/70)

## Context

A change that is ready is in a volume, in a container where code that is not to be trusted has run ([ADR 0008](./0008-an-issue-done-by-claude.md)). From there it becomes public. What is published cannot be called back, and the program can be killed at any moment.

## Decision

**No `git push`. The engine reads the files out of the container, proves them, and asks GitHub for three things, one after the other: a branch, one commit, a pull request.** No container gets a credential or a road to GitHub, and no git of the repository runs on the computer.

### What is sent is what was checked

The container is not believed. It gives objects of git: the folders and the files that differ between the copy that came and the one that was checked. **The name of each object is the fingerprint of what is in it.** The engine knows the name of the whole that it had checked. It knows the name of the copy that came too: it was told before any code of the repository ran, and is kept with the work. From there it works out each fingerprint again, down to each file (`outgoing.ts`). Another byte, another name or a missing file is refused. The files that come out have to be those that the person was shown.

GitHub's archive, from which the copy came, can leave files out and write in others (`export-ignore`, `export-subst`). So each file that changes is compared with the one that GitHub has in the commit from which the work began. If it is another, it stops. A repository with too many files for one answer is read folder by folder, on the way to those files alone.

**What GitHub cannot be told stops too.** Its call for a commit takes a name and the bytes, and no mode: so no link and no program, neither new nor there before. The files of the rules are refused again here (`isProtected`).

### When the base has moved

**At the press the program asks GitHub whether the base has other commits since the work began.** Then nothing is sent yet: the change is put on the base as it is now, and all is seen again there ([ADR 0008](./0008-an-issue-done-by-claude.md)).

- **With the lines that the person has read, and no others, the same press goes on** and sends it. What is around them can be another: the base has changed it.
- **If a line is another, or if Claude had to solve something, it waits for a new press**, and the page says so. It does after a pause, a stop or a kill too.
- **The base can move again while the checks run.** The change is put on it once more. The second time that this happens the work stops and says it, and a press tries again.
- **Once a part of it is on GitHub it stays on the commit that it has there.** The same is true of a base that moves after the last look, in the seconds of the three acts.

### What is private

The title, the text, the name of the branch, the names of the new files and the lines that are new are searched, with the search of the ideas. What was there already is not: it is public, or not ours to say. If something is found nothing leaves. The page shows it, with its place, and the person can say that it is not private. That is a yes to what they were shown: if the next look finds something else, they are asked again.

### The three acts

They follow one yes of the person, `send change`, which has in the journal the fingerprint of the files, the commit, the base, the branch, the title, the text and the account. Each waits for the one before.

| Act                 | Call                                           | It is there when                                                                         |
| ------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `create branch`     | `POST /git/refs`, at the commit that it is on  | The branch has that commit, or ours after it                                             |
| `create commit`     | `createCommitOnBranch`, with `expectedHeadOid` | The last commit has that one parent, and changes exactly our files, by their fingerprint |
| `open pull request` | `POST /pulls`                                  | The branch has a pull request, closed ones too                                           |

- **The name of the branch ends with the id of the work.** So what has that name is the program's, or nobody's. It is kept from the first try: a change of the profile does not make a second one. Only when GitHub has refused it, and it is not there, the next try has another, and the page shows it before the press. Git takes no `docs/…` where there is a branch `docs`, so the folder becomes a part of the name, or comes back.
- **Before each act the world is asked**, and so after each answer, also a good one. What is there is not made again. With anything else in the branch it stops, and writes over nothing. When what it had made is gone, it says so, and can make it again. GitHub refuses a branch that is there already, and a commit on a branch that has moved.
- **Just before each call the program asks itself whether it is still wanted**: not stopped, its repository still there and with its rules confirmed.
- **Before each one it also reads again, from GitHub:**
  - the issue. Closed, or with another text than the one that the work was made from, nothing more leaves.
  - the base, which has to have the commit of the beginning still. If its history was written again, the branch would bring back what was taken out of it, a secret perhaps. A base that is not there any more is said apart: it can have another name.
  - the account that `gh` is signed in to. The page names it before the press, and the yes holds for that one alone.
- **A stop holds from its press**, in memory, before it waits for its turn to be written. When the disk refuses it, it is a pause. It ends each press that came before it, also one whose change is still being searched for private data: that one sends nothing, whatever the person does with the work meanwhile.
- **A request that had left before the stop is followed to its end.** Until it is known what it did, the issue does not start again. Its work can be thrown away, since GitHub could never say it: the page says to look there first. If its pull request is there the page says so, and else it names what the last look found. When the journal is lost, or the program was closed in between, GitHub is asked before the stop is at its end, for as long as it takes to answer.
- **Why it has stopped is said only when no act is open.** Until then what the last one did is not known.
- **An answer that is lost is unclear**, and the world is asked ([ADR 0005](./0005-the-journal.md)).
- **With GraphQL a refusal has the status 200**, with `errors` and no data.
- **After three answers that do not say whether it was done, one after the other, it is not asked again**: an error of GitHub's own, none in time, or one that is not JSON. What is there is looked at each time first. Only the times with no network are not counted.
- **A program that closes while it is reading has not failed**: the act stays open, and goes on when the program is open again.
- **GitHub's own words are shown**, up to 300 characters, as text. They are in no log and not in the journal.

These three never change, move or delete what is on GitHub. So a branch stays there when the commit after it is refused, and the page says so.

### A pull request that comes in conflict later

Its copies are deleted by then, so the work begins again from its branch. Only a pull request that the journal says this program has opened can be given to Claude: the branch of another is its author's to touch. On its page the person presses, and that is the only yes: nothing else is asked before it is updated, but what Claude cannot know, and what may be private.

- **The files come as the first ones did**, from GitHub's archives: the last commit of the branch, the commit where the two parted, and the base as it is now. What differs between the first two has to be, file by file, what GitHub says that the pull request changes. Else an archive has left something out, and the work stops and names it. Then it goes on as a base that has moved ([ADR 0008](./0008-an-issue-done-by-claude.md)), and all the same limits hold, against the new base.
- **One that has a file of the rules, of the packages or that is not text is not given to Claude.** In a conflict git would keep the file of the base and say nothing, and the one of the pull request would be undone. One with a program or a link stops there too, and not only at the end: every file goes out as a plain one.
- **If nothing is in conflict by then, no Claude is used**: only the checks.

It follows a yes of its own, `solve pull`, and then `update pull`, which has in the journal what `send change` has, and the last commit of the branch. There is one act:

| Act             | Call                                                                                                             | It is there when                                                                                            |
| --------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `update branch` | `PATCH /git/refs`, with `force: false`, after `POST` of the files, of their folders and of the commit of the two | The last commit of the branch comes after the one that was there and after the base, with exactly our files |

- **One commit more, and no history written again.** It has two before it: the last one of the branch, and the base. `createCommitOnBranch` makes commits with one alone, and the two would stay in conflict.
- **No commit of somebody else can be lost.** The branch is looked at just before. If one came between that look and the call, ours does not come after it, and GitHub refuses it: it is asked with `force: false`, always. Then the work stops and says it, and a press begins again from what is there.
- **What was made before the last call is seen by nobody.** Cut there, GitHub has some objects that no branch names, and the next try makes them again.
- **Just before it the program reads again** the pull request, in place of the issue: merged, closed or into another branch, nothing leaves. The base and the account are read as for the others.
- **Its title and its text stay as they are.** What Claude kept of the two goes to the person: it is kept with the work, and then for as long as the pull request is open. The page before the merge says that it was updated after they had opened it, what Claude kept of each side, and what the review left.
- **It can be paused and thrown away, and not stopped**: there is no issue that goes back to triage.

### Afterwards

The card of the work goes from Work to Checks, with a link. When GitHub gives the pull request, open or already merged, its own card takes its place, and goes to "Your OK" when its checks are green. Then the issue leaves "next", and the two volumes, the session and what was kept of the work are deleted: all of it is on GitHub.

## What was tried

With a made-up GitHub, which refuses as the schema of the real one says:

- The program was killed at each of its 37 steps, which are its calls, before and after, and the reading of the files. Each time there was one branch, one commit and one pull request at the end. With the repository taken off meanwhile, nothing more was made.
- The same with the answer of each of the three lost, and with the journal lost.
- A branch with the commit of somebody else, with one file more, or with a commit after ours: nothing was written.

With the real one, in a trial repository, with the three acts of this program and a made-up change:

- The program was killed after the branch, before the commit, after the commit and after the pull request. At the end there was one of each.
- The author of the commit is the account of `gh`. GitHub is its committer, and signs it: "Verified".
- The tree of the commit is the one that was worked out here, to the last byte.
- Each act asked twice was refused the second time. A refused commit answers with status 200, no commit and `errors`: `STALE_DATA` when the branch has moved.
- A write took from 4 to 20 seconds. After 30 there is no answer, and GitHub is asked what it has.
- From the window of the app, with one press: the checks started by themselves, and the card went from "Checks" to "Your OK" in less than a minute. The change was made by hand, not by Claude.

The update of one that is open was tried with a made-up GitHub alone, which refuses as the documents of the real one say: killed at each of its 23 steps, and with each answer lost, there was one commit more and no other. The whole work on it was killed at each of its 43 steps. With a commit of somebody else that came first, before or after the last look, nothing was written.

## To see in the first real run

- The update of a pull request that is open, on the real GitHub.

- The whole way in the window, with a real turn of Claude.
- The words of a refusal for a rule of the branch, or for an account that cannot write.
- How large a commit GitHub takes in one call. A small issue is at most 10 files and 400 lines, and one for which the person has asked for more can be larger.

## Consequences

- **A file that is a program cannot be changed by a small issue.** It stops at the end of the work, when Claude has done it already.
- A pull request in conflict that this program has not opened cannot be given to Claude. The same is true of one that it opened, when the journal was lost.
- The commit that updates one may not be "Verified", as those of `createCommitOnBranch` are. A repository that asks for signed commits can then refuse it, and the page shows its words.
- The account on the page is the one of the last read of GitHub, at most about a minute old. With none read yet there is no button.
- Between the last look and the write there are still some tenths of a second.
- A work that was sent in part and then thrown away leaves its branch on GitHub.
- The author is the account that `gh` is signed in to. Nothing says that Claude wrote it, unless the text does.
