#!/usr/bin/env sh
# Ubuntu 24.04 and later let a program make its own namespaces, which Chromium's sandbox needs, only
# with an AppArmor profile. This gives one to the Electron of this checkout, and to nothing else.
# From Chromium's docs/security/apparmor-userns-restrictions.md, option 2.
set -eu

checkout="$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd -P)"
profile=/etc/apparmor.d/monster-oven

sudo tee "$profile" >/dev/null <<EOF
abi <abi/4.0>,
include <tunables/global>

profile monster-oven "$checkout/node_modules/electron/dist/electron" flags=(unconfined) {
  userns,
}
EOF
sudo apparmor_parser -r "$profile"
printf 'Electron can use its sandbox in %s\n' "$checkout"
