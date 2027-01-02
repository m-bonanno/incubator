# The flow

**Status: approved by the owner on 30 December 2026** ([decision 23](./decisions.md)), and changed by them on 31 December (decisions 24 to 34, 49 to 52, 74 to 96, and 99 to 114). What is still open is in the [roadmap](./roadmap.md#open-for-the-owner). Of all this, what is built is the profile of a repository, the open issues in their station, and every open PR, with its state: in "Your OK" when it waits only for the person, in Checks otherwise, with what it waits for. The repository's own checks can be tried here too, from its profile. A short issue is done in Work, with a button, up to a change that was reviewed, whose checks are green on this computer, and the text of its PR. The person reads them, and a second button opens it. A PR in "Your OK" is read and merged from here, one at a time, and "Merged and released" then follows its release, up to the version that holds it. Preparation is not built yet, and the page says so.

One flow for one repository or for several. Each repository has its own line of stations. The places where sessions work are shared.

```text
an idea    (short work
  │         skips it)
  ▼
Issues ──▶ Preparation ──▶ Work ──▶ Checks ──▶ Your OK ──▶ Merged and released
  ▲             ▲           ▲         │           │                │
  │             │           └── red ──┘           │                │
  │             └────── send back, full ──────────┘                │
  └─────────── what breaks after a merge, to be triaged ◀──────────┘
```

## From an idea

An idea is a way in, not a station: there is a card only once there is an issue.

The owner writes an idea in Monster Oven, and a session interviews them on it with `grill-me`: one question at a time, each with its recommended answer. They answer from the page, by an option or in words, and can leave and come back. One or more issues come out, each with what was decided. The owner reads them, asks for a change in words if they want one, and creates them with one button. Before that, nothing is on GitHub, and their text is searched for private data. Then they wait in "to triage" like any other, and none starts by itself ([issue 32](https://github.com/m-bonanno/monster-oven/issues/32)).

When a repository is taken off, its ideas stop and stay: nothing more of them is created on GitHub. The owner can add it again, move the idea to another repository, or throw it away ([issue 76](https://github.com/m-bonanno/monster-oven/issues/76)).

The owner reads the title and the text of each one first. They create them all on GitHub with one button, or say what to change and read them again. None starts by itself. Before they leave the computer, their text is searched for private data (Safety, point 7): if some is found, nothing is created and the owner is asked. They may answer that it is not private, and go on.

## Two sizes

- **Full**: everything, unless the owner says otherwise.
- **Short**: a small fix. It skips Preparation. If it turns out to be larger, it stops and becomes full. So does one whose issue brings a change of behaviour, since decision 28 makes no exception for short work.

The owner sets the size when marking the issue. An issue written by someone else is always full. **Today** "short" is chosen already, since Preparation is not there yet and a full one waits for it. The page calls them "Short" and "With a plan".

**A PR that is sent back has a size of its own**, which the owner chooses each time, whatever the size of the issue. A small correction goes straight back to Work, with no new plan. A full round goes through requirements, plan and work again. Both have the proof, the review, the checks and a new yes to the merge. A small correction that turns out to be larger stops, and a plan is proposed.

## The stations

| Station                 | What happens by itself                                                                                                                                                                           | It ends when                                                                               |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| **Issues**              | New ones wait in "to triage". The marked ones wait in "next", in the owner's order                                                                                                               | A place is free                                                                            |
| **Preparation**         | One session for each step: fetch, refine, harden, plan, harden, then split into tasks if one PR is not enough. A line, not a loop                                                                | The owner approves the plan                                                                |
| **Work**                | One session for each task, or one for a plan that is not split: a failing test, the change, the proof. The program saves each one. Then the gates, the change tried for real, the review, the PR | The PR is open                                                                             |
| **Checks**              | GitHub runs the checks on the PR's last commit                                                                                                                                                   | Every required check has answered, and is green                                            |
| **Your OK**             | Nothing. It waits                                                                                                                                                                                | The owner approves, or sends it back                                                       |
| **Merged and released** | The program merges. The repository's own release follows                                                                                                                                         | A tag holds the commit, or the change is of a type that releases nothing (`docs`, `chore`) |

The steps of Preparation and Work are the skills of [agent-toolkit](../../.claude/skills/README.md), each in a new session. **One departure, which the owner accepted**: `execute-plan-tasks` stops after each task so that a person reviews it. Here the yes to the plan lets the tasks follow one another, each with its own proof; the review comes at the end, with fresh eyes, and the owner's at the merge. Some of these skills start only when a person gives their command: the program can send it, as [the trial](../adr/0001-a-program-on-the-computer.md#what-was-tried) showed.

**Each step has its model**, so that the person's Claude plan lasts longer: Haiku to fetch; Opus for the interview, the requirements, the plan, their hardening, the split into tasks and the review; Sonnet for the code, for trying the change and for the PR's text.

**Between the gates and the PR**, in this order:

1. When a page or the engine changes, it is tried for real. This comes before the review, so that what it makes change is reviewed too.
2. The review is `self-review`, with fresh eyes, three rounds at most, and one for a short issue (decision 232). It fixes what it finds by itself (its `autoaccept`), and asks the owner only before a fix that would reshape the change.
3. `handover` writes the PR's text.

**Today, for a short issue, the PR opens when the owner says so**, after they have read the change. All that would be public is searched for private data first. It is one commit, on a branch of its own, and the files are proven to be those that were checked ([ADR 0010](../adr/0010-a-change-goes-to-github.md)).

**A plan that fits in one PR is executed directly**, without splitting it, and that PR closes the issue.

**A larger plan gives several PRs.** Each group of tasks becomes a sub-issue with a PR of its own, so a merged PR closes its part and never the whole issue. A group starts when the groups it depends on are merged, from the updated base. Independent groups can go side by side.

## What a person can move

**Today** the first three moves of this table are there. An issue is read in the app, and from there a short one can start: the page says what happens, and waits for another yes. Or its size and its place are chosen, and it waits in "next", where a short one has a button that starts it. Nothing starts by itself. "Next" is one list, with one order for all the repositories.

Each move is in the card's menu, for the mouse, the keyboard and the phone. Dragging, for the mouse, comes after it, with [issue 57](https://github.com/m-bonanno/monster-oven/issues/57): while a card is held, the stations that accept it say what the drop does; the others say why not. The cards move by themselves too, as the work goes on.

| From                    | To                                   | What it does                                                                                 |
| ----------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------- |
| To triage               | Next                                 | Accepts the issue, at that position. Can be undone                                           |
| Next                    | Next                                 | Changes the order                                                                            |
| Next                    | To triage                            | Takes it out of the queue                                                                    |
| Next                    | Preparation, or Work for a short one | Puts it first. It starts when a place is free. Can be undone                                 |
| Preparation, plan ready | Work                                 | Opens the plan. The button in it gives the yes                                               |
| Your OK                 | Merged and released                  | Opens the summary. The button in it gives the yes                                            |
| Your OK                 | Work                                 | A small correction: asks what to change. No new plan                                         |
| Your OK                 | Preparation                          | A full round: asks what to change. The answer becomes requirements, then plan and work again |

An issue that an open pull request closes is in neither list: its card is that of the pull request. When that one is closed without a merge, the issue is to triage again.

A move never approves by itself: it opens what there is to read. Nothing else can be moved, because the program would have to lie about work that was not done. For the rest there are buttons: answer, pause, resume, stop, try again, close as not to be done.

- **Pause** frees the place, so another piece of work can take it. After "resume", the session goes on as soon as there is a place.
- **Stop** sends the issue back to "to triage". What was done stays on the computer, and the work starts again only if the owner puts the issue in "next" and starts it: they choose whether to go on from there or to begin again. Only a new beginning, or "Throw the work away", deletes it, and both say so first.

Always in view, before the drawing: **what waits for the owner**, oldest first, each with its one button.

## The yeses

1. **The issue** goes into "next".
2. **The plan**, for full work. It covers the tasks in it: they are saved one after the other without asking again. A plan seen again, after a full round or a change of the issue, needs a new yes.
3. **The merge**.

Questions can arrive in between. A session that waits for an answer holds no place, so the others go on.

**"Accept all"** opens the list of what is ready, says what was not tried for each one, and lets the owner take some out. A PR that changes the rules of the work (below) is never in it, and neither is one whose issue has a text the owner has not read.

**No merge on a text not read.** While a PR's issue has a text the owner has not read, the PR cannot be merged. It says so, and opens the text.

**A yes is for one commit.** If anything but a clean update from the base arrives later, the yes is void and the owner is asked again. Today any other commit voids it, an update from the base too.

**Merges go one at a time** in each repository: update from the base, checks again, merge, next. Two PRs that are green alone can break together. While the base is red, only the PR that repairs it can be merged, still with the owner's yes.

**Today** the program merges, and nothing more: the update from the base is done on GitHub, the program does not look at whether the base is red, and it does not know yet whether an issue has a text that was not read, or whether a PR changes the rules of the work. All that is the rest of [issue 18](https://github.com/m-bonanno/monster-oven/issues/18).

## The first page

- **"Your turn"** is at the top, always in the same place: each thing that waits for the owner, with its button. First the questions, then what broke, then what is ready. Under it, **"Meanwhile"** has what goes on by itself.
- Below are the stations. A diamond and "Your turn" mark what waits for the owner. A colour says how it goes, always with an icon and words: yellow goes on, red broke, green went well. A station has the colour of its worst card.
- One place in the code decides whose turn it is and the colour, so that the top, the stations, the cards and the sidebar cannot say different things ([`glance.ts`](../../packages/page/src/glance.ts)).
- When something could not be read, the page says so, and never that nothing waits.

## The page of a work

- **While it goes on**, the title is the step that runs, with its time, and the time in which the whole has run. Pause and stop are under it. Then the steps in five parts, and what has changed until now.
- **When it breaks**, the title is what does not pass, and the part where it happened is open. After two tries Claude says in its own words what does not go, and the owner can give it a hint, which goes with "Resume" ([ADR 0008](../adr/0008-an-issue-done-by-claude.md#what-did-not-go-well-twice)).
- **When it is finished**, all that there is to read comes first, and the question whether to send it to GitHub is at the bottom, with what the second reading left and whether something was not tried.
- **Under that question there is a field for a change**, in the owner's own words. Claude changes it, all that has to be done again is done again, and the owner reads what it answered and what has changed since, before all the rest. They can go back to how it was before the last request. Nothing goes to GitHub without a new yes ([ADR 0008](../adr/0008-an-issue-done-by-claude.md#a-change-that-the-person-asks-for)).
- **When it went to GitHub**, its page stays until the owner leaves it, also once the pull request has its own card. From there "Back" leads to that card.
- **How Claude solved a conflict is in its own words, from before the second reading.** When that put something right, the page says so under them, and what it was. The same is on the page before the merge.
- One place in the code puts the steps in their parts ([`run-parts.ts`](../../packages/page/src/run-parts.ts)).

## Several repositories

- A sidebar with each repository, its version, and how many things wait. "All" shows them together. Today it has no version.
- Today one issue at a time is done, for all the repositories. One that is paused, that asks, or that is ready leaves the place to another. The places at work will be shared: two to begin with ([open](./roadmap.md#open-for-the-owner)). Heavy test suites run one at a time on the computer.
- Each repository has a **profile**, read from GitHub when it is added and confirmed by the owner. No two repositories are taken to be the same. It holds:
  - what the owner confirms or changes: the base branch, the way of merging, what makes a release, and the checks that count beside those that GitHub requires;
  - what GitHub alone tells: the required checks, the approvals, whether a PR has to be up to date with the base, what the owner's account can do, and the rules that are there and that Monster Oven does not handle.
- Each value says whether it comes from GitHub, is suggested, or was chosen. Once the profile is confirmed, it says so. What GitHub does not tell is said not to be known.
- **The profile also has the checks that the repository has written for itself**, apart from those of GitHub. Monster Oven proposes them from its `package.json`, and the owner confirms once which ones run on this computer. They can be tried with a button, on a copy of the files and in a closed container ([ADR 0007](../adr/0007-a-trial-of-the-checks.md)). For now only for Node repositories with a `package-lock.json`.
- A profile that is no longer as GitHub has it is **to confirm again**. Nothing new starts in that repository and nothing is merged, until the owner reads what changed and confirms. A session at work ends the step it is doing, and the next step waits. If GitHub goes back, the notice goes away by itself. A check that GitHub requires from now on counts at once.
- The profiles stay on the computer, in one file. Taking a repository off Monster Oven deletes its profile, and changes nothing on GitHub.

## When something goes wrong

| What                                              | The program                                                                                                                                                                                                 |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A check is red                                    | Asks first whether the change caused it. If so, a session fixes it, twice at most. If not, one more run                                                                                                     |
| A task fails twice                                | Stops, keeps the reason, and asks the owner whether to plan again                                                                                                                                           |
| The issue changes once the work has begun         | Asks the owner to read the new text and say which it is. A detail is checked at the end. A change of behaviour stops the work, and the plan is seen again. Until they have read it, the PR cannot be merged |
| The Claude plan's usage limit, the network, sleep | Suspends and resumes the same session. It is not a failure. It never buys anything                                                                                                                          |
| The program or the computer stops                 | Reads its journal, looks at GitHub and at the worktree, and goes on. Work not saved is kept, never deleted                                                                                                  |
| The journal cannot be used                        | Starts nothing, and says why above the stations. What is only read is still shown. A damaged one can be set aside, and is kept                                                                              |
| The PR conflicts with the base                    | Back to Work. No check runs on a PR in conflict, so waiting would never end                                                                                                                                 |
| A check that never started                        | "Blocked", not red. Until [issue 17](https://github.com/m-bonanno/monster-oven/issues/17) builds it, the PR waits and the check is named                                                                    |
| A release fails                                   | Says so in "Your turn", with a link to run it again on GitHub, and opens "New idea" for a repair. A change whose release failed is out when a later version holds it                                        |
| A release is cancelled by a newer one             | Nothing: that is normal                                                                                                                                                                                     |
| Something breaks after a merge                    | One issue, to be triaged, however often it repeats                                                                                                                                                          |

Today a change is put on its base as it is now before its PR is opened, and Claude solves what is in conflict. One that was opened from here, and comes in conflict later, goes back to Work with a press, and the same PR is updated. A red one does not go back yet.

Today an issue that changes once the work has begun stops it, and the owner reads the new text in "to triage": the work is then begun again.

**Two sources of truth.** GitHub says what happened. A journal on the computer, written before each act, says what was meant: the size, the yeses and their commit, that a question is open and of which session, the attempts. It never holds a text: the question and its answer stay in the session, and the text of an issue that waits in "next" is in a file of its own, with its size and its place. They enter the journal with the first act that follows them. How it is made: [ADR 0005](../adr/0005-the-journal.md).

## Safety

An issue can be written by anyone, and a session reads it. So:

1. A session runs in a closed environment, where it reaches its own copy of one repository and nothing else of the computer. Without it, no session starts.
2. A session has no GitHub credential. It never pushes, approves or merges: the program does.
3. The program never runs a repository's own scripts outside that environment, its git hooks included.
4. Marking an issue fixes the text that was read. The text is the title and the description, not the comments. If it changes while the issue waits in the queue, it goes back to triage, and the page says why. Once the work has begun, a new text reaches a session only after the owner has read it and said whether it is a detail or a change of behaviour. Until then the session has only the text that was read.
5. A change to the rules of the work (`.github`, `.claude`, `CLAUDE.md`, hooks, package scripts, lockfiles) stops before it takes effect, and is shown to the owner alone.
6. The page answers only to this computer and to the devices the owner paired, never by address alone.
7. What a session writes for the public is searched for private data before it leaves the computer.
8. A lesson reaches the rules only through a PR.

## Where it comes from

A first draft was read by five reviewers, each on one subject: CI/CD, agent-toolkit, architecture, interaction, security. The claims that weigh most were checked at the source; the rest is for the trial to prove. The largest corrections: merging one at a time, the sub-issues, the closed environment, the journal, and a line of stations in place of a circle.

A page to touch, with invented data, was built with ViraUI and tried with the mouse, the keyboard and a phone's width. It is not in the repository.

On 31 December 2026 the owner compared the flow with a way of working they already use, on the same skills, and changed it. Neither the reviewers nor that page have seen the changes.
