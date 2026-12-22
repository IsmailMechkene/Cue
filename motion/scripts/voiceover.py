"""Generate the demo voiceover with ElevenLabs: one MP3 + word timings per script line.

Reads ELEVENLABS_API_KEY from the environment or ../server/.env. Writes public/vo/<id>.mp3 and
src/demo/vo.json ({id: {duration, words: [{text, start, end}]}}). Lines whose MP3 already exists
are skipped unless --force, so re-running doesn't spend characters.

    python scripts/voiceover.py [--force] [ids...]
"""

import base64
import json
import os
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "src" / "demo" / "script.json"
OUT_AUDIO = ROOT / "public" / "vo"
OUT_TIMING = ROOT / "src" / "demo" / "vo.json"


def api_key() -> str:
    key = os.environ.get("ELEVENLABS_API_KEY")
    if key:
        return key
    env = ROOT.parent / "server" / ".env"
    for line in env.read_text(encoding="utf-8").splitlines():
        if line.startswith("ELEVENLABS_API_KEY="):
            return line.split("=", 1)[1].strip().strip('"')
    sys.exit("ELEVENLABS_API_KEY not found")


def words_from(alignment: dict) -> list[dict]:
    chars, starts, ends = alignment["characters"], alignment["character_start_times_seconds"], alignment["character_end_times_seconds"]
    words, cur, s = [], "", None
    for c, a, b in zip(chars, starts, ends):
        if c.isspace():
            if cur:
                words.append({"text": cur, "start": round(s, 3), "end": round(prev_end, 3)})
            cur, s = "", None
            continue
        if s is None:
            s = a
        cur += c
        prev_end = b
    if cur:
        words.append({"text": cur, "start": round(s, 3), "end": round(prev_end, 3)})
    return words


def main() -> None:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    force = "--force" in sys.argv
    script = json.loads(SCRIPT.read_text(encoding="utf-8"))
    lines = script["lines"]
    timing = json.loads(OUT_TIMING.read_text(encoding="utf-8")) if OUT_TIMING.exists() else {}
    OUT_AUDIO.mkdir(parents=True, exist_ok=True)
    key = api_key()
    for i, line in enumerate(lines):
        lid = line["id"]
        mp3 = OUT_AUDIO / f"{lid}.mp3"
        if args and lid not in args:
            continue
        if mp3.exists() and lid in timing and not force:
            continue
        body = {
            "text": line["text"],
            "model_id": script["model"],
            "voice_settings": {"stability": 0.45, "similarity_boost": 0.8, "style": 0.25, "use_speaker_boost": True},
            # No previous/next text: with it the voice ends each line as if the sentence went on,
            # which sounds cut off when the scene changes.
        }
        req = urllib.request.Request(
            f"https://api.elevenlabs.io/v1/text-to-speech/{script['voice']}/with-timestamps?output_format=mp3_44100_128",
            data=json.dumps(body).encode(),
            headers={"xi-api-key": key, "Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req) as r:
            d = json.load(r)
        # The file stops right on the last phoneme; Demo.tsx eases its last frames out.
        mp3.write_bytes(base64.b64decode(d["audio_base64"]))
        words = words_from(d["alignment"])
        timing[lid] = {"duration": words[-1]["end"] if words else 0, "words": words}
        print(f"{lid}: {timing[lid]['duration']:.2f}s, {len(words)} words")
    OUT_TIMING.write_text(json.dumps(timing, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
