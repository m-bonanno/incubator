#!/bin/sh
# One of the repository's own scripts, by its name.
exec /bin/sh /opt/monster-oven/hold.sh npm run -- "$1"
