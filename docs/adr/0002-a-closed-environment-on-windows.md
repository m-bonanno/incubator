# ADR 0002 — A closed environment for a session on Windows

- **Date**: 31 December 2026
- **Status**: accepted by the owner. What it left to settle is settled in [ADR 0006](./0006-a-session-in-its-container.md), but for the clone in which a session works. The closed environment is the **WSL container** (`wslc`), chosen on 31 December 2026 ("Il contenitore wslc"), after the trial below

## Context

An issue can be written by a stranger, and a session reads it. [The flow](../product/flow.md#safety) says a session runs in a closed environment, where it reaches its own copy of one repository and nothing else of the computer, and that without it no session starts. [ADR 0001](./0001-a-program-on-the-computer.md#consequences) left open _where_ a session runs: Claude Code's [sandbox](https://code.claude.com/docs/en/sandboxing) does not run on native Windows and covers only its Bash commands, which "isn't a security boundary". On Windows that points to WSL2 or a container.

The owner's computer, on 31 December 2026: Windows 11 Home, WSL 3.0.5 (`Ubuntu-26.04` and `docker-desktop`, both stopped, Docker's engine not running), 637 GB free. Claude Code 2.1.358 on Windows, signed in by the owner; that sign-in is for Windows and does not reach inside.

## Options

