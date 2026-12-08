"""Pack the Unity painted layers into trimmed WebP atlases for the live game."""
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "unity/NebulaCombat/Assets/Art"
OUT = ROOT / "dist/client/assets/hero-rigs"
JOBS = ("warrior", "shadow", "paladin", "mage", "archer")
RANKS = (*range(6), "event")


def layers(key):
    if key == "warrior-0":
        part = dict(image="Sword.png", kind="sword", pivot=[31,21], angles=[33,-164,14,32],
                    hands=[[193,283],[231,145],[309,243],[222,292]],order=1)
        return ART, "Body", "Palm", [part]
    folder = ART / "Skins" / key
    rig = json.loads((folder / "rig.json").read_text())
    parts = rig["parts"]
    if rig.get("drawHands"):
        for part in parts:
            if part["kind"] == "bow":
                part.setdefault("drawHands",rig["drawHands"])
    return folder, "body", "palm", parts


def bake(key):
    folder, body, palm, parts = layers(key)
    sprites = {}
    offsets = {}
    groups = {}
    for group, prefix in (("body",body),("palm",palm)):
        groups[group] = []
        for i in range(4):
            name = f"{prefix}{i}"
            im = Image.open(folder / (name+".png")).convert("RGBA")
            assert im.size == (512,512), (key,name,im.size)
            box = im.getchannel("A").getbbox()
            if box:
                sprites[name] = im.crop(box)
                offsets[name] = box[:2]
            groups[group].append(name)
    for part in parts:
        im = Image.open(folder / part["image"]).convert("RGBA")
        assert im.getchannel("A").getbbox() and len(part["hands"])==len(part["angles"])==4
        sprites[part["image"]] = im
    # Sort tall pieces first. Transparent gutters keep neighbouring colours out of bilinear samples.
    width = max(1024,max(im.width+4 for im in sprites.values()))
    x,y,rowheight = 2,2,0
    rects = {}
    for name,im in sorted(sprites.items(),key=lambda entry:-entry[1].height):
        if x + im.width + 2 > width:
            x,y,rowheight = 2,y+rowheight+4,0
        rects[name] = [x,y,im.width,im.height]
        x += im.width+4
        rowheight = max(rowheight,im.height)
    sheet = Image.new("RGBA",(width,y+rowheight+2))
    for name,im in sprites.items():
        sheet.paste(im,tuple(rects[name][:2]))
    sheet.save(OUT / (key+".webp"),quality=92,alpha_quality=100,method=5)
    data = {group:[rects[n]+list(offsets[n]) if n in rects else None for n in names] for group,names in groups.items()}
    data["parts"] = [{**{k:v for k,v in part.items() if k not in ("image","rect")}, "rect":rects[part["image"]]} for part in parts]
    return data


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    rigs={f"{j}-{r}":bake(f"{j}-{r}") for j in JOBS for r in RANKS}
    # Keep one line per outfit so anchors and identities are easy to review in a source diff.
    entries = [json.dumps(k)+":"+json.dumps(v,separators=(",",":")) for k,v in rigs.items()]
    (ROOT/"web/client/skin-rigs.js").write_text("const SKIN_RIGS={\n"+",\n".join(entries)+"\n};\n")
