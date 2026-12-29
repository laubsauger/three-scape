#!/usr/bin/env python3
"""Cuts the shots of scripts/film.mjs into one film with music: python3 scripts/cut.py wide|tall
Every shot melts into the next. The last line is a picture (shots/film/<cut>_end.png) laid over the end."""
import subprocess, sys
cut = sys.argv[1]; D = 'shots/film'; X = 0.8
# name, seconds taken, seconds skipped at the start
SHOTS = [('eye', 9, 0), ('school', 4.5, 0), ('cory', 4.2, 0), ('food', 4.2, 0.4), ('shrimp', 4, 0), ('leaves', 3.3, 0), ('tea', 2.9, 0), ('forest', 2.9, 0), ('stones', 2.9, 0), ('blue', 2.9, 0), ('tide', 2.9, 0), ('night', 9.6, 0)]
f, args, at, last = [], [], 0, None
for i, (n, sec, skip) in enumerate(SHOTS):
    args += ['-ss', str(skip), '-t', str(12 if n == 'night' else sec), '-i', f'{D}/{cut}_{n}.mp4']; pace = 0.8 if n == 'night' else 1; f.append(f'[{i}]setpts=(PTS-STARTPTS)*{pace},fps=30,settb=1/30,scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p[v{i}]')
    if i: f.append(f'[{last}][v{i}]xfade=transition=fade:duration={X}:offset={at - X:.3f}[x{i}]'); at += sec - X; last = f'x{i}'
    else: at, last = sec, 'v0'
hold = 3.6; n = len(SHOTS)
args += ['-loop', '1', '-t', f'{hold + 1}', '-i', f'{D}/{cut}_end.png', '-i', 'public/sound/prelude-10.m4a']
f += [f'[{last}]tpad=stop_mode=clone:stop_duration=1.6[q]',
      f'color=black:s={"1920x1080" if cut == "wide" else "1080x1920"}:r=30:d={hold + 1},format=yuva420p,colorchannelmixer=aa=0.72,fade=in:d=1.2:alpha=1,setpts=PTS+{at - 2.4:.3f}/TB[dark]',
      f'[{n}]format=yuva420p,fade=in:st=0.5:d=1.1:alpha=1,setpts=PTS+{at - 2.4:.3f}/TB[line]', '[q][dark]overlay=eof_action=pass[r]', '[r][line]overlay=eof_action=pass,fps=30,format=yuv420p[t]']
total = at + 1.6; f += [f'[t]fade=out:st={total - 0.7:.3f}:d=0.7[out]', f'[{n + 1}]atrim=0:{total:.3f},volume=5dB,alimiter=limit=0.8,afade=in:d=0.6,afade=out:st={total - 4:.3f}:d=4[snd]']
subprocess.run(['ffmpeg', '-v', 'error', '-y', *args, '-filter_complex', ';'.join(f), '-map', '[out]', '-map', '[snd]', '-t', f'{total:.3f}', '-c:v', 'libx264', '-crf', '17', '-preset', 'slow', '-maxrate', '11M', '-bufsize', '22M', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', f'{D}/three-scape-{cut}.mp4'], check=True)
print(f'{total:.1f} s')
