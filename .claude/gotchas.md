# Gotchas — mistakes already paid for

Read before every push. An entry is one or two sentences: the rule, and where it was paid for.

- A session's `idle` does not mean that it has finished: a session was read as `idle` in its file while the Claude app had shown it at work about a minute before (the trials of 30 December 2026).
- A transcript can pass 200 MB: read its end, never the whole file (same trials).
- The gates never run semantic-release, so a green PR that updates it proves nothing: Dependabot's update to 26 was green, and would have stopped every release, since 26 does not start on Node 24 (PR 5, 31 December 2026).
- The Agent SDK's `subtype: success` does not mean success: a sign-out, a missing model and no network all came with it. Read `is_error` (issue 9, 31 December 2026).
- Claude Code does not refuse an unknown `/command`: the model improvises the work and the run ends well. Look for the command in `supportedCommands()` before sending it: the `init` message, which lists it too, comes only after the first message (same trial).
- Git Bash rewrites an argument that begins with `/` into a Windows path, so `/a-skill` given to a script on the command line arrives as another text (same trial).
- An empty `env` given to Electron's `utilityProcess.fork` hands the process the app's whole environment, keys and tokens included: always give it one variable at least (issue 11, 31 December 2026).
- Playwright adds `--no-sandbox` to Electron on Linux unless `chromiumSandbox: true` is passed, so a green test can have run without the sandbox (same issue).
