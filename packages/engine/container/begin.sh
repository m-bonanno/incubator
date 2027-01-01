#!/bin/sh
# The first program of the container, and the only one with its rights. It closes the network, then
# what it starts has none of them: nothing can open it again. If it cannot, nothing starts.
set -eu
. /opt/monster-oven/lower.sh

what="$1"
shift
case "$what" in
  packages | try-packages) to=npm ;;
  *) to=claude ;;
esac

nft -f /opt/monster-oven/rules.nft
lower door node /opt/monster-oven/door.ts "$to" &
# What needs the door waits for it. 0C38 is its port, and 0A says that it is listened on.
left=100
until grep -q ':0C38 00000000:0000 0A ' /proc/net/tcp; do
  left=$((left - 1))
  [ "$left" -gt 0 ]
  sleep 0.1
done
export HTTPS_PROXY=http://127.0.0.1:3128

# The packages of a repository, with no sign-in in here. Their own scripts do not run.
case "$what" in
  packages)
    exec /bin/sh /opt/monster-oven/hold.sh npm ci --ignore-scripts --no-fund --no-audit \
      --no-update-notifier --registry=https://registry.npmjs.org/
    ;;
  # Of the tests of the container: a program in the place of npm.
  try-packages) exec /bin/sh /opt/monster-oven/hold.sh "$@" ;;
esac

# The volume of the sign-in outlives a session. All that a session could leave there for the next
# one is taken away: settings, hooks, skills, what was said.
home=/home/node/.claude
mkdir -p "$home"
find "$home" -mindepth 1 -maxdepth 1 \
  ! \( -type f \( -name .credentials.json -o -name .device-keys.json \) \) -exec rm -rf {} +
ln -s /opt/person/.claude/skills "$home/skills"
if [ -d /work ]; then
  # What was said stays with its session, to be taken up again.
  mkdir -p /work/said
  ln -s /work/said "$home/projects"
  chown node:node /work/said
fi
chown -h node:node "$home" "$home"/* "$home"/.[!.]* 2>/dev/null || true

export HOME=/home/node
export CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1
export DISABLE_AUTOUPDATER=1

case "$what" in
  session) set -- node /opt/monster-oven/main.mjs ;;
  sign-in) set -- claude auth login ;;
  # A word, and not its own answer, which has the person's address.
  signed-in) set -- sh -c 'if claude auth status >/dev/null 2>&1; then echo yes; else echo no; fi' ;;
  # Of the tests of the container: a program in the place of a session.
  try) ;;
  *) exit 64 ;;
esac
exec setpriv --reuid=node --regid=node --clear-groups --no-new-privs --inh-caps=-all \
  --bounding-set=-all "$@"
