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
