"""Pack the twelve painted, two-handed mining poses for the Star Mine."""
from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "art/miner-rig/mining-poses.webp"
OUTPUT = ROOT / "dist/client/assets/star-mine/miner-swing.webp"


def bake():
    with Image.open(SOURCE) as source:
        assert source.size == (1448, 1086) and source.mode == "RGBA"
        # The generated cutout contains a low-opacity studio matte. Keep the
        # antialiased fur and steel edges, with a fully clear game backdrop.
        alpha = source.getchannel("A").point(
            lambda value: max(0, min(255, round((value - 154) * 255 / 87)))
        )
        source.putalpha(alpha)
        sheet = Image.new("RGBA", (1440, 1080))
        for index in range(12):
            col, row = index % 4, index // 4
            x, y = col * 362, row * 362
            cel = source.crop((x, y, x + 362, y + 362))
            # The front boot shares the same registration mark in every cel.
            # A single uniform transform keeps boot, elbows, wrists and pick together.
            cel = cel.resize((297, 297), Image.Resampling.LANCZOS)
            sheet.alpha_composite(cel, (col * 360 + 56, row * 360 + 81))
        sheet.save(OUTPUT, quality=95, method=6, alpha_quality=100)


if __name__ == "__main__":
    bake()
