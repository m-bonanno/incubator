#!/bin/sh
# Downloads the packages of a repository, as the user of its commands. Of the repository's own
# settings npm follows only those without which an honest list can look wrong. Its file is away
# meanwhile, and back for the checks.
follow="$(npm config get legacy-peer-deps install-links install-strategy --json=false \
  --workspaces=false --usage=false --no-update-notifier |
  grep -E '^(legacy-peer-deps|install-links)=(true|false)$|^install-strategy=[a-z]+$' |
  sed 's/^/--/')"

away=''
if [ -e .npmrc ]; then
  mv .npmrc "$HOME/settings-of-the-repository" || exit 1
  away=yes
fi
# Each of them is one word.
# shellcheck disable=SC2086
npm ci --ignore-scripts --allow-git=none --no-fund --no-audit --no-update-notifier \
  --registry=https://registry.npmjs.org/ $follow
code=$?
if [ -n "$away" ]; then mv "$HOME/settings-of-the-repository" .npmrc || exit 1; fi
exit "$code"
