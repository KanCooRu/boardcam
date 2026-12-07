"""Bind the four Eclipse Court poses to the game's existing weapon compositor."""
from pathlib import Path
import json
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist/client"
ART = ROOT / "unity/NebulaCombat/Assets/Art/Skins"
# Painted fists measured on each 512x512 cel. Angles are degrees relative to each
# original weapon illustration, in the same local coordinate system as the base rigs.
WEAPONS = {
    "warrior": [("warrior-1", "sword", [[229,223],[160,60],[426,136],[196,287]], [-56,-142,12,38])],
    "shadow": [("shadow-0", "dagger", [[169,265],[159,187],[365,208],[120,287]], [3,24,-150,4]),
               ("shadow-0", "offhand", [[429,288],[443,236],[356,213],[406,435]], [-13,-15,-32,-26])],
    "paladin": [("paladin-0", "mace", [[178,276],[174,71],[408,160],[175,219]], [124,-141,8,96])],
    "mage": [("mage-0", "staff", [[337,192],[367,129],[441,171],[346,137]], [0,-24,61,10])],
    "archer": [("archer-1", "bow", [[330,209],[405,144],[411,140],[312,208]], [7,-2,3,8])],
}
DRAW_HANDS = [[214,288],[226,125],[177,119],[238,241]]


def bake(job, anchors):
    poses = Image.open(DIST / f"assets/season-outfits/{job}-combat.webp").convert("RGBA")
    # Upper half is the body, lower rim contains native weapons and hand occlusion.
    tiles = []
    palms, bodies, parts = [], [], []
    for i in range(4):
        pose = poses.crop((512*i, 0, 512*(i+1), 512))
        x, y = 512*(i%2), 512*(i//2)
        box = pose.getchannel('A').getbbox()
        # The body painting has the loose lock and cape tip on their own attachment layers.
        # Use the original cel bounds to keep its established grip and sole registration.
        body_paint = Image.open(ART / f"{job}-season2" / f"body{i}.png").convert("RGBA")
        cropped = body_paint.crop(box)
        tiles.append((x, y, cropped))
        bodies.append([x,y,*cropped.size,*box[:2]])
        mask=Image.new("L",pose.size)
        d=ImageDraw.Draw(mask)
        for _,_,hands,_ in anchors:
            hx,hy=hands[i]
            d.ellipse((hx-8,hy-8,hx+8,hy+8),fill=255)
        hand=Image.new("RGBA",pose.size)
        hand.paste(pose,mask=mask)
        box=hand.getchannel('A').getbbox()
        piece=hand.crop(box)
        palm_y=1026 if i<2 else 1030+max(palms[0][3], palms[1][3])
        tiles.append((x, palm_y, piece))
        palms.append([x,palm_y,*piece.size,*box[:2]])
    next_x=2
    weapon_y=max(y+h for x,y,w,h,ox,oy in palms)+4
    for source,kind,hands,angles in anchors:
        folder=ART/source
        template=next(p for p in json.loads((folder/"rig.json").read_text())["parts"] if p["kind"]==kind)
        piece=Image.open(folder/template["image"]).convert("RGBA")
        x,y=next_x,weapon_y
        tiles.append((x, y, piece))
        part={k:v for k,v in template.items() if k!="image"}
        part.update(hands=list(hands),angles=angles,rect=[x,y,*piece.size])
        if kind=="bow":
            part["drawHands"]=DRAW_HANDS
        parts.append(part)
        next_x+=piece.width+4
    extra = ART / f"{job}-season2" / "swing.json"
    if extra.is_file():
        first_row = max(y + tile.height for x,y,tile in tiles) + 4
        hand_row = first_row
        hand_tiles = []
        for index, stroke in enumerate(json.loads(extra.read_text()), start=4):
            slot = index - 4
            x = (slot % 2) * 512 + 2
            y = first_row + (slot // 2) * 516
            for group, records in (("body", bodies), ("palm", palms)):
                frame = Image.open(extra.parent / f"{group}{index}.png").convert("RGBA")
                bounds = frame.getchannel("A").getbbox()
                piece = frame.crop(bounds)
                if group == "body":
                    tiles.append((x, y, piece))
                    records.append([x,y,*piece.size,*bounds[:2]])
                    hand_row = max(hand_row, y + piece.height + 4)
                else:
                    hand_tiles.append((piece, bounds))
            parts[0]["hands"].append(stroke["grip"])
        x = 2
        for piece, bounds in hand_tiles:
            tiles.append((x, hand_row, piece))
            palms.append([x,hand_row,*piece.size,*bounds[:2]])
            x += piece.width + 4
    height=max(y+tile.height for x,y,tile in tiles)
    atlas=Image.new("RGBA",(1024,height))
    for x,y,tile in tiles:
        atlas.paste(tile,(x,y))
    atlas.save(DIST/f"assets/hero-rigs/{job}-season2.webp",quality=92,method=5)
    rig = {"body":bodies,"palm":palms,"parts":parts}
    if job == "paladin":
        # This outfit carries its shield on the full-body painting. Register the
        # forward shield rim for every stance in original 512px coordinates.
        rig["contacts"] = {"shield":[[377,215],[399,223],[362,256],[374,216]]}
    return rig


if __name__=="__main__":
    rigs={job+"-season2":bake(job,anchors) for job,anchors in WEAPONS.items()}
    lines=[json.dumps(k)+":"+json.dumps(v,separators=(",",":")) for k,v in rigs.items()]
    (DIST.parents[1]/"web/client/season-rigs.js").write_text("Object.assign(SKIN_RIGS,{\n"+",\n".join(lines)+"\n});\n")
