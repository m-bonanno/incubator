# ADR 0006 — A session in its container

- **Date**: 1 January 2027
- **Status**: proposed with the first PR of [issue 14](https://github.com/m-bonanno/monster-oven/issues/14). It settles what [ADR 0002](./0002-a-closed-environment-on-windows.md) had left to try before sessions start

## Context

A session runs in a `wslc` container (ADR 0002). Left open were: how sessions are kept apart when they share a sign-in, how the repository gets in, how the address of the engine and the rest of the network are closed without touching the person's settings, and what a kill leaves.

## Decision

**One container for each run of a session**, from an image that the program builds on the person's computer. `packages/engine/container/` holds all that goes in it, and `wslc` is started only by `wslc.ts` and, for the window of the sign-in, by `box.ts`.

### The image

Node, git, Claude Code, the Agent SDK and agent-toolkit, each from its author, and the program that leads the session. The versions are fixed, but for git and the other packages of Debian, and for what the Agent SDK itself needs. Its name has the sum of these files, so a change in any of them gives another image. It takes about half a minute and 930 MB on the computer it was made on. Nothing of it can be changed by a session.

### The network

- The first program of the container closes the network with `nftables`, then gives up its rights for good (`no_new_privs`, no capability, another user). If it cannot close it, nothing starts.
- **One door.** A small proxy, run by a user of its own, is the only one that goes out, and opens connections by name to four hosts, on port 443: `api.anthropic.com`, `platform.claude.com`, `claude.ai` and `claude.com`. Everyone else reaches only the door, and the addresses of the container itself, where a test can open a server. There is no DNS either, which could carry data out.
- **This closes the address of the engine too**, `host.wslc.internal` included. So neither the person's `settings.yaml` nor the WSLC SDK is needed. The SDK has no binding for Node.
- npm and GitHub are not in the list of a session. The packages of a repository's own checks have a door of their own, open only to npm ([ADR 0007](./0007-a-trial-of-the-checks.md)). An interview does not need them. A session that does an issue has the same door as an interview: its packages are there before it begins ([ADR 0008](./0008-an-issue-done-by-claude.md)).

### What is kept, and where

| Volume                             | What it holds                                                                        | Until when                                |
| ---------------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------- |
| `monster-oven-sign-in`             | Claude Code's own credential and the keys of the device, where Claude Code puts them | The person signs out, or deletes it       |
| `monster-oven-<mark>-<session id>` | The files of the repository, only to be read, and what was said, to resume           | The program is told to forget the session |

**The volume of the sign-in is emptied at each start of all but these two files**: settings, hooks, skills and transcripts that a session could leave there for the next one. What was said stays in the volume of its session. The credential is never read, copied or moved by the program.

**So one session works at a time, for now.** Claude Code renews its credential by writing a new file beside the old one, under a lock in the same folder. Two containers with a folder each could renew it twice, and lose it. More places need a sign-in each, which comes with the queue.

### The files of the repository

The engine asks GitHub for the files of the base branch as they are (`gh api …/tarball/…`) and gives them to a container with no network, which puts them in the volume of the session. They belong to root, so the session can only read them, and links are taken away. There is no git history and no credential. It is enough to read: a session that does an issue has a copy of its own, where it can write ([ADR 0008](./0008-an-issue-done-by-claude.md)).

### Who leads it

The program in the container speaks with the engine by lines of JSON on its standard input and output. The engine checks each line before it believes it. The program looks for the skill before it says to be ready ([ADR 0001](./0001-a-program-on-the-computer.md#consequences)), and stops a turn when Claude would be paid beside the plan.

**When the engine ends, however it ends, the container ends too**: its input closes. So nobody's plan is used with nobody there.

### The interview

It is the first use of a session ([issue 32](https://github.com/m-bonanno/monster-oven/issues/32)). The person's words go in as a message that the program begins with `/grill-me`, after it has looked for the skill. What a person writes is always inside a message of the program, so it is never a command.

- **Claude has two tools of its own to speak with the page, and three to read.** `ask` gives one question with its options, `propose_issues` gives what comes out. `Read`, `Glob` and `Grep` read the repository. Nothing writes, runs a command or goes on the web, and what is not allowed is refused without asking.
- **A question ends the turn.** One that waits for an answer uses no plan, and holds no place: its container ends after ten minutes, or as soon as another idea needs it. The next answer takes the session up again.
- **Claude speaks the language of the app** ([decision 291](../product/decisions.md)). The engine says which one beside the words of each turn, and the program in the container writes it under them: the person can change it between two questions. It holds for the sessions that do an issue too, but for the one that writes the text of the pull request.
- **The issues that are there already** are given as material, not as instructions: titles, state and the beginning of the text of the newest hundred.
- **What comes from a session is checked twice**, in the container and in the engine: its shape, its length, and that an issue comes only after one before it. The page shows it as text.
- **Each issue is searched for private data** before it can be created: email addresses, phone numbers, keys and passwords, folders of a computer, the name of this computer and of its user. What is found stops all of them, and the person decides. It is a net with holes: it does not know the name of a person or of a customer.

**Where what was said is kept.** To take up an interview after a stop, each idea has a file of its own, `ideas/<id>.json`, in the folder of the app's data: what the person wrote, the questions with their answers, and the issues that came out. It is taken away when the person throws the idea away or presses "Fatto", with the volume of its session. Nothing of it goes in the journal, in a log or in the repository. When the issues are created, what was said goes from the file, and the titles and the links stay until "Fatto".

**What is written and not sent is kept too**, as it is written: an answer or a change in the file of its idea, until it is sent, and the text of a new idea in `ideas/new-idea.unsent`, until its questions begin or its text is deleted. The page cannot keep them itself: its address has another port at each start, so the browser would not find them again.

**An idea goes on only while its repository is in Monster Oven.** It is asked before each turn of Claude, and before each issue is sent to GitHub, also after GitHub has taken its time to answer. Taking the repository off stops its ideas in their files, so a program that is killed and opened again does not go on with them. An issue that was already on its way to GitHub cannot be called back: the program looks for it, and creates no other. When the list of the repositories cannot be read, nothing is taken as removed, and the ideas wait.

### Whose it is

More than one app can be open on a computer, each with its own folder of data: one to work, and one to try a change. **An app sees and takes away only what is its own.** So every container and volume that it makes has a mark of its folder in its name, and the containers in their label too. The mark is the first twelve signs of a SHA-256 of the folder's path, the same that gives the folder its one lead ([ADR 0005](./0005-the-journal.md)): it does not show the path. It is made in one place, `createBox`.

- **The image and the sign-in have no mark**: they are one for the computer. Each app still empties the sign-in's volume of all but its two files when it starts a container with it, as before. Two apps with a turn of Claude at the same time were not tried.
- **A folder of data that is moved has another mark.** What was made before stays on the disk, and the app does not find it.
- **What was made before there was a mark is left alone**, since nobody can say whose it is. The app does not find the session of an idea, or the copies of a work, of that time any more.

What has no mark is removed by hand, with every Monster Oven closed. These two show it:

```powershell
wslc list --all --filter label=monster-oven=monster-oven
wslc volume list
```

Each container goes with `wslc remove --force <name>`, and each volume with `wslc volume remove <name>`. Without a mark are `monster-oven-<id>`, `monster-oven-trial-<id>` and `monster-oven-issue-<id>`, where the id has five parts (`00000000-0000-4000-8000-000000000000`). With a mark there are twelve more signs just after `monster-oven-`. **`monster-oven-sign-in` is the sign-in to Claude: it is to be kept.** What a volume holds cannot be had back.

### The window of the sign-in

The person signs in with Claude Code's own command, in a window that is not the page's. `wslc` does not end a container when its window is closed, and this one holds the volume of the sign-in. So it has a name of its own, which is written in the file `sign-in-open` of the app's data before it starts. The container is taken away when the window closes, when the program closes, or at the next start after a kill. **Only the name in that file is taken away**: an app with another folder of data has its own. The volume stays.

Node warns about a file of the image before Claude Code says anything. That one warning is turned off when the container starts, so the image is the same as before.

### The start and the stop are acts of the journal

Both are on the session ([ADR 0005](./0005-the-journal.md#what-each-kind-of-act-has-to-say) asks what follows):

- **How the world is asked.** The container has the session's id in its name, and the act's id as a label. It stays in the list after it has ended, until the program takes it away. A start happened when a container has its act. A stop happened when none has its session.
- **Before the first try**, what an older run left of the same session is taken away. `wslc` refuses two containers of one name, so a session is never led twice.
- **The reason of a failure** is always `refused`.
- **What does it can still be running after a kill** for the moment that `wslc` takes: the 30 seconds cover it.
- **Time limits**: a minute for a command, two for Claude Code to be ready, fifteen for a turn of an interview, thirty for one of an issue.

An interrupted start is not done again by itself: who wanted the turn asks for it again. Who asks before the 30 seconds are over waits for them, two minutes at most: at the new start an idea asks at once, and it would stop with a trouble that is not there (issue 118).

## What was tried

`npm run test:container`, on Windows 11 with WSL 3.0.5, with the real image and nobody signed in. Each road is tried in the closed container and in an open one, where it succeeds, so that a refusal means something.

| Road                                                             | Open container | Closed container |
| ---------------------------------------------------------------- | -------------- | ---------------- |
| A server on Windows' `127.0.0.1`, by name                        | Reached        | Closed           |
| An address of the internet, a name of the DNS                    | Reached        | Closed           |
| Claude, by the door                                              | No door        | Reached          |
| GitHub                                                           | Reached        | Closed           |
| GitHub, and Windows, by the door                                 | No door        | Refused          |
| Opening the network again, becoming root, changing what is there | Done           | Closed           |
| The channel of Windows to its virtual machines (`vsock`)         | Closed         | Closed           |

The door itself is seen to let Claude through in the same moment in which it refuses the others. The channel is closed by `wslc` in any container, so its refusal has no open counterpart.

**The journal and the other files of Windows:** a container sees only the folders that are given to it, and a session is given none, only its two volumes. Seen by asking the container which folders of Windows it has: the one that the test gives it is found, and no other. The engine, which writes the journal, is closed by the first row.

Also seen: closing the window of the sign-in ends its container and leaves its volume, and one that another app has open is not touched; an app with other data that starts, and takes away its own work with the same ids, leaves the session and every copy of the first, whose session still answers; stopping a session ends also a process that had left its parent; a container ends within seconds when its engine is killed, and its start can still be found; the sign-in's volume is emptied of what a session left; `grill-me` is found; a session with nobody signed in says so, and so does one that is not there to be taken up.

**The interview was tried in two halves**, which no one has seen together yet. With the Claude Code installed on Windows, a made-up repository and a made-up idea: the same program, tools and words led it from the idea to the issues, once with Opus and twice with Haiku. It asked one question at a time with the recommended answer first, in the language of the idea, as it was then; it found the issue that was there already; it took a change asked in words; and it was refused a file outside the folder. In the container: all but Claude's own turn.

**The language was tried with Opus**, outside the container and without the real tools, with the same words of the program (issue 127): an idea and a repository in Italian, and the app in English. It asked in English, quoted the words of the product in Italian, asked the next question in Italian once the language was changed, and in the end gave the idea a name in English and the issue in Italian. The review in two languages was not tried with Claude.

**Not seen:** a whole turn with Claude inside this container, since it needs the sign-in that only the person can do; Claude Code renewing its credential there; the plan's limit.

## Consequences

- A person needs Windows with a WSL that has containers. Nothing needs the rights of an administrator where WSL is there already.
- A session still reads its own credential, and Claude's hosts are a way out for what it reads: [what stays exposed](./0002-a-closed-environment-on-windows.md#what-stays-exposed) holds, but for the rest of the network, which is closed now.
- The versions are raised by hand, in the `Containerfile`. Dependabot does not see them.
- An image of an older version stays on the computer until someone deletes it. To be taken away by the program with the queue.
