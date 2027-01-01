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
- **The page shows it as text**, in a sandbox with no Node, and opens only `https://github.com/`: [`outside.ts`](../../packages/shell/src/outside.ts), [the test of the window](../../packages/shell/e2e/page.e2e.test.ts).
- **What was read is what counts.** An issue in "next" whose text changes goes back to triage: [`next.test.ts`](../../packages/engine/src/next.test.ts).

### Claude, led astray

- **It is in a container** with two volumes, no folder of Windows and no GitHub credential: [ADR 0006](../adr/0006-a-session-in-its-container.md), [`box.ts`](../../packages/engine/src/box.ts).
- **It reaches Claude's hosts and nothing else**: [`rules.nft`](../../packages/engine/container/rules.nft), [`door.ts`](../../packages/engine/container/door.ts). Each road is tried in a closed and in an open container: [`container.real.ts`](../../packages/engine/container/container.real.ts).
- **It can read, ask and propose**, not write or run a command: [`main.mjs`](../../packages/engine/container/main.mjs). The engine checks the shape of all it says: [`from-lead.ts`](../../packages/engine/src/from-lead.ts).
- **It leaves nothing for the next session** but the sign-in: [`begin.sh`](../../packages/engine/container/begin.sh).
- **Nothing it writes is published without the owner's yes**, after a search for private data: [`private-data.ts`](../../packages/core/src/private-data.ts).
- **It stops when it would be paid beside the plan**, and ends with the program: [`lead.ts`](../../packages/engine/container/lead.ts).

### The code of a repository, and its packages

They run only when the owner tries the checks, in containers of their own: [ADR 0007](../adr/0007-a-trial-of-the-checks.md).

- **No sign-in, no folder of Windows**: [`trial-box.test.ts`](../../packages/engine/src/trial-box.test.ts). A check has no network; the download of the packages reaches npm alone: [`trial.real.ts`](../../packages/engine/container/trial.real.ts).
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

## Accepted, or still open

| What                                                                                  | Why                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The code in a session's container can read the sign-in to Claude                      | It has to, to work. It could send it only to Claude's hosts. Today no code of a repository runs there; [issue 79](https://github.com/m-bonanno/monster-oven/issues/79) will run packages and tests beside it |
| What a session reads can leave through Claude's hosts                                 | They are the one road it needs                                                                                                                                                                               |
| A container can fill the disk                                                         | `wslc` gives no limit that was tried: [ADR 0007](../adr/0007-a-trial-of-the-checks.md#consequences)                                                                                                          |
| A check is green when its script says so                                              | Who writes a repository writes its checks                                                                                                                                                                    |
| The search for private data has holes                                                 | It does not know the name of a person or of a customer. The owner reads the text first                                                                                                                       |
| An administrator can merge a PR that misses its approval                              | GitHub lets no author approve their own PR. The app cannot know who else can go past a rule, and says so: [`waits.ts`](../../packages/core/src/waits.ts)                                                     |
| The release runs its packages with a token that writes tags, releases, issues and PRs | It cannot release without. The lockfile fixes the packages: [`release.yml`](../../.github/workflows/release.yml)                                                                                             |
| A PR that changes the rules of the work is not told apart                             | Not built: point 5 of [Safety](../product/flow.md#safety). The owner reads what changed                                                                                                                      |
| The closed environment is there only on Windows                                       | Elsewhere no session and no trial starts                                                                                                                                                                     |

## What needs no defence

Build nothing for these:

- **The owner.** They can do on GitHub and on their computer all that the program can. A question before an act is there against a mistake.
- **A program with the owner's own account, or an administrator of the computer.** It already reads the owner's files and uses their `gh`. So what the app keeps is not encrypted.
- **Many users, or the internet.** One person, one computer, `127.0.0.1`: no accounts, no passwords, no limit of requests. The phone will change this, with an ADR of its own ([issue 24](https://github.com/m-bonanno/monster-oven/issues/24)).
- **The code and the page's files.** They are public, and hold no secret.
