# Monster Oven — Claude Code guidelines

**Monster Oven** is a program on the owner's computer that shows and leads the Claude Code sessions at work on several repositories. What it is: [`docs/product/vision.md`](./docs/product/vision.md). What the owner decided: [`docs/product/decisions.md`](./docs/product/decisions.md).

| Piece  | Path              | Stack                                                                                                                            |
| ------ | ----------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Domain | `packages/core`   | Pure TypeScript: what a session, a change and the queue are, and what follows. No IO                                             |
| Engine | `packages/engine` | Node, no framework: serves the page, the state and the stop on `127.0.0.1`, to whoever has the secret. Reads GitHub through `gh` |
| Page   | `packages/page`   | React and ViraUI, built by Vite                                                                                                  |
| Shell  | `packages/shell`  | Electron: the window, and the engine's process. `e2e/` holds the tests of the real app                                           |

`npm start` builds the page and opens the app. How the pieces hold together: [ADR 0003](./docs/adr/0003-the-engine-the-page-and-the-window.md). How GitHub is read: [ADR 0004](./docs/adr/0004-github-through-gh.md).

## Principles

- **Only true numbers.** What cannot be known is said to be unknown, or left out. No made-up progress, no animation of work that is not happening.
- **Nothing personal in the repository**, which is public: no session title, path, name, token or transcript, in code, tests, docs, issues and PRs. Test data is made up.
- **The transcripts are private.** The program reads names of tools, times, states and counts. It never copies, logs or sends what was said.
- **Claude Code is used as Anthropic publishes it.** The person signs in with Claude Code's own command. Monster Oven never offers a Claude sign-in of its own, and never reads, keeps or passes on a Claude credential ([ADR 0001](./docs/adr/0001-a-program-on-the-computer.md)).
- **A command is one of a fixed list.** Text from a page, an issue or a session is never run as a command.
- **The owner approves every merge.** One press may approve several.
- **The interface is ViraUI's, used as it proposes** ([viraui.dev](https://viraui.dev)): its parts, its props, its theme, its look never overridden. Made here, with the colours of its theme: the diamond of the gate, the lines between the boxes, and the movement of the cards.
- **Free.** Nothing may cost more than the Claude plan the person already has. The code here is open source.
- **KISS, YAGNI.** A second real case justifies an abstraction, not a forecast.
- **Few comments**: only a _why_ the code cannot say.

## Tests

**The failing test first, then the least code that passes, then the clean-up.** Unit tests sit beside the code, `*.test.ts`. What opens a socket, reads a session or starts a process is also proven against the real thing: a green suite does not prove that a runtime works.

## Workflow

- `main` ← `develop` ← `<type>/<issue>-<description>`. Never commit or push to `main` or `develop`: [`git-flow.md`](./docs/development/git-flow.md).
- Conventional commits, lower-case subject, on commits and PR titles. `Closes #N` in every PR's body.
- The plan phase and the reviews use the skills of agent-toolkit. Read [`review-flow.md`](./docs/development/review-flow.md) before either.
- semantic-release owns the version: [`release-flow.md`](./docs/development/release-flow.md).
- **No AI attribution** in a commit, a PR, the code or the docs.
- Everything is written in **English**, but the words of the owner that are quoted, and the page's own words, which are in Italian. **Names of files, code and what a script prints are always in English**, in private folders too.

## Always

1. Say the branch's name, with its issue, before starting.
2. `npm run gates` and `/code-review` before opening a PR.
3. Never settle a decision that is the owner's: ask it, with a recommended answer, then log it in [`decisions.md`](./docs/product/decisions.md) in their words.
4. Update the docs in the same PR. A new process, port or kind of dependency is a new ADR.
5. Report what failed, what was skipped and what was not verified.
6. Leave a lesson: one line in the PR's body. When it would save a later mistake, also in [`.claude/gotchas.md`](./.claude/gotchas.md).
