# ADR 0008 — An issue done by Claude

- **Date**: 1 January 2027
- **Status**: proposed with the PR of [issue 79](https://github.com/m-bonanno/monster-oven/issues/79), the second part of [issue 70](https://github.com/m-bonanno/monster-oven/issues/70)

## Context

A session writes code for the first time. Claude has to run the tests while it works, and **its word that they pass is not a proof**. The packages and the checks are code that is not to be trusted ([ADR 0007](./0007-a-trial-of-the-checks.md)), and the container of a session has the sign-in to Claude and a road to its hosts ([ADR 0006](./0006-a-session-in-its-container.md)).

## Decision

**Two copies of the repository. Claude works on one; the program believes only the other, which Claude cannot reach.**

| Volume                            | What it holds                                                                                                   | Who reaches it                                   |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `monster-oven-issue-<id>`         | The files as GitHub gave them, kept with git, the packages as they were installed, and the copy that is checked | The program, and the checks for the last of them |
| `monster-oven-<id>`, of a session | Claude's own copy with its packages, the plan, and what was said                                                | Claude, and the program after it                 |

The files as they came and the packages as they were installed are in two folders that only the program reaches, `/work/base` and `/work/packages`: not even the checks do. There is no history in them, no remote and no credential.

**Each run of the checks starts from those two.** The copy that is checked is emptied, and made again from the files of the change and from the packages. A check can write where it runs, in `node_modules` too, since many tools keep a cache there: nothing of it is there at the next run. Without this, a first red try could change the program that runs the tests, and the second would be green with a changed one.

### The steps

`runs.ts` leads them. There can be several works, one for an issue at the most, and **one is at work at a time**.

1. **Before.** The issue is read again from GitHub: with another text it goes back to "to triage". Then the copy, the packages and the repository's own checks, as in a trial. If one is not green, Claude is asked nothing.
2. **The test.** Claude gets a copy and a plan of two tasks, and the command `/execute-plan-tasks … 1.1`. When its turn ends, the program reads what changed, puts it in the other copy and runs the tests there. They have to be red.
3. **The change.** The same session, with task `1.2`. The tests that were seen to fail are put back as they were. Then all the checks run on the other copy, and have to be green.

**What did not go well goes back to Claude once, with what was seen.** The second time the person sees it. The skill is one for all the steps, and the program looks for it before it sends the command. The plan is written by the program from a fixed text: the issue is in it as a quotation. The model is Sonnet (decision 32).

### What changed

The program compares the files with those that came, with git. It believes nothing of the copy: no git folder, no settings, no attributes. New ignore rules hide nothing.

- **Some files stop the work**: the rules of the work, `package.json`, lockfiles, links, and files that become programs (`isProtected` in `change.ts`), what runs at a commit, and `CODEOWNERS`. Nothing runs on such a change.
- **A file that is not text stops the work too**, unless it was deleted. One byte is enough to make a whole file not text, and then nobody can read what changed in it, nor count its lines.
- **More than 10 files or 400 lines is not a small issue**, and stops.
- **The test step may change only files of tests**, by their name or their folder.

### What Claude can do in there

- It reads, writes and runs commands in its copy. Nothing asks the person for a permission, because nothing in there is worth one: the container is the limit. It has no tool of the web.
- It speaks with the page by two tools: `ask`, one question, which ends the turn, and `give_up`, with one of three reasons.
- **The network is that of ADR 0006**: the door to Claude's hosts and nothing else. New is that a container reaches **its own addresses**, which tests need to open a server.

### When it stops

A pause, a limit of the plan, a sign-out or a kill leave everything where it is: both volumes, the session, and `run.json` in the folder of the app's data. **Nothing goes on by itself.** The page says why it stopped, and "Resume" goes on from the step that was not finished, in the same session, as soon as there is a place.

| Act                     | The issue                     | What was done                                             |
| ----------------------- | ----------------------------- | --------------------------------------------------------- |
| **Pause**               | Stays in Work                 | Stays. The place is free for another                      |
| **Stop**                | Goes back to "to triage"      | Stays, in a list under Work, until the person decides     |
| **Begin again**         | Starts, after it is in "next" | Is deleted, once the new work is written in the same file |
| **Throw the work away** | Goes back to "to triage"      | Is deleted                                                |

**What the work rests on can become another**: the text of the issue on GitHub, the base branch, the confirmed checks. The program looks at it before each step, and once more before it says that a change is ready. The page then says what is another, and does not offer to resume: the person stops the work, and reads the new text in "to triage".

**The files that changed are read again each time the work stops or asks.** After a kill nobody has read them, and the page says that it does not know.

A stop is written in `run.json` before the issue moves: if the program is killed between the two, the next start brings it to its end.

`run.json` has the text of the issue that was read, the steps with their times, and the lines that changed, which the page shows. It has the last message that was sent to Claude, with the person's answer if it was one. It has nothing of what Claude said, but for a question or a reason to stop. What a check printed is on no disk. It is deleted with the work.

**When `run.json` cannot be read, nothing is deleted**, since nobody knows which work the volumes are of. If the person takes the file away, the next start deletes the volumes of both copies, because nobody could reach them any more. The page says so before.

**The yes to start is a decision of the journal**, with the fingerprint of the text, and the start of the session is its act. The other steps are not acts: they change nothing outside the two volumes, and can be done again.

## What was tried

`npm run test:container`, on Windows 11 with WSL 3.0.5, with the real image, a made-up repository and no one signed in:

| Road, from Claude's container                                | Open container | Claude's    |
| ------------------------------------------------------------ | -------------- | ----------- |
| A server opened in the container itself                      | Reached        | **Reached** |
| A server on Windows, the internet, a name of the DNS, GitHub | Reached        | Closed      |
| Claude, by the door                                          | No door        | **Reached** |
| npm, GitHub and Windows, by the door                         | No door        | Refused     |
| The files as they came, and the copy that is checked         | Reached        | Not there   |
| A folder of Windows, the journal, a credential of GitHub     | Not given      | Not there   |
| Opening the network, becoming root, changing what runs       | Done           | Closed      |

Also seen there: a test that fails alone and passes with the change; a test made easier after it was seen to fail, which is put back; a copy with its git, its ignore rules and its links changed, which is still told whole. And a check that changes a package, adds another in `src` and makes a `.git`: the next check of the same run sees it, and the next run does not.

To make the packages again takes **0.8 seconds for 40 000 files and 400 MB**, in the real container, with files that were just written. It is done three times in a work in which all goes well.

**With Claude**, five turns on a made-up repository, with the same tools, words and skill, but in the Claude Code of the computer and not in the container: a test and then a change; an issue about a text, for which it gave up with `no test`; one left open on purpose, for which it asked; and one stopped half way and taken up again.

**The engine was killed before each of its 26 steps**, with made-up containers, and started again: nothing was done twice, nothing was lost, and nothing was left behind. The same **before each step of a pause, of a stop and of a new beginning**: the work and its two volumes were there each time, and only a new beginning deleted the one before.

**Not seen:** a whole turn of Claude in the container, which needs the person's sign-in; the real limit of the plan; a session that lasts longer than its credential.

## Consequences

- **The packages and the tests run beside the sign-in to Claude**, when Claude runs them in its own container. They could read that credential, and could send it only to Claude's hosts. In a trial, and in what the program believes, they have neither. To close it, the credential has to be out of the container that runs code: a change to ADR 0006.
- **A change may still take away or weaken a test that was there before.** The program refuses it in the test step, and only shows it in the change step. **The same is true of the settings of a check**, such as `vitest.config.ts`: a change there can make it green with no test run. Only `package.json` is refused. The review of the next part has to look at both.
- A green check proves what the repository tests, and no more.
- Only a repository that can be tried (ADR 0007) and has a confirmed check named `test`.
- **Within one run, a check can still change the packages for those after it.** It gains nothing by it: code that runs in a check can already make that check green. What protects from it is that the change is read.
- An image cannot be added or changed by a small issue: it is not text.
- The packages are there three times, so a work takes three times their space on the disk until it is thrown away, also when it was stopped. The list under Work is what reminds of it.
- What is ready goes to GitHub with a press of the person: [ADR 0009](./0009-a-change-goes-to-github.md).
- The image has other files, so it has another name and is made once more.
