# Gotchas — mistakes already paid for

Read before every push. An entry is one or two sentences: the rule, and where it was paid for.

- A session's `idle` does not mean that it has finished: a session was read as `idle` in its file while the Claude app had shown it at work about a minute before (the trials of 30 December 2026).
- A transcript can pass 200 MB: read its end, never the whole file (same trials).
- The gates never run semantic-release, so a green PR that updates it proves nothing: Dependabot's update to 26 was green, and would have stopped every release, since 26 does not start on Node 24 (PR 5, 31 December 2026).
- The Agent SDK's `subtype: success` does not mean success: a sign-out, a missing model and no network all came with it. Read `is_error` (issue 9, 31 December 2026).
- Claude Code does not refuse an unknown `/command`: the model improvises the work and the run ends well. Look for the command in `supportedCommands()` before sending it: the `init` message, which lists it too, comes only after the first message (same trial).
- Git Bash rewrites an argument that begins with `/` into a Windows path, so `/a-skill` given to a script on the command line arrives as another text (same trial).
- A WSL2 distribution is not a closed environment: even with automount and interop off in `wsl.conf`, a client speaking 9p over `AF_VSOCK` still reads `C:\` from the host file server, and `root` mounts `C:` by hand. Use a `wslc` container, where no Windows drive is there unless bind-mounted (issue 10, 31 December 2026).
- A `wslc` CLI session turns host loopback on by default (`host.wslc.internal`), so a container reaches a server on Windows' `127.0.0.1` with no setup. Close it with `hostLoopback: none`, or the WSLC SDK, per session (same trial).
- An in-app terminal tab running `wslc exec -i`/`-it` does not forward the keyboard to the container, so an interactive sign-in there exits at once. Feed the login code through a pipe (`Get-Clipboard | wslc exec -i box bash -c 'cat >> /tmp/code'`) into a waiting `claude auth login`, so Claude never sees the code (same trial).
- An empty `env` given to Electron's `utilityProcess.fork` hands the process the app's whole environment, keys and tokens included: always give it one variable at least (issue 11, 31 December 2026).
- Playwright adds `--no-sandbox` to Electron on Linux unless `chromiumSandbox: true` is passed, so a green test can have run without the sandbox (same issue).
- Playwright's `reducedMotion` does not reach an SVG inside an `<img>`: it moves in the test even where the browser would keep it still. Start Chromium with `--force-prefers-reduced-motion` to test it (issue 45, 31 December 2026).
- A window is never larger than its screen, and the screen of GitHub's Windows computer is small: a test of the page that rests on the window's first size passes here and fails there. Give the page its size with `pageOf` (issue 59, 31 December 2026).
- On a ViraUI menu that is still opening, Playwright's click fails, scrolls and tries again, and the scroll closes the menu: turn the movement off with `reducedMotion` (same issue).
- Playwright waits 30 seconds, but `expect.poll` gives up after one second by itself: too little for what comes from the engine or the disk, and a green run here turned red on GitHub's Windows computer. The tests of the app have ten, in `vitest.config.ts` (issues 52 and 32, 1 January 2027).
- `wslc` started with an inherited output, from Git Bash, can lose what it says and never end: give it pipes, as the engine does (issue 14, 1 January 2027).
- A container's first program goes on before what it has put in the background is ready: the first session found its only way to Claude still closed. Wait until the port is listened on (same issue).
- A ViraUI `Select` with no `items` shows the value that was chosen, not its words: an internal number was on the page, and only a picture told. Give it `items` (issue 32, 1 January 2027).
- The kinds of act are given before the journal starts, and what they ask must be read before it too: an idea that was not loaded yet looked like one no longer wanted, and its issue was never made (same issue).
- ViraUI's `Radio` needs Base UI's `Field.Root` around its group, and Base UI says so only when the page is drawn: the types and the lint were green (issue 69, 1 January 2027).
- A test that starts processes takes half a second here and over five on a busy computer of GitHub, where the same file had been green: Vitest's five seconds are not for it. Start them with `fixtures/child.ts`, which brings its own limit. What follows a real write is the same: wait for it with `fixtures/wait-for.ts`, never for a fixed time, nor for the one second of `vi.waitFor`. To see which tests do, make each write of `whole-file.ts` 300 ms late (issue 69, 1 January 2027).
- What a check prints is made by code that is not to be trusted: a pattern with two unbounded parts (`[^\n]*\r`) took five seconds on one long line, with the whole engine waiting. Cut it by lines first, and test it with a line of a megabyte (issue 72, 1 January 2027).
- A window that changes its size closes an open menu of ViraUI: in a test of the app, open the menu after `setViewportSize` has settled, or before it (same issue).
