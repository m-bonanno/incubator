# ADR 0001 — A program on the computer that starts Claude Code

- **Date**: 30 December 2026
- **Status**: accepted by the owner for the program ("la cosa più solida scegli"); how it starts Claude Code is proposed, until the trial below ends

## Context

The page has to show what the sessions do, and lead them: start one, answer its question, stop it, for several repositories, with no other app open.

## Options

1. **A page on claude.ai**, installed as an app. By its docs it can read files and run commands on the computer, and the phone opens the same page. It asks for full access again at each version, and sessions would still live in the Claude app.
2. **Drive the sessions of the Claude desktop app.** Its docs give no way for another program to write in a session or answer its question. Reading them works, through files whose format is internal and changes.
3. **A program that starts Claude Code itself.** Questions, answers, stop and resume are documented for the Agent SDK.

## Decision

**Option 3, as a desktop app**: an engine in Node, a page it serves on `127.0.0.1`, and Electron as the window.

**Electron, not Tauri.** The engine is Node in both cases, since Anthropic's SDK is. Tauri would add Rust and a Node program shipped beside it. Electron's installer, updates and tests are already proven in [Scia](https://github.com/m-bonanno/scia).

**Claude Code is the one installed on the computer, unmodified, and the person signs in with its own command.** Anthropic's [legal page](https://code.claude.com/docs/en/legal-and-compliance), read on 30 December 2026, does not let other developers offer a Claude.ai sign-in in their applications or handle its credentials, and does not prevent a person from signing in to the unmodified Claude Code with their own subscription. So:

- Monster Oven has no "Sign in with Claude" of its own. It says that Claude Code is not signed in, and opens Claude Code's own sign-in.
- It never reads, keeps or passes on a Claude credential.
- It removes `ANTHROPIC_API_KEY` from what it starts, so that a key left on the computer never brings a bill.

By Anthropic's [support article](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan), use of the SDK and of `claude -p` with a plan's sign-in draws on that plan's limits. Three repositories at once therefore use the plan faster.

## What was tried

The Agent SDK 0.3.358, from a program, in a folder of a repository: Claude Code started in 2.3 s and listed the skills of agent-toolkit and ViraUI. It answered "Not logged in". The question, the answer, the stop and the resume were not reached.

## Consequences

- The sessions Monster Oven starts are its own. Whether the Claude app lists them too is not documented.
- With the computer off nothing runs. The page can only show the last state.
- **To settle by the trial**: the SDK's own copy of Claude Code, or the one the person installed. The second is the reading of the legal page above.
- **To settle by the trial**: where a session runs. An issue written by a stranger can tell it to do harm, and Claude Code's [sandbox](https://code.claude.com/docs/en/sandboxing) does not run on native Windows and covers only its Bash commands. On Windows that points to WSL2 or a container, with Claude Code installed and signed in there.
- The page listens on `127.0.0.1` only. How the phone reaches it is a decision of its own, with its ADR.
- ViraUI is free of charge and not open source, by its [terms](https://viraui.dev/terms-conditions). It is a dependency installed from npm: none of its code is copied here.
