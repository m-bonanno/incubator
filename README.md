<img src="./docs/brand/logo.svg" alt="" width="112">

# Monster Oven

**An issue goes in. A monster comes out.**

One page on your own computer to see and lead the Claude Code sessions that work on your repositories, drawn as a software factory: a queue of issues, sessions at work, a gate where you decide, what was shipped, and the lessons learned.

> **Nothing runs yet.** This repository holds the decisions, the rules and the first piece of the domain. What comes next: [`docs/product/roadmap.md`](./docs/product/roadmap.md).

## What it will do

- **Show the work as it is.** Real sessions, real issues, real checks. A number nobody knows is not shown.
- **Let you lead it from one place**: mark what comes next, answer a question, approve one change or all that are ready.
- **Serve several repositories with one flow**: the same steps, rules and skills for each.

It runs on your computer, with the Claude Code and the GitHub sign-in you already have. Nobody else sees your page. It is free, for anyone; [donations](./.github/FUNDING.yml) are welcome.

## Documents

|                                                          |                                        |
| -------------------------------------------------------- | -------------------------------------- |
| [Vision](./docs/product/vision.md)                       | What it is, and what it is not         |
| [Flow](./docs/product/flow.md)                           | How an issue travels                   |
| [Decisions](./docs/product/decisions.md)                 | What the owner decided, in their words |
| [Roadmap](./docs/product/roadmap.md)                     | The steps, and what is still open      |
| [ADR 0001](./docs/adr/0001-a-program-on-the-computer.md) | Why a program on the computer          |
| [How we work](./docs/development/git-flow.md)            | Branches, reviews, releases            |

## Develop

Node 24 or later.

```bash
npm ci
npm run gates
```

## License

[MIT](./LICENSE). Monster Oven is not a product of Anthropic or GitHub.
