# Release flow

semantic-release owns the version: it reads the commits, pushes the tag and writes the GitHub release. No `version` in the root `package.json`; never a tag by hand. The first release is `1.0.0`, its betas `1.0.0-beta.N`: semantic-release starts there.

| Event                          | Release         |
| ------------------------------ | --------------- |
| A merge into `develop`         | `vX.Y.Z-beta.N` |
| A merge of `develop` in `main` | `vX.Y.Z`        |

Each only once the gates are green on the merged commit.

| Type of the commit                                          | Release |
| ----------------------------------------------------------- | ------- |
| `feat`                                                      | minor   |
| `fix`, `hotfix`, `perf`, `revert`                           | patch   |
| a breaking change, `type!:`                                 | major   |
| `docs`, `chore`, `refactor`, `test`, `build`, `ci`, `style` | none    |

Until there is an app to install, what is merged is of a type that releases nothing.

## The installer

`npm run installer` gives it the version of the last release, with how many commits came after it: `1.0.0-beta.18.3`. No release carries one yet, and no workflow keeps one: [ADR 0011](../adr/0011-an-installer-for-windows.md).

## What it runs on

- The release job alone runs on Node 26: semantic-release does not start on an older one. The project stays on the Node of `.nvmrc`.
- `overrides` in `package.json` puts a stand-in, the small `@semantic-release/error`, in the place of `@semantic-release/npm`. Nothing here is published to npm, and that plugin brings a whole copy of npm, with its known vulnerabilities. To publish to npm one day, take the override away first.
- No check of a PR runs semantic-release. Its next major is tried by hand, on the Node of the release job, before it is merged.