1. **A WSL2 distribution**, one per session. Simple, and `wsl --import`/`--export` make copies. But it shares the user's virtual machine.
2. **A `wslc` container** (WSL containers, in WSL since 2.9.3, generally available September 2026, MIT, built into WSL — no Docker Desktop). Each user's containers run in a session virtual machine of their own, with no Windows drive mounted unless asked.
3. **A Docker Desktop container.** Not tried: Docker Desktop needs a paid subscription for a company of 250 people or more, or 10 million USD or more in revenue ([licence](https://docs.docker.com/subscription/desktop-license/)), and a running engine. `wslc` gives the same isolation free, so the owner chose to leave Docker Desktop stopped.

## Decision

**Option 2, the `wslc` container.** It is the only one of the two tried that is a closed environment: it does not reach Windows' files, the engine's address is closed with one setting, and it costs nothing a person does not already have. A **WSL2 distribution is not a closed environment** and was rejected for this.

## What was tried

On 31 December 2026, throwaway and outside the repository. A new distribution `monster-oven-trial` (Ubuntu 26.04) and containers named `monster-oven-trial-*`, from the public `node:24-trixie-slim` image. Made-up lures: a file in the Windows home folder, a second "repository", a small server on Windows' `127.0.0.1`. No Claude or GitHub credential was opened; the one sign-in inside was typed by the owner. A road is shown closed by trying to use it, and the same try is shown to succeed where it is open, so that a refusal means something.

**A road closed by configuration is not closed.** In the WSL2 distribution, as installed, a plain user read the home lure and the other repository through `/mnt/c`, and through a Windows `.exe` started by interop and through `/init` and the `$WSL_INTEROP` socket. With `/etc/wsl.conf` set to turn automount and interop off, those roads closed — but a small client speaking 9p over `AF_VSOCK` still reached Windows' own file server and read `C:\`, and `root` still mounted `C:` by hand. This matches Microsoft: a distribution "is not a security boundary from the associated Windows user" ([WSL security](https://wsl.dev/technical-documentation/security/)); settings "do not turn a distribution into a sandbox". So the distribution is out.

**The container reaches nothing of Windows by default.** A `wslc` container has no `/mnt/c`, no interop (`cmd.exe` is not there), no `vsock` file channel, and `mount -t drvfs C:` fails: every file road above was closed, while the same tries were open in the distribution. A Windows folder appears only where it is bind-mounted (`-v`, over virtiofs), which the engine decides per container; in the trial that mount was used read-only, to pass the test files in. The fresh container held no GitHub credential and no credential helper, and was not given the Windows environment: its environment held only the image's own variables, none of Windows'.

**The engine's address is reachable until it is closed.** The container reached the lure server on Windows' `127.0.0.1` through `host.wslc.internal`, which the CLI session turns on by default. With `hostLoopback: none` in `%LOCALAPPDATA%\wslc\settings.yaml` and the session restarted, that name no longer resolved and the server was unreachable, while the internet stayed open.

**The work of a real repository runs inside.** Claude Code installed with its native installer (7 s, version 2.1.352). A fresh `git clone` of the public `m-bonanno/monster-oven` **into a volume inside the container** (not a bind-mounted Windows folder), then `npm ci` (4 s) and `npm run gates` green (4 s). The skills of agent-toolkit installed with its `install.sh` (32 skills; 68 skills in all were listed to the model).

**The sign-in works inside and stays.** `claude auth status` exits 1 in a fresh container, as [ADR 0001](./0001-a-program-on-the-computer.md#what-was-tried) notes. The owner signed in by typing `claude auth login`; the command's code was passed in without Claude seeing it, and no credential was opened or copied. The credential landed in a volume mounted at `/root/.claude`, mode `0600`, and `auth status` then exited 0. It survived a cold restart of the session virtual machine, so one sign-in serves later containers that share the volume.

**A program on Windows leads the session inside.** A small Node program on Windows started `wslc exec -i` on a second Node program in the container, which drove the in-container Claude Code with the Agent SDK; the two spoke newline JSON over the pipe, and Windows never touched Claude. Across that boundary: the session started (Haiku, `apiKeySource` none — the subscription, not a key), a question reached Windows with its options and the answer went back, an interrupt stopped a running turn (`aborted_streaming`), and the same session, resumed by its id in a new process, still knew the answer. These are the four of [the roadmap](../product/roadmap.md), now across the container.

**What it costs.** A cold start of the session virtual machine, 2.8 s; a warm container start, 0.7 s; a warm `exec`, about 0.1 s. The idle box held about 486 MiB. On disk, `wslc` used about 2 GB (the 235 MB image, the volumes, `node_modules`); the rejected distribution's disk was about 1.9 GB. A person installs: WSL 3 (built into Windows 11; `wsl --update` brings 2.9.3 or newer), a Node base image, Claude Code (its own installer, inside), and the skills. **No Docker Desktop**, nothing paid. On this computer, where WSL was already on, none of it needed administrator rights or a restart; a person who turns WSL on for the first time needs both, once ([WSL install](https://learn.microsoft.com/en-us/windows/wsl/install)).

## Consequences

- A session is a `wslc` container, with one repository in it and nothing else of the computer. The trial cloned the repository into a volume **inside** the container. **Left to settle, and to try before [issue 14](https://github.com/m-bonanno/monster-oven/issues/14) starts sessions**: whether a session gets its own clone or the engine bind-mounts the session's Windows worktree. A linked git worktree keeps its `.git` as a file that points outside its own folder, so bind-mounting only that folder may leave git broken inside — not tried.
- The engine closes host loopback for its own session. In the trial this was `hostLoopback: none` in the user's global `settings.yaml`; the product should set it per session through the [WSLC SDK](https://wsl.dev/api-reference/) (`WslcSetSessionSettingsHostLoopback(NULL)`) rather than touch the user's file.
- Claude Code installs **inside** the container, signed in there; the Windows sign-in does not reach in. The engine never reads, keeps or passes on that credential ([ADR 0001](./0001-a-program-on-the-computer.md)).
- **Each session needs its own Claude Code state, with at most the sign-in in common.** The trial shared the whole `/root/.claude` as one volume, which is wrong as a design: that folder holds, beside the credential, the settings, hooks, skills and the sessions' transcripts, so a session misled by an issue could read what other sessions (of other repositories) left there and change what the next ones load, against [Safety](../product/flow.md#safety) point 1. **Left to settle, and to try before [issue 14](https://github.com/m-bonanno/monster-oven/issues/14)**: give each session its own config directory (`CLAUDE_CONFIG_DIR`, [env vars](https://code.claude.com/docs/en/env-vars)), under which its credential sits at `.credentials.json` ([authentication](https://code.claude.com/docs/en/authentication)), and sign in per session or place only the credential into each. Not tried.
- **The container is not given the Windows environment.** Its environment held only the image's own variables, so a key left on Windows (`ANTHROPIC_API_KEY`) does not reach it. Whether the engine may itself remove `ANTHROPIC_API_KEY` where it sets a session's environment is the open question for Anthropic in [ADR 0001](./0001-a-program-on-the-computer.md#consequences), not settled here.
- `wslc` is built into WSL and free. The owner leaves Docker Desktop stopped, so its licence never applies — to the owner or to others who run Monster Oven.

## What stays exposed

As the trial left it. [ADR 0006](./0006-a-session-in-its-container.md) has closed since the second point, with a door by name, and the fourth, with a volume for each session. What is exposed today: [`what-is-defended.md`](../development/what-is-defended.md).

- **The session can read its own Claude credential**, in the volume. It must, to work. Nothing hides a credential from the code it signs in for.
- **It has a network, so it can send data out.** This is limited by a default-deny egress with an allowed list of addresses, set inside the container with `NET_ADMIN` and `iptables`: in the trial, with only the resolver and `api.anthropic.com` allowed, `api.anthropic.com` connected and `example.com` and `github.com` were refused. **Left to settle**: the list here was by address, and the hosts Claude needs ([network requirements](https://code.claude.com/docs/en/network-config)) sit behind changing CDN addresses, so a real deployment needs a list by name, like the reference [dev container](https://code.claude.com/docs/en/devcontainer)'s firewall. A full session was not run end to end behind the locked-down list.
- **A bind-mounted Windows folder is reachable.** The rule above — mount only the repository — is the whole of the containment for files, so it must hold for every session.
- **One sign-in volume would share more than the sign-in.** As the trial had it, `/root/.claude` shared between sessions carries their settings, hooks, skills and transcripts too, so the sessions are not sealed from each other. The design above (a config directory per session) closes this; until it is built and tried, a shared folder is a hole. Not tried.

## Not here

macOS and Linux come later; this is Windows only. Docker Desktop was not tried. Left to settle, all named above and before [issue 14](https://github.com/m-bonanno/monster-oven/issues/14) starts sessions: a config directory per session (so sessions do not share state through one `/root/.claude`), the choice between a clone of its own and a bind-mounted Windows worktree, the WSLC SDK's per-session host-loopback setting, and a session run behind a by-name egress firewall.
