# Report the failing test location even when downloadable logs are unavailable.
set -eu
log=$(mktemp)
if ! python -u "tests/$1.py" 2>"$log"; then
  cat "$log" >&2
  line=$(sed -nE "s|.*tests/$1.py\", line ([0-9]+).*|\1|p" "$log" | tail -1)
  echo "::error file=tests/$1.py,line=${line:-1}::Published $1 check failed at line ${line:-unknown}"
  exit 1
fi
cat "$log" >&2
