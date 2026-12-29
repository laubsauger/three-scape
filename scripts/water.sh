#!/bin/bash
# Cuts the calm stretches out of the shore recording (no knocks from the boats, no thumps), evens the waves out gently and
# takes the hiss off. scripts/water.sh sound-originals/shoreline-schull.mp3 public/sound
src=$1; dst=$2; n=0
f="highpass=f=90,lowpass=f=3200:p=1,lowpass=f=5200,acompressor=threshold=0.012:ratio=2.6:attack=250:release=1800:knee=6:detection=rms"
while read -r from len; do
  n=$((n + 1))
  gain=$(ffmpeg -nostdin -hide_banner -ss "$from" -t "$len" -i "$src" -af "$f,ebur128" -f null - 2>&1 | awk '/^ *I:/{v=$2} END{print -30-v}')
  ffmpeg -nostdin -loglevel error -y -ss "$from" -t "$len" -i "$src" -af "$f,volume=${gain}dB,alimiter=limit=0.4:level=0" -map_metadata -1 -ac 2 -ar 44100 -c:a aac -b:a 72k -movflags +faststart "$dst/shore-$n.m4a"
done <<< "92.2 30.3
131.2 16.4
149.2 22.4
184.6 26.9
225.2 34.4"
