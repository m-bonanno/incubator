# Roadmap

Key: ⬜ to do · 🟡 begun · ✅ done and seen working.

The owner chose one delivery with everything in it ([decision 19](./decisions.md)). These are the steps of the work, not releases promised.

## 0. What is uncertain, tried first

| State | What                                                                                                                                                                                |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ✅    | Read the state and the steps of the sessions from a program: three sessions in 0.1 s                                                                                                |
| ✅    | Read a repository's issues and pull requests through `gh`: 0.8 s                                                                                                                    |
| ✅    | Start the installed Claude Code from a program, signed in by the person, with the model of each step                                                                                |
| ✅    | Get a session's question in the program, send the answer back, stop the session, resume it                                                                                          |
| ✅    | Send a skill's command from the program, for those that only a person can start: four begun, none run to its end                                                                    |
| 🟡    | Tell success, an error, a sign-out and the plan's usage limit apart. The limit was not seen, only its types                                                                         |
| ✅    | Keep a session in a closed environment on Windows: a `wslc` container, signed in, one repository, no GitHub credential ([ADR 0002](../adr/0002-a-closed-environment-on-windows.md)) |
| ⬜    | See the page from the phone, away from home, at no cost                                                                                                                             |

## 1. The engine

The rules it follows: [the flow](./flow.md).

- 🟡 Add a repository, and check that it has what the flow needs. Today: it is added with a profile that the owner confirms. Its open issues and PRs are read about every minute. Its rules are read again within five minutes, and when they have changed the owner is asked to confirm them again ([issue 12](https://github.com/m-bonanno/monster-oven/issues/12)). What the flow needs is not checked yet ([issue 22](https://github.com/m-bonanno/monster-oven/issues/22))
- 🟡 Start, stop and resume a session in a worktree of its own. Today: a session starts, stops and is taken up again in a closed container of its own, where it can only read its repository ([ADR 0006](../adr/0006-a-session-in-its-container.md)). The interview of an idea is the first to use it. A whole turn with Claude in there was not seen yet: it needs the owner's sign-in
- 🟡 An idea becomes one or more issues, through an interview ([issue 32](https://github.com/m-bonanno/monster-oven/issues/32)). Today: it is all there, and was tried in two halves. It is done when the owner has gone from an idea to its issues
- 🟡 The first whole run: one small issue up to an open PR, started by a button ([issue 70](https://github.com/m-bonanno/monster-oven/issues/70)), in four parts. Today: the first, a repository's own checks tried from the app, in a closed container ([issue 72](https://github.com/m-bonanno/monster-oven/issues/72), [ADR 0007](../adr/0007-a-trial-of-the-checks.md)), the second, in which Claude writes the test and the change of a short issue, and the program sees the checks ([issue 79](https://github.com/m-bonanno/monster-oven/issues/79), [ADR 0008](../adr/0008-an-issue-done-by-claude.md)), and the third, in which another session reviews the change and one writes the text of its PR ([issue 85](https://github.com/m-bonanno/monster-oven/issues/85)). The fourth opens it with a press ([issue 86](https://github.com/m-bonanno/monster-oven/issues/86), [ADR 0010](../adr/0010-a-change-goes-to-github.md)), tried on the real GitHub with a made-up change. A whole turn in the container needs the owner's sign-in
- 🟡 A queue that takes the next marked issue. Today: the owner reads an issue in the app and puts it in "next", with its size and its place. The order and the text that was read are kept. A short one starts with its button, from there or from the page where it is read, and nothing starts by itself ([issue 69](https://github.com/m-bonanno/monster-oven/issues/69)). After it comes the first whole run, then the rest of [issue 14](https://github.com/m-bonanno/monster-oven/issues/14) and [issue 15](https://github.com/m-bonanno/monster-oven/issues/15)
- 🟡 Questions and answers. Today: those of an idea and of an issue at work are answered in the page
- 🟡 A journal, so that nothing is lost when the program or the computer stops: the app starts with it, and says so when it cannot be used. Its acts are the start and the stop of a session, a new issue, a change that goes to GitHub, and a merge ([ADR 0005](../adr/0005-the-journal.md))
- 🟡 Merge what the owner approved, one or several. Today: a green PR is read in the app and merged with a press, one at a time, and the app follows its release ([issue 92](https://github.com/m-bonanno/monster-oven/issues/92), [ADR 0005](../adr/0005-the-journal.md#a-merge))
- ⬜ An issue for what breaks after a merge

## 2. The page

- ✅ The app that opens: one command, the engine, the page and the window ([ADR 0003](../adr/0003-the-engine-the-page-and-the-window.md))
- 🟡 The bar: steps and checks (`packages/core`, `progressOf`)
- 🟡 The factory, still when nothing runs, with the cards that can be moved, from their menu first and by dragging after ([issue 57](https://github.com/m-bonanno/monster-oven/issues/57)). Today: it looks as it was drawn, with a sidebar, the six stations and the lines between them ([issue 59](https://github.com/m-bonanno/monster-oven/issues/59)). The open issues and PRs are real cards, and those of the issues have a menu that puts them in "next" and in order. The issue that Claude does is a card in Work, with the step that is happening. Preparation is not built yet
- ⬜ One session up close
- ⬜ What waits for the owner
- ⬜ "Il tuo account": the sign-ins, the settings and the true numbers in one place ([issue 44](https://github.com/m-bonanno/monster-oven/issues/44))
- ⬜ The first opening: Claude Code, then GitHub

## 3. One flow for every repository

- ⬜ The rules every repository shares, kept in one place and brought to each

## 4. For others

- 🟡 An installer, and the update from the app ([issue 25](https://github.com/m-bonanno/monster-oven/issues/25), [ADR 0011](../adr/0011-an-installer-for-windows.md)). Today: each one makes the installer for Windows on their own computer. None is published, and the app does not update itself yet
- ⬜ A first opening that a person who does not know the project gets through alone
- ✅ The app in English and Italian, starting in English ([issue 58](https://github.com/m-bonanno/monster-oven/issues/58))
- ⬜ A page that presents it, once there is something to show

## Open for the owner

- **How many sessions at once.** The owner named three repositories together. On their computer, more than two sessions that run test suites together made the suites fail from the load. Leaning on each repository's CI for the heavy suites may lift that: to be measured.
- **How the phone reaches the page**: a private network app, free for one person, is the likely way. Not tried.
- **Whether it can be given to others as it is**, each with their own Claude plan: Anthropic's page can be read both ways ([ADR 0001](../adr/0001-a-program-on-the-computer.md#consequences)). To be asked of Anthropic before section 4.
- **Whether the owner can say "it is not private" of what a session at work writes for the public**, as they can for an idea ([decision 52](./decisions.md)). To be settled in [issue 16](https://github.com/m-bonanno/monster-oven/issues/16), before a session's work is published.
- **How a repository receives the shared rules**: copied in by a pull request, or read from here.
- **Whether the code of a repository may run beside the sign-in to Claude**, as it does when Claude runs the tests itself ([ADR 0008](../adr/0008-an-issue-done-by-claude.md#consequences)).
