# Read by the other scripts: runs a command with the rights of a user, and no way back to more.
lower() {
  user="$1"
  shift
  setpriv --reuid="$user" --regid="$user" --clear-groups --no-new-privs --inh-caps=-all \
    --bounding-set=-all "$@"
}
