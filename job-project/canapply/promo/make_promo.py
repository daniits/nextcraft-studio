"""CanApply promo reel: 1080x1920, 30 fps, voice + captions + sound effects.

    python make_promo.py                      # uses voice-tts/line01.wav … line11.wav (guide voice)
    python make_promo.py --lang hi --no-music [voice.mp3]  # Hindi: script-hi.txt, captions and screen text in Hindi
    python make_promo.py voice.mp3            # one recording of the whole script.txt (e.g. ElevenLabs);
                                              # it is split into the 11 lines at the longest pauses
Outputs: canapply-promo.mp4 (voice + music + effects), canapply-promo-voice-only.mp4 (for Instagram's
trending audio), canapply-promo-cover.png.
"""
import math
import subprocess
import sys
import wave
from pathlib import Path

import imageio_ffmpeg
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
W, H, FPS, SR = 1080, 1920, 30, 48000
SHOTS = HERE / "shots"
LOGO = HERE.parent / "frontend" / "public" / "logo-mark.png"

INK = (7, 6, 26)
BRAND = (100, 102, 237)
MINT = (45, 212, 164)
RED = (251, 96, 112)
WHITE = (240, 243, 250)
MUTED = (150, 160, 185)
YELLOW = (255, 214, 90)

FONTS = Path("C:/Windows/Fonts")


def F(name, size):
    for n in (name, "segoeuib.ttf", "arialbd.ttf"):
        p = FONTS / n
        if p.exists():
            return ImageFont.truetype(str(p), size)
    return ImageFont.load_default(size)


F_BLACK = lambda s: F("seguibl.ttf", s)  # noqa: E731
F_BOLD = lambda s: F("segoeuib.ttf", s)  # noqa: E731
F_SEMI = lambda s: F("seguisb.ttf", s)  # noqa: E731
F_REG = lambda s: F("segoeui.ttf", s)  # noqa: E731

LANG = "hi" if "--lang" in sys.argv and sys.argv[sys.argv.index("--lang") + 1] == "hi" else "en"
SUFFIX = "" if LANG == "en" else f"-{LANG}"
NO_MUSIC = "--no-music" in sys.argv
SCRIPT_FILE = "script.txt" if LANG == "en" else f"script-{LANG}.txt"
SCRIPT = [l.strip() for l in (HERE / SCRIPT_FILE).read_text(encoding="utf-8").splitlines() if l.strip()]

TEXTS = {
    "en": {
        "applied": "I applied to", "from": "from Pakistan", "nochance": "Most never had a chance.",
        "received": "Received 12 minutes after applying",
        "built": "So I built an", "smarter": "that applies smarter.",
        "s1": "9 sources. Every night.", "s2": "Can I apply from Pakistan?", "s3": "It shows the exact reason",
        "s4": "Scored on my real skills", "s5": "Nothing sent until I approve",
        "want1": "Want it for your", "want2": "job search?", "comment": "Comment",
        "send": "and I'll send you early access",
    },
    "hi": {
        "applied": "Maine apply kiya", "from": "Pakistan se", "nochance": "Zyada tar mein chance hi nahi tha.",
        "received": "Apply karne ke 12 minute baad aaya",
        "built": "To maine banaya ek", "smarter": "jo smart tareeke se apply kare.",
        "s1": "9 sources. Har raat.", "s2": "Kya Pakistan se apply ho sakta hai?", "s3": "Exact wajah dikhata hai",
        "s4": "Meri asli skills par score", "s5": "Approval ke bina kuch send nahi",
        "want1": "Aap ko bhi chahiye", "want2": "apni job search ke liye?", "comment": "Comment karein",
        "send": "main early access bhej dunga",
    },
}
TX = TEXTS[LANG]


# ---------------------------------------------------------------- audio

def read_wav(path):
    with wave.open(str(path)) as w:
        x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
        if w.getnchannels() == 2:
            x = x.reshape(-1, 2).mean(axis=1)
        sr = w.getframerate()
    if sr != SR:
        x = np.interp(np.linspace(0, len(x), int(len(x) * SR / sr), endpoint=False), np.arange(len(x)), x)
    return x.astype(np.float32)


