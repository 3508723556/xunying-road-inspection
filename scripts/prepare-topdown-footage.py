"""Prepare the continuous, fixed overhead UAV shot licensed by Mixkit."""
from pathlib import Path
import json
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / 'work' / 'media-tools'))
import imageio_ffmpeg
ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
out = root / 'public' / 'footage' / 'mixkit-crossroads-60'
out.mkdir(parents=True, exist_ok=True)
subprocess.run([ffmpeg, '-hide_banner', '-loglevel', 'error', '-y',
    '-i', str(root / 'work' / 'mixkit60-1080-original.mp4'), '-t', '30', '-an',
    '-map_metadata', '-1', '-r', '24', '-c:v', 'libx264', '-preset', 'fast',
    '-crf', '22', '-maxrate', '4M', '-bufsize', '8M', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart', str(out / 'video.mp4')], check=True)
times = [2.5, 7.5, 12.5, 17.5, 22.5, 27.5]
for index, time in enumerate(times, 1):
    subprocess.run([ffmpeg, '-hide_banner', '-loglevel', 'error', '-y', '-ss', str(time),
        '-i', str(out / 'video.mp4'), '-frames:v', '1', '-q:v', '2',
        str(out / f'frame-{index}.jpg')], check=True)
(out / 'poster.jpg').write_bytes((out / 'frame-1.jpg').read_bytes())
(out / 'LICENSE.txt').write_text('''Busy intersection aerial view (item 60)
Provided by: Mixkit
Source: https://mixkit.co/free-stock-video/busy-intersection-aerial-view-60/
License: Mixkit Stock Video Free License
https://mixkit.co/license/#videoFree
The source page explicitly permits commercial or personal use under this license.
Filming date and precise location are not stated on the source page.

Changes by the Xunying project: first 30 seconds of the continuous static
overhead drone shot retained. Converted to H.264 MP4 at 1920x1080, 24fps.
JPEG frames and cover extracted. No speed change, artificial defects or looping.
Displayed timestamps are relative to the excerpt, starting at original time zero.
Report annotations are later overlays. Retain author, source, license and
modification information when sharing this media or annotated screenshots.
No endorsement by the author or manufacturer is implied.
Real recorded footage, not a live connection or footage recorded by this team.
''', encoding='utf-8')
print(json.dumps({'bytes': (out / 'video.mp4').stat().st_size, 'duration': 30, 'times': times}))
