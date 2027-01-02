# ADR 0001 — A program on the computer that starts Claude Code

- **Date**: 30 December 2026
- **Status**: accepted by the owner. The program on 30 December 2026 ("la cosa più solida scegli"); how it starts Claude Code, after the trial of 31 December 2026 below. Where a session runs: [ADR 0002](./0002-a-closed-environment-on-windows.md)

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

On 31 December 2026, on Windows 11, with the Agent SDK 0.3.358 and Claude Code 2.1.358, installed and signed in by the owner with its own command. A throwaway program, in a throwaway repository, with every `CLAUDE*`, `ANTHROPIC*` and `MCP_*` variable removed. No credential was opened.

**A session can be led.** A question reached the program with its options, and the answer went back. The program stopped the session while it was writing, and the same session went on. Closed, and resumed by its id in a new process, it still knew the answer.

**The installed Claude Code does the same as the SDK's copy**, through `pathToClaudeCodeExecutable`. Windows' list of processes gave the path of the one that ran: the version cannot tell them apart, because at these versions the two files are identical, byte for byte. The SDK also runs installed without its copy (`npm install --omit=optional`), which is 329 MB.

**A skill that only a person can start runs when the program sends its command** as the person's message, `/harden-artifact <file>`. So it was for `harden-artifact`, `split-plan-tasks`, `execute-plan-tasks` and `self-review`: the session's record holds the whole text of each `SKILL.md`, and each took the first steps it asks for. They were stopped there, on Haiku, so none was seen to its end. The fresh reviewer that `harden-artifact` and `self-review` rest on was asked for by both, and refused by the trial: it was not seen at work. Asked to start such a skill by itself, the model is refused.

**The program chooses the model.** Haiku 5.5, Sonnet 5.6 and Opus 5.6 each answered when asked for, and each reply names its model. The totals of a run also list Haiku when another model was asked for: they do not say who answered.

**How a run ends**, as the program sees it:

| What                        | What tells it                                                                                                                                                                       |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Success                     | A result with `is_error: false` and `terminal_reason: completed`                                                                                                                    |
| Stopped by the program      | `error_during_execution`, with `terminal_reason: aborted_streaming`. By the types, `aborted_tools` while a tool runs: not seen                                                      |
| Signed out                  | `authentication_failed` on the message. `claude auth status` also tells it with no session: it exits with 1                                                                         |
| A model that does not exist | `model_not_found` on the message                                                                                                                                                    |
| No network                  | `api_retry` events, then `server_error` on the message. Tried with a proxy whose port was closed, not with a network that hangs                                                     |
| Too many turns              | `error_max_turns`                                                                                                                                                                   |
| No such session to resume   | `startup_failure_reason: resume_target_not_found`                                                                                                                                   |
| Its process is ended        | No result: the SDK throws                                                                                                                                                           |
| The plan's usage limit      | **Not seen.** By the SDK's types: a `rate_limit_event` with `status: rejected` and the time it resets, and `rate_limit` on the message. Seen: the same event with `status: allowed` |

A sign-out, a missing model and no network all end with `subtype: success` and `is_error: true`.

## Consequences

- The sessions Monster Oven starts are its own. Whether the Claude app lists them too is not documented.
- With the computer off nothing runs. The page can only show the last state.
- The engine starts the Claude Code the person installed, and the SDK's copy is not shipped. The person's copy can be updated apart from the SDK: two different versions together were not tried.
- The engine reads `is_error` and `terminal_reason`, never `subtype` alone.
- Before it sends a skill's command, the engine looks for it in the SDK's `supportedCommands()`, which listed the four with no message sent. The `slash_commands` of the `init` message come only after the first message. Claude Code does not refuse an unknown command: the model takes it as a request, and works on it without the skill.
- The skills are the person's, so their Claude Code settings are loaded with them. The engine sets the permission mode of each session itself.
- **To settle before it is given to others**: what Anthropic allows. The same legal page, read again on 31 December 2026, says that developers who use the Agent SDK should use an API key, and may not route requests through a plan's credentials on behalf of their users. It also lets a product run the unmodified Claude Code with each person's own sign-in, under its Commercial Terms, if no way of signing in is removed, an API key included. Which of the two Monster Oven falls under, and whether it may remove `ANTHROPIC_API_KEY`, is a question for Anthropic.
- **Where a session runs**, settled by the trial of [issue 10](https://github.com/m-bonanno/monster-oven/issues/10): a **`wslc` container** ([ADR 0002](./0002-a-closed-environment-on-windows.md)). A WSL2 distribution was tried too and rejected: it is not a security boundary from the Windows user, so it reaches the computer's files. Claude Code is installed and signed in inside the container, in a volume of its own.
- The page listens on `127.0.0.1` only. How the phone reaches it is a decision of its own, with its ADR.
- ViraUI is free of charge and not open source, by its [terms](https://viraui.dev/terms-conditions). It is a dependency installed from npm: none of its code is copied here.