def decode(path):
    """Any audio file -> mono float32 at SR, via ffmpeg."""
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    raw = subprocess.run([ff, "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR), "-f", "s16le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768


def trim(x, thr=0.012):
    idx = np.where(np.abs(x) > thr)[0]
    return x[idx[0]: idx[-1] + 1] if len(idx) else x


def split_into_lines(x, n):
    """Cuts one recording into n lines at the n-1 longest pauses."""
    x = trim(x)
    win = int(0.02 * SR)
    env = np.abs(x[: len(x) // win * win]).reshape(-1, win).max(axis=1)
    quiet = env < 0.015
    gaps, start = [], None
    for i, q in enumerate(quiet):
        if q and start is None:
            start = i
        if not q and start is not None:
            gaps.append((i - start, start, i))
            start = None
    cuts = sorted(sorted(gaps, reverse=True)[: n - 1], key=lambda g: g[1])
    pieces, prev = [], 0
    for _, a, b in cuts:
        mid = (a + b) // 2 * win
        pieces.append(trim(x[prev:mid]))
        prev = mid
    pieces.append(trim(x[prev:]))
    return pieces


def env(n, a, r):
    t = np.arange(n) / SR
    return np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) / r)


rng = np.random.default_rng(5)


def lowpass(x, cutoff):
    cutoff = np.broadcast_to(np.asarray(cutoff, dtype=np.float64), x.shape)
    a = 1 - np.exp(-2 * np.pi * cutoff / SR)
    y, acc = np.empty_like(x), 0.0
    for i in range(len(x)):
        acc += a[i] * (x[i] - acc)
        y[i] = acc
    return y


def whoosh(length=0.45, gain=0.35):
    n = int(length * SR)
    noise = rng.standard_normal(n)
    x = lowpass(noise, np.linspace(500, 6000, n)) - lowpass(noise, np.linspace(120, 1500, n))
    return x * np.sin(np.linspace(0, np.pi, n)) ** 2 * gain / (np.abs(x).max() + 1e-9)


def thump(gain=0.8):
    n = int(0.35 * SR)
    t = np.arange(n) / SR
    f = 45 + 120 * np.exp(-t * 28)
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.002, 0.11) + rng.standard_normal(n) * env(n, 0.0005, 0.008) * 0.4) * gain


def tick(gain=0.25, freq=2200):
    n = int(0.06 * SR)
    return np.sin(2 * np.pi * freq * np.arange(n) / SR) * env(n, 0.001, 0.012) * gain


def ding(gain=0.35):
    n = int(1.0 * SR)
    t = np.arange(n) / SR
    return sum(np.sin(2 * np.pi * f * t) * a for f, a in ((988, 1), (1480, 0.5))) * env(n, 0.003, 0.3) * gain / 1.5


def music_bed(total, bpm=100):
    """Quiet pad + soft kick and hats, so the voice stays on top."""
    n = int(total * SR)
    t = np.arange(n) / SR
    chords = [(110, 164.8, 220, 261.6), (98, 146.8, 196, 246.9), (87.3, 130.8, 174.6, 220), (98, 146.8, 196, 246.9)]
    bar = 4 * 60 / bpm
    pad = np.zeros(n, np.float32)
    for i in range(int(total / bar) + 1):
        a, b = int(i * bar * SR), min(n, int((i + 1) * bar * SR))
        if a >= n:
            break
        tt = t[a:b]
        pad[a:b] = sum(np.sin(2 * np.pi * f * tt + k) for k, f in enumerate(chords[i % 4])) / 4
    pad *= 0.05
    beat = 60 / bpm
    for i in range(int(total / beat)):
        at = int(i * beat * SR)
        k = thump(0.22)
        pad[at: at + len(k)] += k[: n - at]
        h = rng.standard_normal(int(0.03 * SR)) * env(int(0.03 * SR), 0.0005, 0.008) * 0.05
        hh = int((i + 0.5) * beat * SR)
        pad[hh: hh + len(h)] += h[: max(0, n - hh)]
    fade = np.minimum(1, np.minimum(t / 1.5, (total - t) / 1.5))
    return pad * fade


