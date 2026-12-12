"""Prepare the openly licensed real UAV demonstration. Requires imageio-ffmpeg.

Download the original from the credited Commons page to work/real-uav-original.webm
before running. No synthetic defects, speed changes or precomputed AI results.
"""
from pathlib import Path
import hashlib
import json
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / 'work' / 'media-tools'))
import imageio_ffmpeg

source = root / 'work' / 'real-uav-original.webm'
out = root / 'public' / 'footage' / 'jane-byrne-2022'
out.mkdir(parents=True, exist_ok=True)
ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
subprocess.run([ffmpeg, '-hide_banner', '-loglevel', 'error', '-y', '-i', str(source),
    '-t', '30', '-an', '-map_metadata', '-1', '-vf', 'scale=1600:900', '-r', '30',
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '25', '-maxrate', '3M', '-bufsize', '6M',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(out / 'video.mp4')], check=True)
for index, time in enumerate([2.5, 7.5, 12.5, 17.5, 22.5, 27.5], 1):
    subprocess.run([ffmpeg, '-hide_banner', '-loglevel', 'error', '-y', '-ss', str(time),
        '-i', str(out / 'video.mp4'), '-frames:v', '1', '-q:v', '2',
        str(out / f'frame-{index}.jpg')], check=True)
(out / 'poster.jpg').write_bytes((out / 'frame-1.jpg').read_bytes())
credit = '''Jane M. Byrne Interchange Traffic
Author: Sea Cow
Filmed: 2022-04-01, Chicago, Illinois, USA
Source: https://commons.wikimedia.org/wiki/File:Jane_M._Byrne_Interchange_Traffic.webm
Author: https://commons.wikimedia.org/wiki/User:Sea_Cow
License: Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)
https://creativecommons.org/licenses/by-sa/4.0/

Changes by the Xunying project: first 30 seconds retained, converted to
H.264 MP4 at 1600x900 and 30fps with web playback metadata; JPEG frames
and cover extracted. Playback speed unchanged. No defects added.
User or AI annotations in exported reports are separate overlays.
The video, extracted stills and annotated versions are provided under CC BY-SA 4.0.
Attribution and this license travel with those media, including exported reports.
This license applies to the credited media and adaptations, not unrelated application code.
No endorsement by the original author or a drone manufacturer is implied.
Real recorded footage; not a live connection or footage recorded by this project team.
'''
(out / 'LICENSE.txt').write_text(credit, encoding='utf-8')
print(json.dumps({'videoBytes': (out / 'video.mp4').stat().st_size,
    'sha256': hashlib.sha256((out / 'video.mp4').read_bytes()).hexdigest(), 'frames': 6}))
