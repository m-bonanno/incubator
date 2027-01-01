# ADR 0009 — The text of an issue

- **Date**: 1 January 2027
- **Status**: accepted as recommended with [issue 78](https://github.com/m-bonanno/monster-oven/issues/78). The owner has still to see it

## Context

The text of an issue was shown with its signs, `##`, `- [ ]` and the rest, in the page where the owner reads and chooses. Three testers out of three stumbled on it.

The repository is public: anybody can write an issue, also to do harm. And what the owner reads there is what a session will read, so what GitHub hides has to be seen.

## Decision

**A library reads the signs, and the page draws what it read.** [`marked`](https://marked.js.org) 18, MIT, gives a list of pieces. Only its reader is used, never the part that writes HTML. `packages/page/src/lay-out.ts` turns the pieces into our own, and `written.tsx` draws each with a part of ViraUI.

- **No HTML is run.** HTML is a piece like the others, and is drawn as the words that it is written with. Nothing in the page makes HTML out of a text.
- **Nothing is loaded.** A picture is told in words, with its address.
- **A link is its address.** The words of the link come first, as words, and after them the whole address, which is what is pressed. So no address opens unseen. It is shown in its plain form, where letters that only look like those of another site do not pass for them.
- **Only `https://`, with no name or password in it, opens**, in the person's own browser, and on any site. The page decides it, and the window decides it again. Any other address is only written.
- **Nothing that is written is left out.** A name of a link that is never used, a cell with no column, a comment: GitHub drops them without a word. Each block is compared with its own text, word by word, and is shown as it is written when a word is missing.
- **Our own mark is told apart**: the comment that Monster Oven adds to an issue, and nothing but it, is one line that says what it is. Anybody can write one by hand, so the line does not say who made the issue.
- **The text is read away from the page**, in a [worker](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API) that is ended after three seconds. Then, or when there are more than 5,000 pieces or 24 levels, the text is shown as it is written, with its signs.

What is kept, compared and given to Claude is the text itself. Only what is drawn has changed.

### Why a worker

Every reader that was tried can be stopped by a text of 65,536 characters, the most that GitHub takes, and some of those texts are short patterns that anybody can write:

| Text, repeated up to 65,536 characters | `mdast-util-from-markdown` | `marked`                      |
| -------------------------------------- | -------------------------- | ----------------------------- |
| A list with boxes, stress and links    | 0.1 s                      | 0.03 s                        |
| `a`, new line, `-`, new line           | over 20 s                  | 0.03 s                        |
| `1. `                                  | over 20 s                  | too deep: it gives up at once |
| `](_é_a`                               | 7 s                        | 15 s                          |

Out of about 2,000 made-up patterns, `marked` took more than 0.4 s with about 40, and more than 6 s with some of them. So a limit of length is not enough, and no choice of library is: only something that can be ended is.

### What was left out

| What                                             | Why                                                                                                                                   |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `react-markdown`, which builds React's elements  | 51 KB compressed with GitHub's own signs, in 102 packages. It drops what GitHub hides, and runs in the page, where it cannot be ended |
| `mdast-util-from-markdown`, on which it is built | As heavy as `marked` but in 59 packages, and stopped by plainer texts                                                                 |
| A reader of our own                              | The signs have hundreds of rules. It would be wrong in many, and no safer against the texts above                                     |
| Asking GitHub to draw it                         | It gives HTML, with what it hides left out                                                                                            |

## Consequences

- One more package, with no others behind it: 24 KB compressed, in a file that only the worker loads. semantic-release brings an older `marked` of its own, which the app does not use.
- The window lets out addresses of any site, no longer of GitHub alone ([ADR 0004](./0004-github-through-gh.md#the-way-out-of-the-window)).
- `&lt;` and the like are shown as they are written. `#25` and `@somebody` are words, not links.
- A text that is too much is read with its signs, as all of them were before.
