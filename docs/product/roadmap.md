# Roadmap

Key: ⬜ to do · 🟡 begun · ✅ done and seen working.

The owner chose one delivery with everything in it ([decision 19](./decisions.md)). These are the steps of the work, not releases promised.

## 0. What is uncertain, tried first

| State | What                                                                                                     |
| ----- | -------------------------------------------------------------------------------------------------------- |
| ✅    | Read the state and the steps of the sessions from a program: three sessions in 0.1 s                     |
| ✅    | Read a repository's issues and pull requests through `gh`: 0.8 s                                         |
| 🟡    | Start Claude Code from a program. It starts and loads the skills; it was not signed in, so no answer yet |
| ⬜    | Get a session's question in the program, send the answer back, stop the session, resume it               |
| ⬜    | Send a skill's command from the program, for those that only a person can start                          |
| ⬜    | Keep a session in a closed environment on Windows, signed in, with one repository and no credential      |
| ⬜    | See the page from the phone, away from home, at no cost                                                  |

## 1. The engine

The rules it follows: [the flow](./flow.md).

- ⬜ Add a repository, and check that it has what the flow needs
- ⬜ Start, stop and resume a session in a worktree of its own
- ⬜ An idea becomes one or more issues, through an interview ([issue 32](https://github.com/m-bonanno/monster-oven/issues/32))
- ⬜ A queue that takes the next marked issue
- ⬜ Questions and answers
- ⬜ A journal, so that nothing is lost when the program or the computer stops
- ⬜ Merge what the owner approved, one or several
- ⬜ An issue for what breaks after a merge

## 2. The page

- 🟡 The bar: steps and checks (`packages/core`, `progressOf`)
- ⬜ The factory, still when nothing runs, with the cards that can be moved
- ⬜ One session up close
- ⬜ What waits for the owner
- ⬜ The first opening: Claude Code, then GitHub

## 3. One flow for every repository

- ⬜ The rules every repository shares, kept in one place and brought to each

## 4. For others

- ⬜ An installer, and a first opening that a person who does not know the project gets through alone
- ⬜ The page's words in English too: they are Italian for the owner
- ⬜ A page that presents it, once there is something to show

## Open for the owner

- **Whether the owner reads the drafts of the issues** that come out of an idea, before they are created on GitHub. Recommended: yes.
- **Which model for the steps that [decision 24](./decisions.md) does not name**: the interview, the hardening, the split into tasks, trying the change, the review, the PR's text. Recommended: Sonnet to try the change and to write the PR's text, Opus for the others.
- **Who answers what `self-review` finds.** The skill asks the author about each finding, unless it is told `autoaccept`. Recommended: `autoaccept`, which still asks before a fix that would reshape the change.
- **Whether a PR can be merged while its issue has a new text that the owner has not read.** Recommended: no.
- **How many sessions at once.** The owner named three repositories together. On their computer, more than two sessions that run test suites together made the suites fail from the load. Leaning on each repository's CI for the heavy suites may lift that: to be measured.
- **How the phone reaches the page**: a private network app, free for one person, is the likely way. Not tried.
- **How a repository receives the shared rules**: copied in by a pull request, or read from here.