def place(track, sound, at):
    i = int(at * SR)
    if i >= len(track):
        return
    e = min(len(track), i + len(sound))
    track[i:e] += sound[: e - i]


def write_wav(path, x):
    x = np.clip(x, -1, 1)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((x * 32767).astype(np.int16).tobytes())


# ---------------------------------------------------------------- drawing helpers

def make_bg():
    bg = Image.new("RGB", (W, H), INK)
    glow = Image.new("RGB", (W, H), (0, 0, 0))
    d = ImageDraw.Draw(glow)
    d.ellipse((-300, -200, 700, 800), fill=(40, 42, 120))
    d.ellipse((500, 1200, 1400, 2100), fill=(10, 80, 70))
    glow = glow.filter(ImageFilter.GaussianBlur(220))
    return Image.blend(bg, glow, 0.55)


BG = make_bg()


def ease(x):
    x = max(0.0, min(1.0, x))
    return 1 - (1 - x) ** 3


def back(x, s=1.7):
    x = max(0.0, min(1.0, x)) - 1
    return x * x * ((s + 1) * x + s) + 1


def text_center(d, y, txt, font, fill, stroke=0, sfill=(0, 0, 0)):
    w = d.textlength(txt, font=font)
    while w > W - 100 and font.size > 20:
        font = font.font_variant(size=int(font.size * 0.94))
        w = d.textlength(txt, font=font)
    d.text(((W - w) / 2, y), txt, font=font, fill=fill, stroke_width=stroke, stroke_fill=sfill)


def text_layer(txt, font, fill, stroke=0):
    l, t, r, b = font.getbbox(txt, stroke_width=stroke)
    img = Image.new("RGBA", (r - l + 20, b - t + 20), (0, 0, 0, 0))
    ImageDraw.Draw(img).text((10 - l, 10 - t), txt, font=font, fill=fill, stroke_width=stroke, stroke_fill=(0, 0, 0))
    return img


def paste_center(frame, img, cx, cy, alpha=1.0, scale=1.0, rot=0.0):
    if alpha <= 0:
        return
    if scale != 1.0:
        img = img.resize((max(1, int(img.width * scale)), max(1, int(img.height * scale))), Image.LANCZOS)
    if rot:
        img = img.rotate(rot, resample=Image.BICUBIC, expand=True)
    if alpha < 1:
        a = img.getchannel("A").point(lambda v: int(v * alpha))
        img = img.copy()
        img.putalpha(a)
    frame.paste(img, (int(cx - img.width / 2), int(cy - img.height / 2)), img)


def rounded_panel(img, radius=28, border=(255, 255, 255, 40)):
    mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, img.width - 1, img.height - 1), radius=radius, fill=255)
    out = Image.new("RGBA", img.size, (0, 0, 0, 0))
    out.paste(img.convert("RGB"), (0, 0), mask)
    ImageDraw.Draw(out).rounded_rectangle((0, 0, img.width - 1, img.height - 1), radius=radius, outline=border, width=3)
    return out


def chip(d, x, y, txt, font, fg, bg, pad=(26, 14), radius=40):
    w = d.textlength(txt, font=font)
    l, t, r, b = font.getbbox(txt)
    d.rounded_rectangle((x, y, x + w + pad[0] * 2, y + (b - t) + pad[1] * 2 + 6), radius=radius, fill=bg)
    d.text((x + pad[0], y + pad[1] - t + 3), txt, font=font, fill=fg)
    return w + pad[0] * 2


# ---------------------------------------------------------------- captions

CAP_FONT = F_BLACK(70)


def caption_chunks(line, dur, size=3):
    words = line.split()
    chunks = [" ".join(words[i:i + size]) for i in range(0, len(words), size)]
    weights = [len(c) + 4 for c in chunks]
    tot = sum(weights)
    out, t = [], 0.0
    for c, w in zip(chunks, weights):
        out.append((t, t + dur * w / tot, c))
        t += dur * w / tot
    return out


