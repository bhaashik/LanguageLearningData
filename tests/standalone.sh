#!/usr/bin/env bash
# Run with a fresh temporary directory. Only tracked source inputs are copied.
set -euo pipefail
dir=$(mktemp -d)
echo "Testing independent build in $dir"
git archive HEAD -- build.mjs vocabulary content publishing studio-defaults.json web tests test.mjs gateway.mjs | tar -x -C "$dir"
(cd "$dir" && node build.mjs && node test.mjs)
diff -qr docs "$dir/docs"
