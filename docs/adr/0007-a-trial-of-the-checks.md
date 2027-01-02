# ADR 0007 — A trial of a repository's own checks

- **Date**: 1 January 2027
- **Status**: proposed with the PR of [issue 72](https://github.com/m-bonanno/monster-oven/issues/72), the first part of [issue 70](https://github.com/m-bonanno/monster-oven/issues/70)

## Context

Before a session changes the code of a repository, Monster Oven has to know that the repository's own checks run on this computer, and how they end. They are the repository's code, and the packages that it asks for are the code of many others: **neither is to be trusted.** The container of a session ([ADR 0006](./0006-a-session-in-its-container.md)) is not for them: it has the sign-in to Claude, and a road to Claude's hosts.

## Decision

**A trial is a row of containers, one for each step, on one volume that is theirs alone.** They use the image of the sessions, without its sign-in. `trial-box.ts` starts them, `trials.ts` leads them.

| Step       | What it does                                                 | Its network                                                   | Its limit  |
| ---------- | ------------------------------------------------------------ | ------------------------------------------------------------- | ---------- |
| Copy       | Puts the files of one commit, given by GitHub, in the volume | None                                                          | 5 minutes  |
| Packages   | `npm ci --ignore-scripts`                                    | The door of ADR 0006, open only to `registry.npmjs.org`       | 10 minutes |
| Each check | `npm run` with the name of the script, and `CI=true`         | None, but the addresses of the container itself (`127.0.0.1`) | 15 minutes |

- **No container gets a credential, a folder of Windows or the variables of the program.** The files come from the engine, as for a session. There is no git history in them.
- **Each container has 4 GB of memory and 2 processors**, so that a trial does not stop the computer. One trial runs at a time, and none beside an issue that Claude does ([ADR 0008](./0008-an-issue-done-by-claude.md)), which runs the checks in the same way.
- **The address of each package is read before anything is asked for.** When one does not come from npm, nothing is downloaded, and the page says so. A list that cannot be read is left to npm, which says what is wrong with it. npm is given where to ask, that no script runs, and that nothing comes from git. Of the repository's own `.npmrc` it follows three settings there, without which an honest list can look wrong: `legacy-peer-deps`, `install-links` and `install-strategy`. The checks have the whole file.
- **All the checks run, also when one is red**: the owner sees them all at once. When the packages did not come, none runs.

### Which checks

The program reads `package.json` at the root of the base branch, and proposes its scripts. It ticks those that are checks by their name (`format:check`, `check`, `lint`, `typecheck`, `type-check`, `build`, `test`) and the person confirms once. The names are kept with the profile. What runs is always one of the names that the page has shown, given as one argument.

### How a check says that it ended

**The repository's code must not be able to say that it is green when it is not.** The first program of the container, `hold.sh`, runs the check as another user, without rights. It writes how the check ended on the error stream, which the check does not have: what the check prints goes all on the other one. When there is no such word, the step is "not known", neither green nor red.

### The end, however it comes

- The first program watches its own input, which the engine holds. When the engine stops it, or is killed, the input closes, and the whole container ends with its first program, with what had left its parent too. Windows then takes the container away by itself (`--rm`).
- **When the window is closed, the volume goes too**: the engine waits for it before it ends, at most three seconds. It was measured at about half a second with the files and the packages of this repository.
- The volume stays after a kill. It is taken away at the next start of the app with the same data ([ADR 0006](./0006-a-session-in-its-container.md#whose-it-is)), once the journal says that no other engine leads, and is looked for again when a trial begins. One that cannot be taken away is tried again until it is gone, and does not hold up a new trial.
- **A trial is not an act of the journal.** The journal is for what must not be done twice or lost ([ADR 0005](./0005-the-journal.md)). A trial changes nothing outside its own volume, and doing it again is right. So nothing starts again by itself: the person presses the button.

### What is kept

How a trial goes is in the memory of the engine, until the program closes or another trial begins. Of what a step printed there is only the end, at most 200 lines, and only when it was not green. It goes to the page of this computer, as text. It is in no file, no log, and is not sent.

That a trial runs, of which repository and since when, is in `trial.json` before its first step begins, and until it is over. So the page can say that one was cut by the end of the program, until another begins. How it was going is not there.

### What the page shows

- While a trial runs the stations say so, whichever repository is shown, with a way to it. They tell its end too, until the person has seen it.
- **A red check is never hidden by one that is not known.** Beside each red one the page says that the closed environment can be the reason.
- What a check printed opens at its end, in a box of its own.
- **Nothing moves while a check runs, but its seconds.** The small animation of ViraUI beside it took 30% of a processor, for as long as the page was open: measured in a plain window of Electron, and about 1% without it.

## What was tried

`npm run test:container`, on Windows 11 with WSL 3.0.5, with the real image, a made-up repository and the real npm.

| Road                                                             | Open container | Packages    | A check     |
| ---------------------------------------------------------------- | -------------- | ----------- | ----------- |
| A server opened in the container itself                          | Reached        | Closed      | **Reached** |
| A server on Windows' `127.0.0.1`, by name                        | Reached        | Closed      | Closed      |
| An address of the internet, a name of the DNS, GitHub            | Reached        | Closed      | Closed      |
| npm, by the door                                                 | No door        | **Reached** | No door     |
| GitHub, Claude and Windows, by the door                          | No door        | Refused     | No door     |
| Opening the network again, becoming root, changing what is there | Done           | Closed      | Closed      |

Also seen: the install scripts of the repository do not run, also when its `.npmrc` asks for them and for another address; a package that is not the one of the list is refused; a check that prints the word of a green one and ends badly is red; one that tries to end its watcher and leaves its parent ends whole at the stop, and by itself when the program that leads it is killed.

## Consequences

- **Only Node repositories with a `package-lock.json` at their root, for now.** For the others the page says so. Each other kind needs its own road out, and is a change to this ADR.
- **A repository whose packages need their install scripts cannot be tried**: what they would build or download is not there, and its checks are red for that. The same is for a check that needs the git history, another service, or a browser.
- **The packages step can reach npm, and could send there what it sees**: the files of the repository, and nothing else of the computer. None of the repository's code runs in that step.
- **The disk has no limit.** Neither the volume nor the files of a container are given a size, so a check can fill the disk for as long as it runs. What it wrote is deleted at the end of the trial. `wslc` has a kind of volume on a disk of its own (`vhd`), which was not tried.
- The image has other files, so it has another name: the environment is made once more, and the old one stays until someone deletes it.
- The profiles have a new point, `ownChecks`. A version of Monster Oven older than this one does not know it, and says that the profiles cannot be read.
