---
name: verify
description: Verify a change by trying the real app as a person does, on made-up data. Use before opening a pull request, when the change is one a person can see or that can lose their work, and when asked to try, drive or break the app. Not for a change of words in a document.
---

# Verify

Green tests press what their author thought of. Look for what nobody thought of: act as a person who
does not know the code, and look after each act.

## Open

1. Write what you will try, act by act. There is one real app at a time on the computer, and others
   wait while yours is open: `end` it before you read code, write or fix. Ten minutes with no act
   close it.
2. `npm run drive`, **in the background**, since its turn can be far. It ends with `Ready` and the
   list of acts, and leaves the app open as a new person finds it.
3. Each act, in a Bash shell, by this function, which every call defines again. Acts that you can
   foresee are chained with `&&`.

```bash
act() { MSYS_NO_PATHCONV=1 node packages/shell/e2e/drive/act.ts "$@"; }
act press button 'Add a repository' && act press combobox Repository && act type seed
act press option part:seed-swap && act press button 'Confirm and add'
act wait 'New idea' && act look
```

- `look` gives the page as roles and names, also of what is drawn behind something else: `picture`,
  and open the file, after each new screen. `picture whole` has also what is out of the window.
- `press` takes a role and a name as `look` gives them: the whole name, or `part:some of it`.
- A `press` that fails with "covered" or "is off" is what a person would meet: a finding, unless it
  should be so. Never go round it with `at`.
- The app is the one of the last `npm run build`. Changed code: `end`, and `npm run drive` again.
- The app reads GitHub when it opens, then once a minute. What `github <JSON>` changed stays until
  `github back`.
- `close`, `kill` and `open` keep the app's data and what it created on GitHub. To start from nothing:
  `end`, and `npm run drive`.

GitHub, Claude and the container are those of the tests, in `packages/shell/e2e/drive/world.ts`. What
the change needs and is not there is added there, made up. What the app writes on GitHub in a new way
is answered in `packages/shell/e2e/stand-in/api.cjs`, with its reply in `make.ts` beside it. Never the
real GitHub, a real sign-in or the person's own data.

## Try

First the change itself, from the first page, by mouse and then by keyboard alone (`key Tab`,
`focus`). Then each of these **on what changed**, or a reason why it does not apply:

- **Odd input**: empty, only spaces, `<b>`, quotes, emoji, a text of 5,000 characters
  (`paste 'long ' 1000`), one word of 200 letters, two lines (`paste $'one\ntwo'`).
- **Twice the same**: `twice` on what creates, sends or deletes, then `sent`, which has what GitHub and
  Claude were told.
- **Back in the middle**: leave half way, come back, and change your mind.
- **A kill and a new start**: `kill`, `open`, right after a press and while text is half written. Also
  `close`, which fails when a program is left.
- **GitHub away**: `github away`, `slow`, `refused`, in the middle of the act, then `back`. Claude
  signed out: `claude '{"signedIn":false}'`, then `claude '{}'`.
- **A narrow window**: `size narrow`, with the longest texts and with a menu open.
- **Both themes**: `theme light`, then `theme dark`, with a picture of each.
- **Both languages**: each new word, in English and in Italian, by the app's own menu.

A finding is done twice before it is believed. `log` has what the app and the page logged.

## End

`act end`, also when you stop early: it closes the app, takes its files and pictures away, and lets
the next one in. Copy a picture that you need before it.

Fix what the change broke, each with a failing test first, and try that again. An error that was there
before goes in an issue.

Report, and put in the pull request under "Test plan":

- **Done**: each line of "Try", on what.
- **Seen**: what went wrong and its fix, or that nothing did.
- **Not tried**: each thing left out, and why.
