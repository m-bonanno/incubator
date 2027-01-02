# Review flow

## Before the code

An issue whose change is more than small gets a plan phase, on the skills of [agent-toolkit](../../.claude/skills/README.md):

```text
issue → requirements, hardened → plan, hardened → tasks, grouped by PR → one task per session → review → PR
```

1. `/refine-ticket <N>` writes what is wanted. 2. `/harden-artifact` has a fresh reader check it. 3. `/create-implementation-plan` writes how, test first. 4. `/split-plan-tasks` groups the work by PR. 5. `/execute-plan-tasks` builds, one task per session.

In the requirements, each part of a requirement, and each tentative answer that changes what is built, has an acceptance criterion that fails when it is broken.

A test that something is absent first proves that it read something: otherwise it passes when the reading fails.

The skills that only a person can start are asked of the owner by their command, never imitated. Their files live in `.claude/plans/<N>-<slug>/`, which git ignores: they can hold a private link.

## Before the pull request

- `npm run gates`: format, lint, types, tests with coverage, then the works whose program is killed at each of their steps (`npm run test:killed`), then the tests of the real app, which open windows by themselves. It stops at the first that fails. For each test of the app that fails, `test-failures/` holds a picture of the window, what its page logged, and when the app asked `gh` and `wslc` for each thing and had it, until the next run. In CI they are downloaded from the run, under "Artifacts". There, on Windows, the gates run in six parts at the same time: `npm run checks`, two halves of `npm run test:killed`, two halves of the tests of the app, and `npm run test:installer`. "Gates (Windows)" is green only when every part is. A part that still runs after 15 minutes is ended, and what still ran is named in the log.
- A test of the app presses with `pressWhereDrawn` (`packages/shell/e2e/press.ts`) where a menu or a panel opens. `journey.e2e.test.ts` goes the whole way of a person: a new step of the product adds its own there.
- [`/verify`](../../.claude/skills/verify/SKILL.md), when a person can see the change, or it can lose their work: the session tries the real app as a person does, and tries to break it. Not for a change of words in a document. What was done, seen and not tried goes in the PR.
- The tests of the app and `npm run drive`, which `/verify` uses, wait for each other by themselves, whatever the checkout: one real app at a time on a computer.
- `npm run test:github`, when a change touches how GitHub is read: the same app with the real `gh` and your sign-in, reads only. It is not in the gates, since it rests on a sign-in and on settings that change on GitHub. Report its run in the PR.
- `npm run test:installer`, on Windows, when a change touches the installer, or what the app reads from its own folder. It makes two installers under a made-up name, installs, opens, updates and removes them, in about two minutes. It is not in the gates of a computer, and CI runs it at each PR.
- `npm run test:container`, when a change touches the container of a session: the real one of Windows, with nobody signed in and no use of a Claude plan. It is not in the gates: GitHub's Windows has a `wslc` too, but stood still with it, and kept no log ([issue 105](https://github.com/m-bonanno/monster-oven/issues/105)). Report its run in the PR.
- `/code-review` on the branch. A bug, a security hole, a broken rule or a claim that is not true is fixed before the PR is opened.

This is how this repository is reviewed today, by hand. [The flow](../product/flow.md) that Monster Oven will lead has `self-review` in its place.

## Merging

| Merge                        | When                            | How              |
| ---------------------------- | ------------------------------- | ---------------- |
| A work branch into `develop` | CI green and the owner approves | **squash**       |
| `develop` into `main`        | CI green, on the owner's word   | **merge commit** |
| `main` back into `develop`   | after it                        | **merge commit** |

A session never approves a PR. From a fork, nothing runs on the owner's computer: CI runs it, once the owner lets it.
