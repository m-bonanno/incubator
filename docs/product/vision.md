# Vision

## In one sentence

Open one page, sign in once, and lead the work of Claude Code on all your repositories from there.

## The picture

The idea comes from "Software Factory 101", a video of an animated page that explains a software factory. That page is an illustration with invented numbers. Monster Oven keeps its picture and puts real work in it:

| In the picture | Here                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------ |
| Work queue     | The issues the owner marked as next, in their order. The other accepted issues are a count |
| Loop           | A Claude Code session at work, in a worktree of its own. A tap opens it up close           |
| Progress bar   | Steps done of the session's own list, then checks finished on the pull request             |
| Review gate    | A pull request with its checks green, waiting for the owner's approval                     |
| Production     | The releases, and how many changes were merged each day                                    |
| Company brain  | The lessons: one for each piece of work, and the few that become a rule                    |
| Self-healing   | What breaks after a merge comes back as an issue, to be triaged by the owner               |

How an issue travels through it, and what can be moved by hand: [the flow](./flow.md).

At the top, before the drawing: what waits for the owner, and for how long.

## What it is not

- **Not a service.** It runs on the person's computer and has no server of ours.
- **Not a new Claude.** It starts the Claude Code installed on the computer, with that person's own sign-in.
- **Not a chat.** It shows what needs a decision, not everything that is said.
- **Not a show.** When nothing runs, the page is still and says so.

## Whom it talks to

GitHub, with the person's `gh` sign-in, and Claude Code on the same computer. No analytics and no telemetry of ours.
