#!/bin/sh
# Runs a command of a repository, which is not to be trusted, and says how it ended on the error
# stream, which the command does not have. With nobody at the other end, all that is in here ends.
. /opt/monster-oven/lower.sh

export HOME=/home/node
export CI=true
cd /work/repository || exit 1
exec 3<&0
lower node "$@" </dev/null 2>&1 3<&- &
work=$!
# It is the first program of the container: the others end with it.
trap 'exit 1' TERM
(cat <&3 >/dev/null; kill -TERM $$) &
wait "$work"
echo "ended $?" >&2
