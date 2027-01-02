# ADR 0011 — An installer for Windows

- **Date**: 2 January 2027
- **Status**: proposed with the first PR of [issue 25](https://github.com/m-bonanno/monster-oven/issues/25). The owner asked for the installer first ("Sì, prima l'exe"), with an update from the app ("Un auto update tipo scia lo implementiamo?")

## Context

The app was opened only with `npm start`, from a folder of the repository. To open it alone it has to be a program of Windows. `npm start` gives it things that a package does not: Node that runs TypeScript, the page that was just built, and the files of the container on the disk.

## Decision

**[electron-builder](https://www.electron.build) 26 makes an NSIS installer**, for one person and with no administrator rights: `npm run installer`, on Windows. It is a dependency of development only. Squirrel, the usual one of Electron Forge, has an update of its own way. MSIX wants a signature, or Microsoft's shop.

### What is in it

[`make-installer.mjs`](../../scripts/make-installer.mjs) gathers it in a temporary folder:

| What                       | How                                                                                                                                                                                                |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The window and the engine  | Bundled in JavaScript by Vite. Node refuses TypeScript in `node_modules`, where the packages of this repository would be                                                                           |
| The page and the icons     | Copied                                                                                                                                                                                             |
| The files of the container | Copied as they are, without their tests: their sum is the version of the closed environment, so a package alone never asks to prepare it again                                                     |
| Electron                   | The one of `node_modules`, with which the tests run                                                                                                                                                |
| Claude Code, the Agent SDK | **Not in it.** They are downloaded from npm when the closed environment is prepared, on the person's computer                                                                                      |
| The version                | From the last release: `1.0.0-beta.18.3` is three commits after `1.0.0-beta.18`, and comes before `1.0.0-beta.19`. The sidebar shows it. Started with `npm start` the app has none, and shows none |

**Each folder has the same place around the code as in the repository**, so the code finds them in the same way. **There is no `asar` archive**: `wslc`, another program, reads the files of the container from the disk.

### What the person has already

**The installed app opens the same data as `npm start`.** The folder is `%APPDATA%\Monster Oven`, from the `productName` of the shell. The volumes of the works have a mark of that folder's path in their names ([ADR 0006](./0006-a-session-in-its-container.md)). So that name never changes: a test holds it. The sign-in to Claude is one for the computer. The two apps are never open together on one folder ([ADR 0003](./0003-the-engine-the-page-and-the-window.md)). When the app is removed, its data, its containers and the sign-in stay.

### What is changed of electron-builder's installer

[`installer.nsh`](../../packages/shell/installer/installer.nsh):

- **It never closes an app that is open.** Its own way ends it after about a second, with the work of Claude. Here the installer and the removal wait five seconds, for an app that was just closed, then ask the person to close it. Windows can hold a closed one for minutes on a busy computer (seen here too), and the message says so. With nobody to ask (`/S`) they give up, and change nothing. An app is open when Windows lets nobody write on its program.
- **It leaves no copy of itself.** It kept one for its own updater, as large as the installer, also after the app was removed.

### What it is not

- **Not published**, neither on a release nor as a file of a workflow: this repository is public, and anybody could download it. That waits for the owner, and for what Anthropic says ([ADR 0001](./0001-a-program-on-the-computer.md#consequences)). Each person who wants it makes it on their own computer.
- **Not signed.** A signature costs money. Microsoft's own service is for individuals of the USA and Canada only ([its page](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options)). Without one, Windows warns about a file that was downloaded. With Smart App Control on, it blocks [what it does not know](https://learn.microsoft.com/en-us/windows/apps/develop/smart-app-control/overview), also when it was made here.

## What was tried

`npm run test:installer`, on Windows 11 and in CI at each PR, under a made-up name and in a folder with a space, an apostrophe and an accent. It installs a version, opens it, installs the next one and opens it on the same data, then removes it. The data stays, and nothing else. An installer and a removal that come while the app is open change nothing, and the app goes on. The files of the container are the same to the byte.

**Not tried:** an installer that came from the network, and a computer with Smart App Control on.

## Consequences

- To update, for now: close the app, `npm run installer` on the new code, open the installer. The update from the app comes with the next parts of issue 25.
- **The installer is opened from Windows' own Explorer.** A program that lives in a closed package of Windows, as the Claude app does, can have a private copy of the folders of the programs and of the data: an app installed from a session there would be seen by it alone.
- The installer is about 100 MB, and the app about three times that: almost all of it is Electron.
- What is in `packages/shell/src` has to be found again once it is bundled: a new file that is read from the disk is added to `make-installer.mjs`, and the test opens the real thing.
- Before it is published, the licences of what is bundled have to be in it.
