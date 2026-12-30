# Git flow

`main` ← `develop` ← `<type>/<issue>-<kebab-description>`.

- `main` is what was released. `develop` is the default branch, where work lands.
- A branch is cut from `develop` for one issue: `feat/12-queue`, `fix/31-resume`. Types are those of `commitlint.config.js`.
- **Nobody commits or pushes to `main` or `develop`**: the hooks in `.husky/` refuse it, and so does GitHub.
- When `develop` moves ahead, merge it into the branch. No rebase of pushed work, no force-push.
- A work branch is **squash-merged** into `develop`, its PR's title becoming the commit. `develop` → `main`, and `main` back into `develop` after it, are **merge commits**.

## A pull request

1. Title: `type(scope): description`, lower-case. It decides the release: [`release-flow.md`](./release-flow.md).
2. Body from `.github/PULL_REQUEST_TEMPLATE.md`, written to `.claude/pr-bodies/<branch>.md`, with `Closes #N`.
3. `npm run gates` and `/code-review` before opening it.
4. `gh pr create --base develop --title "<title>" --body-file <file> --assignee @me --label <type>`.
5. CI green and the owner's approval, then `gh pr merge <N> --squash --body "Closes #N"`.

A release and its back-merge have no issue, and neither do Dependabot's PRs: the `Linked issue` check lets them through.

## Repository settings

Set on GitHub, and read back through its API on 30 December 2026:

- public, default branch `develop`; squash merge and merge commit on, rebase merge off;
- `main` and `develop` protected: no deletion, no force-push, only a PR's merge with the required checks green;
- the ruleset "Approval by the owner": one approving review, dropped by a new push. GitHub does not let an author approve their own PR, so the owner's own PRs are merged by the owner's word, through the bypass GitHub gives an administrator on a PR;
- workflows read only, unless a job says otherwise, and never approve a PR;
- CodeQL's default setup, secret scanning with push protection, Dependabot alerts, private vulnerability reporting.
