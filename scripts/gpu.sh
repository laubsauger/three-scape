#!/bin/bash
# Runs a command when one of the two GPU slots is free, so parallel checks do not starve each other.
# scripts/gpu.sh node scripts/shot.mjs ...
d="${TMPDIR:-/tmp}/dio-gpu"; mkdir -p "$d"
# FIRST=1 goes ahead of everyone waiting: for publishing.
if [ -n "$FIRST" ]; then touch "$d/pause.$$"; trap 'rm -f "$d/pause.$$"' EXIT; fi
while :; do [ -z "$FIRST" ] && ls "$d"/pause.* >/dev/null 2>&1 && { sleep 3; continue; }; for s in 1 2; do
  p=$(cat "$d/$s/pid" 2>/dev/null); if [ -n "$p" ] && ! kill -0 "$p" 2>/dev/null; then rm -rf "${d:?}/$s"; fi
  if mkdir "$d/$s" 2>/dev/null; then echo $$ > "$d/$s/pid"; [ -n "$FIRST" ] && rm -f "$d/pause.$$"; trap 'rm -rf "${d:?}/$s"' EXIT; nice -n 15 "$@"; exit $?; fi
done; sleep 3; done
