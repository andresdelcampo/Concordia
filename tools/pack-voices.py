"""Pack recorded lines into Voices.bin.

Usage: python tools/pack-voices.py RECORDINGS [--add]
RECORDINGS holds voices.json, a list of {"who", "text", "file"}, and the WAV files.
"text" must match the simulator's caption exactly, or be a phrase: a + and the
words without an end mark (see voice-lines.js). --add keeps the lines already in
Voices.bin and replaces those recorded again. Needs ffmpeg on the PATH.
"""
import json
import struct
import subprocess
import sys
from pathlib import Path


def mp3(path, rate):
    run = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", "24000",
         "-c:a", "libmp3lame", "-b:a", rate, "-map_metadata", "-1", "-f", "mp3", "-"],
        stdin=subprocess.DEVNULL, capture_output=True, check=True)
    return run.stdout


def unpack(data):
    at = 4 + struct.unpack_from("<I", data)[0]
    for who, text, size in json.loads(data[4:at]):
        yield (who, text), data[at:at + size]
        at += size


def pack(folder, clips):
    seen = set()
    for line in json.loads((folder / "voices.json").read_text(encoding="utf-8")):
        key = line["who"], line["text"]
        if key in seen:
            raise ValueError(f"Duplicate line: {key}")
        seen.add(key)
        # There are hundreds of phrases. Speech this narrow stays clean at 40 kbit/s.
        clips[key] = mp3(folder / line["file"], "40k" if key[1].startswith("+") else "64k")
    index = [[*key, len(clip)] for key, clip in clips.items()]
    head = json.dumps(index, ensure_ascii=False, separators=(",", ":")).encode()
    return struct.pack("<I", len(head)) + head + b"".join(clips.values())


if __name__ == "__main__":
    bank = Path(__file__).parent.with_name("Voices.bin")
    data = pack(Path(sys.argv[1]), dict(unpack(bank.read_bytes())) if "--add" in sys.argv else {})
    bank.write_bytes(data)
    print(len(data), "bytes")
