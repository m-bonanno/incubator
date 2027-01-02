<img src="./docs/brand/logo.svg" alt="" width="112">

# Monster Oven

**An issue goes in. A monster comes out.**

One page on your own computer to see and lead the Claude Code sessions that work on your repositories, drawn as a software factory: a queue of issues, sessions at work, a gate where you decide, what was shipped, and the lessons learned.

> **What runs today**: the app opens, you add your GitHub repositories to it and confirm how each one works. One page, drawn as the flow, shows one repository or all together: the open issues, and the open pull requests, those that are red or in conflict first. When the rules of a repository change on GitHub, it shows what changed and asks you to confirm them again. You read an issue in the app, and start it from there or put it in "next", at the place you choose, and the order is kept. The stations of the flow after the work are still empty. It speaks English and Italian. On Windows you can write an idea: Claude interviews you on it, one question at a time, in a closed container, and the issues that come out are created on GitHub when you say so. There it also tries the checks that a Node repository has written for itself, in a closed container with no network, and shows how each one ended. And there, with a button, Claude does a short issue of yours: a test that fails, then the change, each one seen by the program and not taken on trust. Another session of Claude reads the change again, and writes the text of its pull request. You read it all, and a second button opens the pull request: that was tried only with a made-up GitHub until now. What comes next: [`docs/product/roadmap.md`](./docs/product/roadmap.md).

## What it will do

- **Show the work as it is.** Real sessions, real issues, real checks. A number nobody knows is not shown.
- **Let you lead it from one place**: mark what comes next, answer a question, approve one change or all that are ready.
- **Serve several repositories with one flow**: the same steps, rules and skills for each.

It runs on your computer, with the Claude Code and the GitHub sign-in you already have. Nobody else sees your page. It is free, for anyone; [donations](./.github/FUNDING.yml) are welcome.

## Documents

|                                                                   |                                                           |
| ----------------------------------------------------------------- | --------------------------------------------------------- |
| [Vision](./docs/product/vision.md)                                | What it is, and what it is not                            |
| [Flow](./docs/product/flow.md)                                    | How an issue travels                                      |
| [Decisions](./docs/product/decisions.md)                          | What the owner decided, in their words                    |
| [Roadmap](./docs/product/roadmap.md)                              | The steps, and what is still open                         |
| [ADR 0001](./docs/adr/0001-a-program-on-the-computer.md)          | Why a program on the computer                             |
| [ADR 0002](./docs/adr/0002-a-closed-environment-on-windows.md)    | Where a session runs on Windows, closed off from the rest |
| [ADR 0003](./docs/adr/0003-the-engine-the-page-and-the-window.md) | How the engine, the page and the window hold together     |
| [ADR 0004](./docs/adr/0004-github-through-gh.md)                  | How GitHub is asked, through `gh`                         |
| [ADR 0005](./docs/adr/0005-the-journal.md)                        | How nothing is lost, or done twice, after a stop          |
| [ADR 0006](./docs/adr/0006-a-session-in-its-container.md)         | How a session is kept in its container                    |
| [ADR 0007](./docs/adr/0007-a-trial-of-the-checks.md)              | How a repository's own checks are tried here              |
| [ADR 0008](./docs/adr/0008-an-issue-done-by-claude.md)            | How Claude does an issue, and how it is checked           |
| [ADR 0009](./docs/adr/0009-the-text-of-an-issue.md)               | How the text of an issue is read and drawn                |
| [ADR 0010](./docs/adr/0010-a-change-goes-to-github.md)            | How a change goes to GitHub, once and only once           |
| [ADR 0011](./docs/adr/0011-an-installer-for-windows.md)           | How the installer for Windows is made, and what is in it  |
| [What is defended](./docs/development/what-is-defended.md)        | From whom, what stops them, and what is left open         |
| [How we work](./docs/development/git-flow.md)                     | Branches, reviews, releases                               |

## Develop

Node 24 or later, and GitHub's own program, [`gh`](https://cli.github.com), signed in with `gh auth login`. On Linux also `util-linux`, which every mainstream distribution has, and for the gates `xprop`, in the package `x11-utils` of Debian and Ubuntu.

```bash
npm ci
npm start
```

The first start downloads Electron. `npm run gates` runs every check; its last tests open and close real windows by themselves. They use a stand-in for `gh`: only `npm run test:github` reads the real GitHub, with your sign-in. `npm run drive` keeps one app open on made-up data, to be tried by hand or by a session. `npm run test:container` tries the real containers of a session, of the checks and of an issue, on Windows with an up to date WSL, and nobody signed in.

### An app to install, on Windows

```bash
npm run installer
```

It makes an installer in `release/`, from the code that is there. Open it from Explorer: it needs no administrator, and the app then opens by itself. It finds the repositories and the works of the app that `npm start` opens: close that one first. To update, pull the new code, run it again, close the app and open the new installer. The app is removed from Windows' own list of apps, and its data stays. No installer is published yet: [ADR 0011](./docs/adr/0011-an-installer-for-windows.md).

### Ubuntu 24.04 and later

Electron refuses to start there, with a message about the sandbox: Ubuntu lets a program make its own sandbox only if it has an AppArmor profile. Give one to the Electron of this checkout, and to no other program:

```bash
sh scripts/ubuntu-sandbox.sh
```

It asks for your password, and writes `/etc/apparmor.d/monster-oven`. Run it again if you move the checkout. To undo it:

```bash
sudo apparmor_parser -R /etc/apparmor.d/monster-oven
sudo rm /etc/apparmor.d/monster-oven
```

## License

[MIT](./LICENSE). Monster Oven is not a product of Anthropic or GitHub.
