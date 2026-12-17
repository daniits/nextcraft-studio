"""Records a Hindi script with Microsoft's online Hindi voice (edge-tts), one WAV per paragraph.

    python make_voice_hi.py [voice] [rate] [script file] [output folder]
    python make_voice_hi.py hi-IN-MadhurNeural +15% script-hi-voice.txt voice-tts-hi
"""
import asyncio
import subprocess
import sys
from pathlib import Path

import edge_tts
import imageio_ffmpeg

HERE = Path(__file__).resolve().parent
VOICE = sys.argv[1] if len(sys.argv) > 1 else "hi-IN-MadhurNeural"
RATE = sys.argv[2] if len(sys.argv) > 2 else "+0%"
SRC = HERE / (sys.argv[3] if len(sys.argv) > 3 else "script-hi-voice.txt")
OUT = HERE / (sys.argv[4] if len(sys.argv) > 4 else "voice-tts-hi")
OUT.mkdir(exist_ok=True)
lines = [l.strip() for l in SRC.read_text(encoding="utf-8").split("\n\n") if l.strip()]
ff = imageio_ffmpeg.get_ffmpeg_exe()


async def main():
    for i, line in enumerate(lines, 1):
        mp3 = OUT / f"line{i:02d}.mp3"
        if (OUT / f"line{i:02d}.wav").exists():
            print("line", i, "already there")
            continue
        for attempt in range(4):
            try:
                await edge_tts.Communicate(line, VOICE, rate=RATE).save(str(mp3))
                break
            except Exception as e:  # noqa: BLE001  the service drops connections now and then
                print("line", i, "retry", attempt + 1, type(e).__name__)
                await asyncio.sleep(3 + attempt * 3)
        else:
            raise SystemExit(f"line {i} failed; run again later")
        subprocess.run([ff, "-y", "-v", "error", "-i", str(mp3), "-ac", "1", "-ar", "48000", str(OUT / f"line{i:02d}.wav")], check=True)
        mp3.unlink()
        print("line", i, "ok")

asyncio.run(main())
