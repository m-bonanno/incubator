# ADR 0005 — The journal

- **Date**: 31 December 2026
- **Status**: accepted by the owner with the plan of [issue 13](https://github.com/m-bonanno/monster-oven/issues/13) ("Sì, diario adesso")

## Context

The program will open PRs, merge them and create issues. It can be killed at any moment, also between asking GitHub for a merge and hearing that it was done. After that it must neither forget what the owner said yes to, nor do a thing twice. [The flow](../product/flow.md) answers with a journal on the computer, written before each act.

This ADR says how the journal is made. The app starts with it since the second PR of issue 13. Its rules are proven with made-up acts. The real ones come one issue at a time: today [the start and the stop of a session](./0006-a-session-in-its-container.md#the-start-and-the-stop-are-acts-of-the-journal), [a new issue](#a-new-issue), [a change that goes to GitHub](./0010-a-change-goes-to-github.md) and [a merge](#a-merge). The yes to the start of an issue is a decision of it too ([ADR 0008](./0008-an-issue-done-by-claude.md#when-it-stops)).

## Decision

### The words

- **An act** changes something outside the engine, and must not happen twice: a merge, a new PR, a new issue.
- **A decision** is what the owner chose, such as a yes to a PR at one commit.
- **The world** is where one looks to know whether an act happened: GitHub, for most.
- **A thing** is what an act is on: an issue, a PR, a session, a worktree, a task, a group of tasks, a check.

### What is written, and when

1. The beginning of an act is written and flushed to the disk. Only then the act is done. Then its end is written.
2. A decision is written and flushed. Only then the owner is told that it is taken.
3. When the writing fails, the act is not done and the decision is not taken. An entry whose writing or flush failed never counts later: its bytes are taken away before anything else is read or written.

While an act on a thing is open, no other begins on that thing. The others go on.

### What an entry holds

Ids, numbers, states, times, commits and fingerprints, each from a fixed list of fields. **Never a text**: no title, question, answer, name, path, branch, error message, command or credential. An id is a number above zero or a UUID, so nothing else can pass for one. The reason of a failure is one of a fixed list. An entry with anything else is refused, not trimmed, and the refusal names the field only.

An open question is known as a fact: there is one, of which session, since when.

### The file

`journal.jsonl`, in the app's data folder, readable by its owner only on Linux. One JSON object a line, in ASCII, with the version `v` first and the sum `crc` last.

**Why a sum.** A changed digit can leave a line that is good JSON and tells something false. And a line that is whole but not understood was written by a newer version, while one that is not whole is damaged: the two need different answers.

| State           | When                                                             | What the program does                                                           |
| --------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `usable`        | Every entry is whole and makes sense. The file may not exist yet | Acts                                                                            |
| `damaged`       | An entry is not whole, or makes no sense after those before it   | Stops. The owner can have the file set aside: it gets another name and is kept  |
| `newer`         | An entry is whole, and this version does not know it             | Stops. The file is not touched                                                  |
| `unavailable`   | The file cannot be opened or written, or the lead asked for      | Stops, and tries again every 30 seconds. A trial writes 64 KB, for a full disk  |
| `led elsewhere` | Another engine has the lead                                      | Reads and writes nothing, and asks for the lead again every quarter of a second |

"Stops" means that no act begins and no decision is taken.

**One end is not damage**: a last entry cut half way, with or without zeros after it, is what a stop in the middle of a writing leaves. It was never acknowledged, so its bytes are taken away by the next writing. A whole entry is never touched. The file only grows, and is never made shorter: 50 MB, some 265,000 entries, are read in less than a second on the computer it was made on.

### One engine at a time

Two engines on one journal could each do the same act. So an engine takes the **lead** before it reads the file, by listening on a name made from the data folder: a named pipe on Windows, an abstract socket on Linux. The system lets one process have a name, and frees it when that process ends, however it ends. So there is nothing to clean up after a kill.

This is a **new kind of port**. No network reaches it, and it reads and tells nothing: who connects is closed at once.

### After a stop

At each start, and each time the journal can be used again, every open act is asked about in the world:

| The world says          | What follows                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------- |
| It happened             | The act is closed as done                                                                   |
| It did not happen       | Believed only after 30 seconds of quiet. Then the act is closed as interrupted              |
| What does it still runs | Asked again. The 30 seconds begin when it has ended                                         |
| Nothing, or an error    | Asked again after 5 seconds, then after twice as long each time, up to a minute             |
| It cannot tell          | After the same 30 seconds, the act waits for the owner. Their answer is written, closing it |

**Why 30 seconds.** GitHub can finish a request after the program that sent it was killed. It ends one that takes [more than 10 seconds](https://docs.github.com/en/rest/using-the-rest-api/troubleshooting-the-rest-api#timeouts), and can change that limit: 30 is three times as much.

**A decision is owed one act of each kind that follows it.** An act begins for a decision when none of its kind is open, done or failed, and the world, asked at that moment, says that what was meant still holds. That one rule is both "goes on after a kill" and "can begin again". A decision that can never hold again is closed by an entry of its own, and is asked about no more.

**On what happened, GitHub is right.** When it says something else than the journal about an act that has ended, an entry is added that says so. Nothing is done again because of it: the owner may have deleted on purpose what is no longer there.

### In the app

- **The engine is given its journal**, as it is given `gh`, and starts it before it listens. So the first answer to the page already knows its state. A journal that cannot be used never stops the engine from starting, nor the page from showing what it reads.
- **The page is told the state, one of the five words above, and nothing else.** The entries, their ids and the reason of the system stay in the engine. The log has the state, and at most the system's code for the error.
- **The page says it by itself.** It asks for the state every two seconds, so the notice comes and goes with no new opening. It is above the stations, with what to do: a button sets a damaged journal aside, another tries again one that is unavailable. The other two states have no button.
- **Both buttons are requests like the others**, with the same guard. Each says only whether it was done. Setting aside does nothing with a journal that is not damaged.
- **The app makes no journal file by itself**: the first act or decision makes it. An entry of a kind that it does not know is for it one of a newer version.

The issue that adds the first act gives the journal its kinds, and makes the acts **before** the engine starts: made after, they would not hear that the journal can be used, and what a stop left open would stay open.

## What each kind of act has to say

A kind that does not say its thing, or how the world is asked, is refused before it is ever done. The issue that adds one also settles:

- what the world cannot recognise. GitHub has no way to say "the same request as before" for a new issue;
- the reasons for which it can fail;
- whether what does it can still be running after the engine was killed;
- the time limit of its doing. Without an answer its thing would stay busy until the next start;
- whether GitHub finishes it in the background, after it has answered. Then 30 seconds are not enough, and it needs a wait of its own;
- how the world is asked **before the first try** too. After a journal is set aside, the ids of the old acts are lost.

Whoever reads GitHub, for whatever reason, compares what it says with the journal.

**"Next" is not in the journal.** Putting an issue there is a decision that no act follows by itself, and its order changes often. It is in a file of its own ([ADR 0004](./0004-github-through-gh.md#what-comes-next)), and the yes, with the fingerprint of the text, enters the journal with the first act that follows it: the start of the work.

### A new issue

It is on an issue that has no number yet, by the id that Monster Oven gave to its draft. It follows the person's yes to that one issue, which holds a fingerprint of the title and the text that they read: another text needs another yes.

- **What GitHub cannot recognise, the issue says itself.** Its text ends with a comment that the page of GitHub does not show, `<!-- monster-oven: <id of the draft> -->`. The world is asked by reading the issues changed since an hour before the yes, closed ones too, and looking for it. The hour is for clocks that disagree.
- **Before the first try** the same is asked.
- **The reason of a failure** is always `refused`. Why it was refused is shown to the person, and kept nowhere in the journal.
- **Nothing runs on after a kill**: the `gh` that was asking ends with the engine, or within its time. What it had sent is found after the 30 seconds.
- **Time limit**: that of a call to GitHub ([ADR 0004](./0004-github-through-gh.md)). Without an answer the act is unclear, and the world is asked.
- **GitHub finishes nothing in the background**: when it answers, the issue is there.
- **One at a time, in order.** An issue that comes after another has its number in the text, so it waits for it. When one is refused, those after it wait for the person.

What stays open: a person who takes the comment out of the issue within those seconds, while the program is killed, would see a second one.

### A change that goes to GitHub

Three acts after one yes: a branch, a commit and a pull request. They are on the work, by its id. What each asks the world is in [ADR 0010](./0010-a-change-goes-to-github.md#the-three-acts).

### A merge

It is on a pull request, by its number, and follows the person's yes, which holds the commit that they were shown. `packages/engine/src/merging.ts` is the only place that does it.

- **GitHub itself refuses another commit**: the request has the one of the yes.
- **Just before the request all is read again**, the pull request and the rules. It goes on only if the pull request is open at that commit, its checks are green and nothing is missing but the person. What is not known is a no. The reason is shown, and the journal has only `moved` or `refused`.
- **The approval alone can be gone round, and only when the page said so before the press.** GitHub is asked to go past the rules in that case alone, so never with a check that is red, missing or not known.
- **GitHub goes round all its rules together, so the engine looks at the others first.** Where the rules want the pull request up to date, GitHub is asked whether the commit holds the base. Where there is a rule about more than approvals that the engine does not handle, or not all the rules are told, the merge is left to GitHub.
- **What changes at the last moment is not seen when the approval is gone round.** One or two seconds pass between the last read and GitHub's own call. In them the base can move, or a check can become red, and GitHub was asked to go past its rules. It cannot be closed from here: GitHub has no way to go past the approval alone.
- **The yes holds for the account that the page named.** The same answer of GitHub that has the last commit says who is signed in to `gh`: another one merges nothing. Between that answer and the request there is still a moment in which the person could sign in as somebody else.
- **One yes is one request at most**, in the same life of the program. After a kill GitHub is asked whether it was merged, and nothing is asked for again: the page says that it was cut, and the person presses again on what they see then.
- **It happened when GitHub says that the pull request is merged, with that commit as its last one.** Merged with another is not this act.
- **GitHub does it in the background.** Of the two ways that it has, this is the one that goes past no rule unless it is asked to. It gives a name for the request, by which the engine asks how it goes, for a minute at most. After that the act is unclear, and for as long as GitHub says that it is at work the 30 seconds do not begin.
- **After a kill that name is lost.** If GitHub took more than the 30 seconds, the page would say that it was not merged, until the next read of the repository says that it was. No second request would leave by itself.
- **One at a time**, for all the repositories. One that GitHub tells nothing of (the repository is gone, or the account cannot open it any more) can stay so for ever: it holds back its own repository alone. So does one that GitHub says to be at work on for more than three minutes. Taking that repository off the app frees it, and the page says so.
- **While GitHub says that it is at work it is asked less and less**: after one second, then two, four, and so on up to a minute.
- **No session and no container has a way to it**: it starts from a request of the page, which needs the secret of [ADR 0003](./0003-the-engine-the-page-and-the-window.md).

## Limits

- **Many acts of one kind after one yes are not covered**, such as a commit for each task after the yes to a plan: the first one done would use up the yes. [Issue 16](https://github.com/m-bonanno/monster-oven/issues/16) says how it finds what is left to do.
- **One case cannot be excluded.** The disk refuses an entry whose bytes had reached the file, refuses to take them away too, and the program ends before the disk works again. At the next start that entry looks like any other.
- **A loss of power is not proven.** Killing a process does not lose what the system still had to write. What is checked is that the flush answered before the act began.
- **Any program on the computer can take the lead's name** and keep the engine waiting. On Linux also one of another account, since an abstract socket has no permissions. It reads and changes nothing of the journal.
- The app runs on Windows and Linux. On another system the journal is `unavailable`.
