#!/bin/bash
# Runs a command when one of two GPU slots is free, so parallel checks do not starve each other.
# scripts/gpu.sh node scripts/shot.mjs ...
d="${TMPDIR:-/tmp}/dio-gpu"; mkdir -p "$d"
while :; do for s in 1 2; do
  p=$(cat "$d/$s/pid" 2>/dev/null); if [ -n "$p" ] && ! kill -0 "$p" 2>/dev/null; then rm -rf "${d:?}/$s"; fi
  if mkdir "$d/$s" 2>/dev/null; then echo $$ > "$d/$s/pid"; trap 'rm -rf "${d:?}/$s"' EXIT; "$@"; exit $?; fi
done; sleep 0.7; done
