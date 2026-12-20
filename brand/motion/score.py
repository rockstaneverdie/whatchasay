"""
Score and sound for the YouTube film (scene `film`): music edit, effects on the picture's events,
loudness-normalised master. Run after `node brand/motion/render.mjs film <lang> --fps 60 --no-gif`:

    python brand/motion/score.py en      → .output/motion/whatchasay-film-en.mp4

Needs the skill's stage.py (Cinetic, `scripts/`) and the audio in .output/motion/audio (see
brand/motion/README.md for sources and licences). Times are film seconds at 60 fps.
"""

import json
import os
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SKILL = Path(os.environ.get("CINETIC_SCRIPTS", Path.home() / ".claude/skills/cinetic-studio/scripts"))
sys.path.insert(0, str(SKILL))
import stage as st  # noqa: E402

FPS = 60
SECONDS = 39.0
OUT = ROOT / ".output" / "motion"
A = OUT / "audio"
MUSIC = A / "rainbows" / "sb_rainbows.mp3"
K = A / "kenney" / "x" / "Audio"
WHOOSH = A / "whoosh" / "1800.wav"


def f(seconds):
    return round(seconds * FPS)


def k(name):
    return str(K / f"{name}.ogg")


# Music: "Rainbows" (Scott Buckley, CC BY 4.0), 120 BPM, downbeats at 0.85 + 2n s. The piano intro
# carries the story until the Save flood: bars 2–4, then the whole 8-bar intro again, so the bass
# (16.85 s) lands on the full raspberry frame at film 22.0. At film 32.0 (the mascot) a cut to the
# outro downbeat at 98.86 s brings the quiet piano pulse; the score then fades into a reverb tail
# (the recording itself stops dead at 113.2 s, so it never reaches its own end).
EDIT = [(0, 2.85), (f(6.0), 0.85), (f(32.0), 98.86)]
FADE = (35.9, 38.1)  # dry music fades out here; the tail rings on
TAIL_FROM = 34.6  # reverb send opens here
# Stereo position of the clicked word in each recorded film (x of the word across the frame).
PAN = {"tos": 0.38, "sintel": 0.24, "ed": 0.07}


def review(t):
    """Promo time t on the review page → film seconds (that passage is stretched in the film)."""
    return 22.0 + (t - 8.78) * (26.6 - 22.0) / (12.35 - 8.78)