def draw_caption(frame, chunks, t):
    for a, b, c in chunks:
        if a <= t < b:
            p = ease((t - a) / 0.12)
            layer = text_layer(c.upper(), CAP_FONT, WHITE, stroke=7)
            if layer.width > W - 80:
                layer = layer.resize((W - 80, int(layer.height * (W - 80) / layer.width)), Image.LANCZOS)
            paste_center(frame, layer, W / 2, 1640, alpha=p, scale=0.9 + 0.1 * back(p))
            return


# ---------------------------------------------------------------- scenes
# each scene: draw(frame, t, dur) with t in seconds from scene start

def s_hook(frame, t, dur):
    d = ImageDraw.Draw(frame)
    a = ease(t / 0.4)
    text_center(d, 430, TX["applied"], F_BOLD(78), tuple(int(c * a) for c in WHITE))
    n = int(min(1, t / 1.2) * 20)
    big = text_layer(f"{n}+ JOBS", F_BLACK(185), MINT)
    paste_center(frame, big, W / 2, 680, alpha=ease(t / 0.3), scale=0.6 + 0.4 * back(t / 0.5))
    text_center(d, 830, TX["from"], F_BOLD(78), tuple(int(c * ease((t - 0.5) / 0.4)) for c in WHITE))
    if t > dur * 0.55:
        p = ease((t - dur * 0.55) / 0.35)
        layer = text_layer(TX["nochance"], F_BOLD(60), RED)
        if layer.width > W - 80:
            layer = layer.resize((W - 80, int(layer.height * (W - 80) / layer.width)), Image.LANCZOS)
        paste_center(frame, layer, W / 2, 1060, alpha=p, scale=0.95 + 0.05 * p)


STAMPS = ["US ONLY", "UK RIGHT TO WORK", "NO VISA SPONSORSHIP"]


def s_walls(frame, t, dur):
    d = ImageDraw.Draw(frame)
    card = (110, 360, 970, 1360)
    d.rounded_rectangle(card, radius=36, fill=(236, 238, 246))
    d.text((160, 410), "Senior Full-Stack Engineer", font=F_BOLD(52), fill=(30, 32, 50))
    d.text((160, 480), "Remote · Full-time", font=F_REG(36), fill=(90, 96, 120))
    rngl = np.random.default_rng(3)
    for i in range(14):
        y = 570 + i * 52
        w = int(rngl.uniform(420, 760))
        d.rounded_rectangle((160, y, 160 + w, y + 22), radius=11, fill=(200, 204, 220))
    for k, s in enumerate(STAMPS):
        start = dur * (0.08 + 0.27 * k)
        if t < start:
            continue
        p = (t - start) / 0.25
        layer = text_layer(s, F_BLACK(70 if len(s) < 12 else 58), RED)
        box = Image.new("RGBA", (layer.width + 50, layer.height + 30), (0, 0, 0, 0))
        ImageDraw.Draw(box).rounded_rectangle((3, 3, box.width - 4, box.height - 4), radius=16, outline=RED, width=8)
        box.paste(layer, (25, 15), layer)
        paste_center(frame, box, W / 2, 640 + k * 230, alpha=min(1, p * 2), scale=1.6 - 0.6 * ease(p), rot=(-8, 6, -4)[k])


def s_rejected(frame, t, dur):
    d = ImageDraw.Draw(frame)
    y0 = 520 - 60 * (1 - ease(t / 0.4))
    d.rounded_rectangle((110, y0, 970, y0 + 470), radius=36, fill=(28, 30, 54), outline=(255, 255, 255, 30), width=2)
    d.text((160, y0 + 50), "Your application", font=F_BOLD(46), fill=WHITE)
    d.text((160, y0 + 130), "Unfortunately, we will not", font=F_REG(40), fill=MUTED)
    d.text((160, y0 + 185), "be moving forward with", font=F_REG(40), fill=MUTED)
    d.text((160, y0 + 240), "your application…", font=F_REG(40), fill=MUTED)
    d.text((160, y0 + 350), TX["received"], font=F_SEMI(34), fill=RED)
    p = ease((t - 0.3) / 0.3)
    layer = text_layer("REJECTED", F_BLACK(150), RED)
    paste_center(frame, layer, W / 2, 1180, alpha=p, scale=1.4 - 0.4 * back(p))


