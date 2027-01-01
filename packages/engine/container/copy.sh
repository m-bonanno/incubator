#!/bin/sh
# Puts the files of a repository, which come on its input, in the volume of a trial.
set -eu
. /opt/monster-oven/lower.sh

install -d -o node -g node /work/repository
cd /work/repository
lower node tar -xz --strip-components=1
[ -f package.json ] && [ -f package-lock.json ] || exit 3
lower node node /opt/monster-oven/lockfile.ts || exit 4
