#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 2 ]]; then
  echo "Usage: check-signoff.sh BASE_SHA HEAD_SHA" >&2
  exit 2
fi

base=$1
head=$2
range="$base..$head"
# A new branch has no previous push. Check its reachable history.
if [[ $base == 0000000000000000000000000000000000000000 ]]; then
  range=$head
fi

commits=$(git -C "$PWD" rev-list --no-merges "$range" --)
for commit in $commits; do
  signoff=$(git -C "$PWD" show -s --format='%(trailers:key=Signed-off-by,valueonly)' "$commit")
  if [[ ! $signoff =~ [^[:space:]] ]]; then
    echo "Missing Signed-off-by trailer in $commit" >&2
    exit 1
  fi
done
