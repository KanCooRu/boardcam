"""Bake the base-outfit motion films (idle, attack, run) into frame-stepped sprite sheets.

Source: one animated transparent WebP per class and clip, 256x256 frames at 15 fps
(<class>-idle.webp and <class>-run.webp loop, <class>-attack.webp plays once).
An animated <img> cannot be restarted on every swing, so each clip is cut into a grid sheet
that hero-motion.js steps through on the combat clock, like the skill-film cels.

Every frame of a clip is cropped to the same union box (the clip keeps its own registration),
and the feet and body height are registered against the base rig's resting pose
(SKIN_RIGS['<class>-0'] body pose 0), so the films stand exactly where the old painting stood.

Outputs:
  dist/client/assets/hero-motion/<class>-<clip>.webp   grid sheets, at most 4096px wide
  dist/client/assets/hero-motion/films.js              HERO_FILMS geometry table

Usage:  python3 tools/bake-hero-motion.py <folder with the 15 animated WebPs> [quality]
"""
import json
import sys
from pathlib import Path
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
CLIENT = ROOT / 'dist' / 'client'
OUT = CLIENT / 'assets' / 'hero-motion'
CLASSES = ['warrior', 'shadow', 'paladin', 'mage', 'archer']
CLIPS = ['idle', 'attack', 'run']
FRAME_MS = 1000 / 15
# First frame that leaves the resting stance, and the painted contact (blade meets target,
# mace lands, staff thrust, arrow loosed). The combat clock pins this frame to its hit time.
ATTACK_KEYS = {'warrior': (7, 19), 'shadow': (4, 11), 'paladin': (4, 16), 'mage': (5, 18), 'archer': (2, 12)}
RIG_FEET = 481  # all base rigs stand on y=481 of their 512-unit cell
MAX_WIDTH = 4096


def frames(path):
    """Decode an animated WebP to RGBA frames, one per 1/15 s (held frames are repeated)."""
    im = Image.open(path)
    out = []
    for i in range(im.n_frames):
        im.seek(i)
        hold = max(1, round((im.info.get('duration') or FRAME_MS) / FRAME_MS))
        frame = crisp(im.convert('RGBA'))
        out.extend([frame] * hold)
    return out


def crisp(frame):
    """A light unsharp mask on colour only: the 256px films are shown up to 1.8x on 3x phones."""
    rgb = frame.convert('RGB').filter(ImageFilter.UnsharpMask(radius=1, percent=45, threshold=2))
    rgb.putalpha(frame.getchannel('A'))
    return rgb


def solid(frame, cut=24):
    return frame.getchannel('A').point(lambda a: 255 if a > cut else 0)


def union(images, cut=1):
    boxes = [solid(f, cut).getbbox() for f in images]
    boxes = [b for b in boxes if b]
    return (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))


def rig_rest(job):
    src = (CLIENT.parents[1] / 'web/client/skin-rigs.js').read_text(encoding='utf-8')
    rigs = json.loads(src[src.index('{'):src.rindex('}') + 1])
    sx, sy, w, h, dx, dy = rigs[job + '-0']['body'][0]
    image = Image.open(CLIENT / 'assets' / 'hero-rigs' / (job + '-0.webp')).convert('RGBA')
    b = solid(image.crop((sx, sy, sx + w, sy + h))).getbbox()
    return (b[0] + dx, b[1] + dy, b[2] + dx, b[3] + dy)


def tip(frame, band=None):
    """Forward-most painted point (staff orb, bow, blade tip), optionally inside a height band."""
    mask = solid(frame, 96)
    box = mask.getbbox()
    top, bottom = band if band else (box[1], box[3])
    px = mask.load()
    for x in range(box[2] - 1, box[0] - 1, -1):
        ys = [y for y in range(int(top), int(bottom)) if px[x, y]]
        if len(ys) >= 2:
            return [x, sum(ys) / len(ys)]
    return [box[2], (top + bottom) / 2]


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    source = Path(sys.argv[1])
    quality = int(sys.argv[2]) if len(sys.argv) > 2 else 86
    OUT.mkdir(parents=True, exist_ok=True)
    table = {}
    total = 0
    for job in CLASSES:
        clips = {name: frames(source / f'{job}-{name}.webp') for name in CLIPS}
        rest = rig_rest(job)
        idle0 = solid(clips['idle'][0]).getbbox()
        scale = (rest[3] - rest[1]) / (idle0[3] - idle0[1])
        entry = {
            'scale': round(scale, 4),
            'x': round((rest[0] + rest[2]) / 2 - (idle0[0] + idle0[2]) / 2 * scale, 2),
            'y': round(RIG_FEET - idle0[3] * scale, 2),
        }
        for name, images in clips.items():
            x0, y0, x1, y1 = union(images)
            x0, y0 = max(0, x0 - 1), max(0, y0 - 1)
            x1, y1 = min(images[0].width, x1 + 1), min(images[0].height, y1 + 1)
            w, h = x1 - x0, y1 - y0
            cols = min(len(images), MAX_WIDTH // w)
            rows = -(-len(images) // cols)
            sheet = Image.new('RGBA', (cols * w, rows * h), (0, 0, 0, 0))
            for i, frame in enumerate(images):
                sheet.paste(frame.crop((x0, y0, x1, y1)), ((i % cols) * w, (i // cols) * h))
            path = OUT / f'{job}-{name}.webp'
            sheet.save(path, 'WEBP', quality=quality, alpha_quality=92, method=6)
            total += path.stat().st_size
            clip = {'count': len(images), 'cols': cols, 'w': w, 'h': h, 'ox': x0, 'oy': y0,
                    'fps': 15, 'bytes': path.stat().st_size}
            if name == 'attack':
                start, contact = ATTACK_KEYS[job]
                frame = images[contact]
                box = solid(frame).getbbox()
                band = (box[1] + (box[3] - box[1]) * .2, box[1] + (box[3] - box[1]) * .6) if job == 'archer' else None
                clip.update(start=start, contact=contact, tip=[round(v, 1) for v in tip(frame, band)])
            entry[name] = clip
            print(f'{job}-{name}: {len(images)} frames {w}x{h} grid {cols}x{rows} -> {sheet.width}x{sheet.height} {path.stat().st_size // 1024} KB')
        table[job] = entry
    js = '// Generated by tools/bake-hero-motion.py. Frame boxes are in the 256px source frame;\n' \
         '// scale/x/y place that frame in the 512-unit rig cell of SKIN_RIGS[<class>-0].\n' \
         'const HERO_FILMS=' + json.dumps(table, separators=(',', ':')) + ';\n'
    (OUT / 'films.js').write_text(js, encoding='utf-8')
    print(f'total {total / 1048576:.2f} MB')


if __name__ == '__main__':
    main()