def s_turn(frame, t, dur):
    d = ImageDraw.Draw(frame)
    text_center(d, 520, TX["built"], F_BOLD(80), tuple(int(c * ease(t / 0.35)) for c in WHITE))
    p = ease((t - 0.35) / 0.4)
    layer = text_layer("AI AGENT", F_BLACK(210), MINT)
    paste_center(frame, layer, W / 2, 760, alpha=p, scale=0.7 + 0.3 * back((t - 0.35) / 0.5))
    if LOGO.exists():
        lg = Image.open(LOGO).convert("RGBA")
        lg.thumbnail((260, 260))
        pp = ease((t - 0.9) / 0.5)
        paste_center(frame, lg, W / 2, 1060, alpha=pp, scale=0.5 + 0.5 * back((t - 0.9) / 0.6))
    if t > 1.4:
        text_center(d, 1220, TX["smarter"], F_BOLD(64), tuple(int(c * ease((t - 1.4) / 0.4)) for c in WHITE))


_cache: dict[str, Image.Image] = {}


def shot(name):
    if name not in _cache:
        _cache[name] = Image.open(SHOTS / f"{name}.png").convert("RGB")
    return _cache[name]


PANEL = (40, 560, 1040, 1185)  # 1000 x 625 (16:10, like the screenshots)


def screen_scene(name, label, step, end_crop, highlight=None):
    """end_crop / highlight are in 1440x900 page coordinates (screenshots are 2x)."""
    def draw(frame, t, dur):
        img = shot(name)
        k = img.width / 1440
        p = ease((t - 0.25) / max(0.8, dur * 0.55))
        x0, y0, x1, y1 = (0, 0, 1440, 900)
        ex0, ey0, ex1, ey1 = end_crop
        cx0, cy0 = x0 + (ex0 - x0) * p, y0 + (ey0 - y0) * p
        cx1, cy1 = x1 + (ex1 - x1) * p, y1 + (ey1 - y1) * p
        crop = img.crop((int(cx0 * k), int(cy0 * k), int(cx1 * k), int(cy1 * k)))
        pw, ph = PANEL[2] - PANEL[0], PANEL[3] - PANEL[1]
        crop = crop.resize((pw, ph), Image.LANCZOS)
        enter = ease(t / 0.35)
        panel = rounded_panel(crop)
        frame.paste(panel, (PANEL[0], int(PANEL[1] + 80 * (1 - enter))), panel)
        d = ImageDraw.Draw(frame, "RGBA")
        # step label and title
        w = chip(d, 80, 300, f"STEP {step}", F_BOLD(34), INK, MINT)
        title = text_layer(label, F_BLACK(70), WHITE)
        if title.width > W - 160:
            title = title.resize((W - 160, int(title.height * (W - 160) / title.width)), Image.LANCZOS)
        frame.paste(title, (70, 370), title)
        if highlight and p > 0.85:
            hx0, hy0, hx1, hy1 = highlight
            sx, sy = pw / (cx1 - cx0), ph / (cy1 - cy0)
            rx0, ry0 = PANEL[0] + (hx0 - cx0) * sx, PANEL[1] + (hy0 - cy0) * sy
            rx1, ry1 = PANEL[0] + (hx1 - cx0) * sx, PANEL[1] + (hy1 - cy0) * sy
            rx0, rx1 = max(PANEL[0] + 14, rx0), min(PANEL[2] - 14, rx1)
            ry0, ry1 = max(PANEL[1] + 14, ry0), min(PANEL[3] - 14, ry1)
            pulse = 0.5 + 0.5 * math.sin(t * 7)
            d.rounded_rectangle((rx0 - 10, ry0 - 10, rx1 + 10, ry1 + 10), radius=16,
                                outline=(*YELLOW, int(150 + 105 * pulse)), width=7)
    return draw


