# What is defended, and from whom

Read it before a change that touches one of these things, and correct it in the same PR. To report a problem: [`SECURITY.md`](../../SECURITY.md).

## What is worth defending

1. **The computer and its folders.**
2. **The sign-ins** to Claude and to GitHub, and the Claude plan they spend.
3. **What the owner writes**: ideas, answers, what Claude said to them.
4. **The public repositories**: what is written there in the owner's name cannot be taken back.
5. **The word "green"**: the owner merges on it.

## From whom, and what stops them today

### Who writes an issue

Anybody can, and a session reads it.

- **Its text is never a command.** `gh` gets it on its input, never as an argument: [`calls.ts`](../../packages/engine/src/calls.ts), [its test](../../packages/engine/src/calls.test.ts). To Claude it is material inside a message of the program: [`interview.ts`](../../packages/engine/container/interview.ts). That does not stop a model from being led astray: the next part does.
- **The page runs none of it and loads nothing**, in a sandbox with no Node. What GitHub hides is shown. A link is its whole address, and opens only with `https://`, in the browser: [ADR 0009](../adr/0009-the-text-of-an-issue.md), [`outside.ts`](../../packages/shell/src/outside.ts), [the test of the window](../../packages/shell/e2e/page.e2e.test.ts).
- **What was read is what counts.** An issue in "next" whose text changes goes back to triage, and one at work stops before its next step: [`next.test.ts`](../../packages/engine/src/next.test.ts), [ADR 0008](../adr/0008-an-issue-done-by-claude.md#when-it-stops).

- **Not defended: a pull request by anybody that says "Closes #N" takes that issue out of "next"** and out of "to triage" while it is open. Nothing starts and nothing is lost: its card names the issue, and closing it brings the issue back to triage ([decision 300](../product/decisions.md)).

### Claude, led astray

- **It is in a container** with two volumes, no folder of Windows and no GitHub credential: [ADR 0006](../adr/0006-a-session-in-its-container.md), [`box.ts`](../../packages/engine/src/box.ts).
- **It reaches Claude's hosts and nothing else**: [`rules.nft`](../../packages/engine/container/rules.nft), [`door.ts`](../../packages/engine/container/door.ts). Each road is tried in a closed and in an open container: [`container.real.ts`](../../packages/engine/container/container.real.ts).
- **In an interview it reads, asks and proposes**, and can neither write nor run a command: [`main.mjs`](../../packages/engine/container/main.mjs). The engine checks the shape of all it says: [`from-lead.ts`](../../packages/engine/src/from-lead.ts).
- **On an issue it writes and runs commands, in its own copy alone.** Its word that the tests pass is not believed: the program runs them on another copy, which Claude cannot reach: [ADR 0008](../adr/0008-an-issue-done-by-claude.md#decision), [`issue.real.ts`](../../packages/engine/container/issue.real.ts).
- **A change to the rules of the work stops it**: workflows, `.claude`, hooks, `package.json`, lockfiles, links, programs, and what is not text: [`change.ts`](../../packages/core/src/change.ts).
- **It leaves nothing for the next session** but the sign-in: [`begin.sh`](../../packages/engine/container/begin.sh).
- **Nothing it writes is published without the owner's yes**, after a search for private data: [the next part](#what-the-program-writes-on-github).
- **It stops when it would be paid beside the plan**, and ends with the program: [`lead.ts`](../../packages/engine/container/lead.ts).

### The code of a repository, and its packages

They run when the owner tries the checks or has an issue done, in containers of their own: [ADR 0007](../adr/0007-a-trial-of-the-checks.md). Claude runs them in its container too: see what is accepted, below.

- **No sign-in, no folder of Windows**: [`trial-box.test.ts`](../../packages/engine/src/trial-box.test.ts). A check has no network; the download of the packages reaches npm alone: [`trial.real.ts`](../../packages/engine/container/trial.real.ts).
- **Every package comes from npm's own address**, or nothing is downloaded, and no install script runs: [`lockfile.ts`](../../packages/engine/container/lockfile.ts), [`packages.sh`](../../packages/engine/container/packages.sh).
- **A check cannot say how it ended**: [`hold.sh`](../../packages/engine/container/hold.sh) does, as another user.
- **A PR is green only when all that has to be known is known**: [`checks.ts`](../../packages/core/src/checks.ts).

### A web page open in the browser

The engine listens on `127.0.0.1` and answers only to its exact Host, no other Origin, and a secret that is new at each start and that the page never holds: [ADR 0003](../adr/0003-the-engine-the-page-and-the-window.md#the-port-and-the-secret), [`guard.ts`](../../packages/engine/src/guard.ts), [`engine.test.ts`](../../packages/engine/src/engine.test.ts).

### Another program on the computer

- **Without the secret it commands nothing**, as a web page.
- **It finds no credential in Monster Oven's files, logs or variables.** `gh` keeps its own, and Claude's stays in its volume: [`gh-variables.ts`](../../packages/engine/src/gh-variables.ts), [the test on the real app](../../packages/shell/e2e/gh.e2e.test.ts).
- **It does find what the owner wrote**, in the app's data folder: see below.

### Who changes this repository

- **Nothing enters `main` or `develop` without a PR and its checks**, administrators included: [`git-flow.md`](./git-flow.md#repository-settings).
- **The workflows run the code of a PR with a token that only reads**, and no install script: [`gates.yml`](../../.github/workflows/gates.yml).

## What the program writes on GitHub

Five calls, and no other: [`calls.test.ts`](../../packages/engine/src/calls.test.ts) lists them. The program makes them, never a session, with the account that `gh` is signed in to. Each follows a press of the owner, is written in the journal first, and is never made twice from one yes: [ADR 0005](../adr/0005-the-journal.md).

| What                                                       | The yes is for                                                                                                                    | What is looked at just before                                                                                                                                                                                                                                                             |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New issues                                                 | The titles and texts that were read                                                                                               | Private data: [`private-data.ts`](../../packages/core/src/private-data.ts)                                                                                                                                                                                                                |
| A branch, one commit and its pull request                  | The files, the title, the text, the branch and the account that the page shows. They are the files that were checked, to the byte | Private data, the issue, the base and the account. A branch that is there is never written over: [ADR 0010](../adr/0010-a-change-goes-to-github.md), [`outgoing.ts`](../../packages/engine/src/outgoing.ts), [`sending.test.ts`](../../packages/engine/src/sending.test.ts)               |
| One commit more in a pull request that Monster Oven opened | The files that were checked, to the byte, after the last commit that was seen there                                               | Private data in the files, the pull request, the base and the account. With a commit of somebody else GitHub refuses it: [ADR 0010](../adr/0010-a-change-goes-to-github.md#a-pull-request-that-comes-in-conflict-later), [`updating.test.ts`](../../packages/engine/src/updating.test.ts) |
| A merge                                                    | One pull request at one commit, with one account. GitHub itself refuses another commit                                            | Its state, the rules, the checks, the base and the account. What is not known is a no: [ADR 0005](../adr/0005-the-journal.md#a-merge), [`merging.test.ts`](../../packages/engine/src/merging.test.ts)                                                                                     |

Only the merge changes what was there before, and nothing is deleted. It goes past a rule only when what is missing is an approval, GitHub says that the account may, and the page said so before the press.

## Accepted, or still open

| What                                                                                              | Why                                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The code in a session's container can read the sign-in to Claude                                  | It has to, to work. When Claude does an issue, the packages and the tests run beside it too. They could send it only to Claude's hosts: [ADR 0008](../adr/0008-an-issue-done-by-claude.md#consequences)                                    |
| The code of a pull request runs in the repository's own checks on GitHub before the merge         | That is what checks are for. The branch is the repository's own, so its workflows can give that code their secrets. Claude cannot change a workflow, and the owner reads the change before it is opened                                    |
| What a session reads can leave through Claude's hosts                                             | They are the one road it needs                                                                                                                                                                                                             |
| A container can fill the disk                                                                     | `wslc` gives no limit that was tried: [ADR 0007](../adr/0007-a-trial-of-the-checks.md#consequences)                                                                                                                                        |
| A check is green when its script says so                                                          | Who writes a repository writes its checks. Claude can weaken an old test, or the settings of a check other than `package.json`: the review looks for it, and the page shows it                                                             |
| The search for private data has holes                                                             | It does not know the name of a person or of a customer. The owner reads the text first                                                                                                                                                     |
| An administrator can merge a PR that misses its approval                                          | GitHub lets no author approve their own PR. Here the page says it, and the checks stay required                                                                                                                                            |
| What changes in the second or two between the last look and a merge past the approval is not seen | GitHub cannot go past the approval alone: [ADR 0005](../adr/0005-the-journal.md#a-merge)                                                                                                                                                   |
| The release runs its packages with a token that writes tags, releases, issues and PRs             | It cannot release without. The lockfile fixes the packages: [`release.yml`](../../.github/workflows/release.yml)                                                                                                                           |
| A PR of somebody else that changes the rules of the work is not told apart                        | Not built: point 5 of [Safety](../product/flow.md#safety). The owner reads what changed, on GitHub                                                                                                                                         |
| The installer is not signed, and its files can be changed once installed                          | A signature costs money. Who can change them has the owner's own account: see below. It is not published: [ADR 0011](../adr/0011-an-installer-for-windows.md)                                                                              |
| The closed environment is there only on Windows                                                   | Elsewhere no session and no trial starts                                                                                                                                                                                                   |
| Two apps with other data share the sign-in to Claude                                              | It is one for the computer. Each has its own containers and copies, with a mark of its folder in their names. A turn of Claude in both at the same time was never tried: [ADR 0006](../adr/0006-a-session-in-its-container.md#whose-it-is) |

## What needs no defence

Build nothing for these:

- **The owner.** They can do on GitHub and on their computer all that the program can. A question before an act is there against a mistake.
- **A program with the owner's own account, or an administrator of the computer.** It already reads the owner's files and uses their `gh`. So what the app keeps is not encrypted.
- **Many users, or the internet.** One person, one computer, `127.0.0.1`: no accounts, no passwords, no limit of requests. The phone will change this, with an ADR of its own ([issue 24](https://github.com/m-bonanno/monster-oven/issues/24)).
- **The code and the page's files.** They are public, and hold no secret.
