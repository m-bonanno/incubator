# ADR 0003 — The engine, the page and the window

- **Date**: 31 December 2026
- **Status**: accepted by the owner with the plan of [issue 11](https://github.com/m-bonanno/monster-oven/issues/11) ("Sì, parti con la 11")

## Context

[ADR 0001](./0001-a-program-on-the-computer.md) chose a desktop app: an engine in Node, a page on `127.0.0.1`, Electron as the window. This is how the three are made, and who may command the engine.

## Decision

### The processes

| Process        | What it is                                                                                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The window's   | Electron's main process, `packages/shell`. It opens one window, and starts and stops the engine                                                               |
| Chromium's own | The page, in Chromium's sandbox, and what Chromium needs to draw it and to use the network                                                                    |
| The engine     | `packages/engine`, in a [utility process](https://www.electronjs.org/docs/latest/api/utility-process) of Electron. It serves the page, the state and the stop |

**A utility process, not `child_process`.** It ends by itself when the window's process is killed. It gets only the variables it is given, while on Windows `child_process.fork` adds the person's name, folders and `PATH` to any list. One trap: given an empty list, Electron hands it the whole environment, so the list is never empty.

**What the engine gets of the environment** (the list has grown since: [ADR 0004](./0004-github-through-gh.md)): `MONSTER_OVEN_PAGE`, the folder of the page, and on Windows `SystemRoot`, without which Electron's network code logs an error. On Linux Chromium adds `DBUS_SESSION_BUS_ADDRESS` by itself, with the fixed text `disabled:`, so nothing of the person's reaches the engine through it. The owner chose to keep it and write it down. This engine is therefore not given `ANTHROPIC_API_KEY`. Whether the program may remove it from the Claude Code it will start is still the question of ADR 0001.

### The port and the secret

- The engine listens on `127.0.0.1` only, on a port that the system picks at each start, so nothing can already hold it.
- Each start makes a new secret of 32 random bytes. A request that reads the state or stops the engine needs the exact Host, no other Origin, and the secret. Whatever is wrong, the answer is the same, and empty.
- **The window adds the secret to the page's requests**, and the page never holds it. The engine gives it to the window on the channel between the two processes: it is in no argument, variable, file, address or log.
- A page's file needs the right Host only: it holds nothing private.
- The window stops the engine with the same guarded request. One that does not end in 5 seconds is ended by force. It ends only after the files that it is saving are whole, so that no half of one stays beside them.

**No web framework**: there are a few guarded routes ([ADR 0004](./0004-github-through-gh.md) adds the first after the state and the stop) and a page's files, read once at the start, so an address never reaches the disk.

### The window

It opens only the app's page: every other address and every new window is refused, and the page has no Node. [ADR 0004](./0004-github-through-gh.md) decides one way out, for `https://` addresses, in the person's own browser. When the engine did not start or has stopped, the window shows a page from the disk that says so, with a button. The engine never starts again by itself.

**The window has its own icon**, since [issue 74](https://github.com/m-bonanno/monster-oven/issues/74): without one, Windows shows that of the program that runs, which is Electron. The app's id of Windows is not set: the taskbar, which groups the windows by the path of their program, already shows the window's icon.

**The window keeps the language**, since [issue 58](https://github.com/m-bonanno/monster-oven/issues/58): in `settings.json`, in the app's data folder. The page cannot keep it, because its address changes at each start, and with it what a browser remembers. The engine does not either, because the page that says that it has stopped has to speak the same language. It reads that file before each turn of Claude, which speaks to the person in the same one ([issue 127](https://github.com/m-bonanno/monster-oven/issues/127)). The page can ask the window for three things only: to start the engine, which language is chosen, and to change it. The window refuses what is not one of its languages. The words are the page's, in `packages/page/src/languages/`: one file for each language, and the types refuse one with a word missing.

**One app for each data folder, and an app that waits for it**, since [issue 100](https://github.com/m-bonanno/monster-oven/issues/100). On Windows a program that has ended can hold its folder for minutes more: it was seen waiting for the processor, for up to 168 seconds on a computer at work. Electron says the same of it as of an app that is open. So the second app writes a file, `question`, in the folder, and an open app removes it: then the second one ends, and the window of the first comes to the front. With no answer it asks again, and opens once the folder is free: each question lasts 5 seconds, in which Electron itself tries again. After about 10 seconds a message says so, and what to do. The words of that message are the window's own, in `still-closing.ts`, since there is no page yet.

**The sandbox is never off.** The app refuses to run with `--no-sandbox`. Ubuntu 24.04 and later let only programs with an AppArmor profile make the namespaces that the sandbox needs, so an Electron run from `node_modules` does not start there. The README gives [`scripts/ubuntu-sandbox.sh`](../../scripts/ubuntu-sandbox.sh), which gives a profile to this checkout's Electron only. CI runs the same script, and never lifts the restriction for the whole machine.

### The new kinds of dependency

| What                                 | Why                                                                                                            |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| Electron                             | The window (ADR 0001). Its program is downloaded the first time it is asked for, not by `npm ci`               |
| React, ViraUI and its font, Geist    | The page ([decision 5](../product/decisions.md)). ViraUI is free of charge and not open source                 |
| Vite                                 | Builds the page. The engine and the window are not built: Node 24, and Electron's own, run TypeScript directly |
| Playwright, without its own browsers | The tests drive the real app                                                                                   |

## Consequences

- A page of the engine opened in an ordinary browser says that the state cannot be read: it has no secret. That is by design. The phone will need a way of its own ([issue 24](https://github.com/m-bonanno/monster-oven/issues/24)).
- What the engine will need later, such as `PATH` to find a program, is added to its list by name.
- `npm run gates` opens real windows, for half a minute to two minutes on the computer it was made on. In CI, Linux gives them a virtual screen and a window manager.
- Closing the window ends everything. That was asked again for the sessions, and holds for them too ([ADR 0006](./0006-a-session-in-its-container.md), decision 137).
- After a kill, Electron on Windows was seen to tell that the engine had ended up to 5.5 seconds later. So the app waits 10 seconds at most, then closes anyway.