def s_stack(frame, t, dur):
    d = ImageDraw.Draw(frame)
    if LOGO.exists():
        lg = Image.open(LOGO).convert("RGBA")
        lg.thumbnail((200, 200))
        paste_center(frame, lg, W / 2, 420, alpha=ease(t / 0.4), scale=0.6 + 0.4 * back(t / 0.5))
    name = text_layer("CanApply", F_BLACK(150), WHITE)
    paste_center(frame, name, W / 2, 620, alpha=ease((t - 0.2) / 0.4))
    text_center(d, 720, "Know before you apply.", F_SEMI(50), MUTED)
    items = ["Python", "FastAPI", "Next.js", "TypeScript", "PostgreSQL", "AI agents"]
    for i, s in enumerate(items):
        p = ease((t - 0.5 - i * 0.18) / 0.3)
        if p <= 0:
            continue
        col, row = i % 2, i // 2
        x = 150 + col * 420
        y = 880 + row * 140 - 30 * (1 - p)
        d.rounded_rectangle((x, y, x + 360, y + 100), radius=26, fill=(30, 32, 64), outline=(*MINT, int(255 * p)), width=3)
        tw = d.textlength(s, font=F_BOLD(46))
        d.text((x + (360 - tw) / 2, y + 22), s, font=F_BOLD(46), fill=WHITE)


def s_cta(frame, t, dur):
    d = ImageDraw.Draw(frame)
    text_center(d, 470, TX["want1"], F_BOLD(76), WHITE)
    text_center(d, 560, TX["want2"], F_BOLD(76), WHITE)
    p = ease((t - 0.4) / 0.35)
    box = Image.new("RGBA", (760, 260), (0, 0, 0, 0))
    bd = ImageDraw.Draw(box)
    bd.rounded_rectangle((0, 0, 759, 259), radius=48, fill=MINT)
    lw = bd.textlength("APPLY", font=F_BLACK(170))
    bd.text(((760 - lw) / 2, 18), "APPLY", font=F_BLACK(170), fill=INK)
    text_center(d, 720, TX["comment"], F_SEMI(56), tuple(int(c * p) for c in MUTED))
    paste_center(frame, box, W / 2, 940, alpha=p, scale=0.7 + 0.3 * back((t - 0.4) / 0.5) + 0.02 * math.sin(t * 6))
    text_center(d, 1110, TX["send"], F_SEMI(48), tuple(int(c * ease((t - 0.9) / 0.4)) for c in WHITE))
    if t > 1.4:
        a = ease((t - 1.4) / 0.4)
        text_center(d, 1260, "Daniyal Khan", F_BOLD(52), tuple(int(c * a) for c in WHITE))
        text_center(d, 1330, "Full-Stack & AI Engineer · Lahore", F_REG(40), tuple(int(c * a) for c in MUTED))


SCENES = [
    s_hook,
    s_walls,
    s_rejected,
    s_turn,
    screen_scene("dashboard", TX["s1"], 1, (280, 160, 1160, 710)),
    screen_scene("jobs", TX["s2"], 2, (290, 230, 1090, 730), highlight=(300, 318, 1410, 412)),
    screen_scene("restricted-open", TX["s3"], 3, (300, 425, 1060, 900), highlight=(320, 856, 1000, 890)),
    screen_scene("jobs", TX["s4"], 4, (360, 225, 1440, 900), highlight=(1334, 622, 1398, 686)),
    screen_scene("outreach", TX["s5"], 5, (640, 400, 1440, 900), highlight=(722, 850, 868, 890)),
    s_stack,
    s_cta,
]


# ---------------------------------------------------------------- build