def cues():
    c = []

    def add(name, at, hit_ms, length, db, action, pan=0.0, speed=1.0, start=0.0):
        c.append(st.Cue(name, f(at), hit_ms, start, length, db, action, pan=pan, speed=speed))

    # Select the phrase: press and release, the pause.
    add(k("click_002"), 0.36, 0.1, 0.012, -24, "Pointer press on the subtitle", pan=-0.15)
    add(k("click_003"), 0.97, 0.1, 0.007, -24, "Pointer release", pan=0.05)
    add(k("tick_002"), 1.15, 0.6, 0.02, -27, "Video pauses")
    # The line lifts to the middle; answers rack into focus.
    add(str(WHOOSH), 1.92, 354, 0.887, -27, "Phrase lifts", speed=1.15)
    for i, at in enumerate((2.45, 3.4, 4.35)):
        add(k("pluck_001"), at, 1.8, 0.1, -27 - i, f"Answer row {i + 1} arrives")
    # Answers fold into the card.
    add(str(WHOOSH), 7.17, 354, 0.887, -28, "Answers fold into the card", speed=1.35)
    add(k("drop_002"), 7.3, 0.5, 0.188, -27, "Card opens")
    # Language switch and back.
    add(k("switch_002"), 9.55, 1.4, 0.608, -25, "Explanation switches language")
    add(k("switch_005"), 10.45, 3.8, 0.609, -26, "Switches back")
    # Sintel: a real recording. The click, the card; then what the AI was given.
    add(str(WHOOSH), 10.98, 354, 0.887, -30, "Cut to Sintel", speed=1.3)
    add(k("click_002"), 11.71, 0.1, 0.012, -22, "Click on kindred", pan=PAN["sintel"])
    add(k("drop_002"), 11.95, 0.5, 0.188, -26, "Card in Sintel", pan=PAN["sintel"])
    add(str(WHOOSH), 12.55, 354, 0.887, -33, "Camera moves in to the card", speed=0.85)
    add(k("tick_002"), 12.78, 0.6, 0.02, -26, "Title chip: Sintel", pan=-0.5)
    add(k("pluck_001"), 13.58, 1.8, 0.1, -25, "Answer words from the title light up", pan=0.1)
    add(k("tick_002"), 15.38, 0.6, 0.02, -26, "The line before appears", pan=-0.5)
    add(k("pluck_001"), 16.18, 1.8, 0.1, -25, "Answer word from that line lights up", pan=0.1, speed=1.12)
    add(str(WHOOSH), 18.0, 354, 0.887, -33, "Closer on the explanation", speed=0.8)
    add(str(WHOOSH), 20.55, 354, 0.887, -32, "Camera back out", speed=1.1)
    # Save with S on the real card.
    add(k("click_002"), 21.24, 0.1, 0.012, -22, "S pressed")
    add(k("confirmation_001"), 21.27, 0.7, 0.29, -23, "Saved")
    # Raspberry flood, arriving with the bass entrance.
    add(str(WHOOSH), 22.0, 354, 0.887, -19, "Flood fills the frame", speed=0.9)
    # Review and Anki.
    add(k("click_003"), review(10.16), 0.1, 0.007, -22, "Got it", pan=0.1)
    add(str(WHOOSH), review(10.63), 354, 0.887, -30, "Phrase list slides in", speed=1.4, pan=0.2)
    add(k("click_002"), review(11.28), 0.1, 0.012, -22, "Send to Anki", pan=-0.35)
    add(k("confirmation_002"), review(11.62), 0.2, 0.539, -23, "Sent")
    add(str(WHOOSH), review(12.28), 354, 0.887, -25, "List leaves upward", speed=1.25)
    # Other films: the pointer clicks the word, the card arrives.
    for i, film in enumerate(("tos", "ed")):
        shot = 26.8 + 1.85 * i
        add(k("click_002"), shot + 0.71, 0.1, 0.012, -22, f"Click in {film}", pan=PAN[film])
        add(k("drop_002"), shot + 0.95, 0.5, 0.188, -26, f"Card in {film}", pan=PAN[film])
    add(str(WHOOSH), 30.45, 354, 0.887, -26, "Montage ends", speed=1.2, pan=-0.3)
    add(str(WHOOSH), 30.6, 354, 0.887, -31, "Logos pass", speed=0.8, pan=0.3)
    # The mascot: looks left, right, into the lens; the brow curls into the "?"; the logo.
    add(k("drop_002"), 32.02, 0.5, 0.188, -27, "Face appears")
    add(k("tick_002"), 32.52, 0.6, 0.02, -30, "Glance left", pan=-0.45)
    add(k("tick_002"), 33.27, 0.6, 0.02, -30, "Glance right", pan=0.45)
    add(k("question_003"), 35.0, 47.2, 0.33, -20, "Brow curls into the question mark")
    add(str(WHOOSH), 36.15, 354, 0.887, -32, "Face moves into the logo", speed=1.3, pan=0.25)
    return c


def ending(bed):
    """Fade the dry music and let it ring out in a soft synthetic hall instead of stopping."""
    rate = st.RATE
    n = len(bed)
    t = np.arange(n) / rate
    a, b = FADE
    x = np.clip((t - a) / (b - a), 0, 1)
    dry_env = (np.cos(np.pi * x) * 0.5 + 0.5)[:, None]
    send = np.clip((t - TAIL_FROM) / 0.8, 0, 1)[:, None] * dry_env
    rng = np.random.default_rng(7)
    m = round(2.6 * rate)
    ti = np.arange(m) / rate
    ir = rng.standard_normal((m, 2)) * np.exp(-ti / 0.42)[:, None]
    ir[: round(0.012 * rate)] = 0  # pre-delay
    kern = np.ones(24) / 24  # gentle low-pass: a darker tail
    ir = np.stack([np.convolve(ir[:, ch], kern, "same") for ch in (0, 1)], axis=1)
    ir /= np.sqrt(np.sum(ir**2, axis=0, keepdims=True))
    src = bed * send
    size = 1 << int(np.ceil(np.log2(n + m)))
    wet = np.stack(
        [np.fft.irfft(np.fft.rfft(src[:, ch], size) * np.fft.rfft(ir[:, ch], size), size)[:n] for ch in (0, 1)],
        axis=1,
    )
    return (bed * dry_env + 0.2 * wet).astype("f4")


def main():
    lang = sys.argv[1] if len(sys.argv) > 1 else "en"
    picture = OUT / f"film-{lang}.mp4"
    out = OUT / f"whatchasay-film-{lang}.mp4"
    log = OUT / f"film-{lang}-cues.json"
    for p in (out, log):
        if p.exists():
            p.unlink()
    bed = ending(st.music_cut(str(MUSIC), EDIT, SECONDS, fps=FPS))
    result = st.finish(str(picture), str(out), SECONDS, FPS, bed, cues=cues(), fade=0.4, lufs=-14.5, log=str(log))
    print(json.dumps(result, indent=2, default=str) if result is not None else out)


if __name__ == "__main__":
    main()