def build(voice_arg=None):
    if voice_arg:
        lines = split_into_lines(decode(voice_arg), len(SCRIPT))
    elif (HERE / f"voice-tts{SUFFIX}" / "line01.wav").exists():
        lines = [trim(read_wav(HERE / f"voice-tts{SUFFIX}" / f"line{i + 1:02d}.wav")) for i in range(len(SCRIPT))]
    else:  # no voice yet: give each line time to be read on screen
        lines = [np.zeros(int(SR * max(1.6, len(l) / 15)), np.float32) for l in SCRIPT]
    assert len(lines) == len(SCRIPT) == len(SCENES), "script, voice lines and scenes must match"

    lead, gap, tail = 0.35, 0.3, 1.6
    starts, durs, t = [], [], lead
    for i, x in enumerate(lines):
        d = len(x) / SR + gap
        if i == len(lines) - 1:
            d += tail
        starts.append(t if i else 0.0)
        durs.append(d + (lead if i == 0 else 0))
        t += len(x) / SR + gap
    total = sum(durs)

    voice = np.zeros(int(total * SR) + SR, np.float32)
    cur = lead
    for x in lines:
        place(voice, x, cur)
        cur += len(x) / SR + gap
    fx = np.zeros_like(voice)
    for i, s in enumerate(starts):
        place(fx, whoosh(0.4, 0.28), max(0, s - 0.15))
        if i == 1:
            for k in range(3):
                place(fx, thump(0.75), s + durs[1] * (0.08 + 0.27 * k))
        if i == 2:
            place(fx, thump(0.9), s + 0.3)
        if i in (4, 5, 6, 7, 8):
            place(fx, tick(0.25), s + 0.25)
            place(fx, ding(0.18), s + durs[i] * 0.65)
        if i == 10:
            place(fx, ding(0.35), s + 0.4)
    bed = music_bed(len(voice) / SR)[: len(voice)]
    voice_peak = np.abs(voice).max() + 1e-9
    voice = voice / voice_peak * 0.9
    mix = voice + fx * 0.8 + (0 if NO_MUSIC else bed * 0.6)
    mix /= max(1.0, np.abs(mix).max() / 0.95)
    only = voice + fx * 0.6
    only /= max(1.0, np.abs(only).max() / 0.95)
    write_wav(HERE / f"mix{SUFFIX}.wav", mix)
    write_wav(HERE / f"voice-fx{SUFFIX}.wav", only)

    ff = imageio_ffmpeg.get_ffmpeg_exe()
    silent = HERE / f"promo-silent{SUFFIX}.mp4"
    writer = imageio_ffmpeg.write_frames(str(silent), (W, H), fps=FPS, codec="libx264", pix_fmt_in="rgb24",
                                         pix_fmt_out="yuv420p", quality=8, macro_block_size=8)
    writer.send(None)
    caps = []
    cur = lead
    for i, x in enumerate(lines):
        caps.append([(a + cur, b + cur, c) for a, b, c in caption_chunks(SCRIPT[i], len(x) / SR)])
        cur += len(x) / SR + gap
    nframes = int(total * FPS)
    cover = None
    for fi in range(nframes):
        tg = fi / FPS
        si = max(i for i, s in enumerate(starts) if s <= tg)
        frame = BG.copy()
        SCENES[si](frame, tg - starts[si], durs[si])
        draw_caption(frame, [c for row in caps for c in row], tg)
        # progress bar
        d = ImageDraw.Draw(frame)
        d.rectangle((0, H - 10, int(W * tg / total), H), fill=MINT)
        if si == 0 and tg > 1.6 and cover is None:
            cover = frame.copy()
        writer.send(np.asarray(frame, dtype=np.uint8).tobytes())
    writer.close()
    (cover or frame).save(HERE / f"canapply-promo{SUFFIX}-cover.png")

    for wav, out in ((f"mix{SUFFIX}.wav", f"canapply-promo{SUFFIX}.mp4"), (f"voice-fx{SUFFIX}.wav", f"canapply-promo{SUFFIX}-voice-only.mp4")):
        subprocess.run([ff, "-y", "-v", "error", "-i", str(silent), "-i", str(HERE / wav), "-c:v", "copy", "-c:a", "aac",
                        "-b:a", "192k", "-shortest", "-movflags", "+faststart", str(HERE / out)], check=True)
        (HERE / wav).unlink()
    silent.unlink()
    print(f"made canapply-promo{SUFFIX}.mp4 ({total:.1f}s)")


if __name__ == "__main__":
    args = [a for i, a in enumerate(sys.argv[1:], 1) if not a.startswith("--") and sys.argv[i - 1] != "--lang"]
    build(args[0] if args else None)
