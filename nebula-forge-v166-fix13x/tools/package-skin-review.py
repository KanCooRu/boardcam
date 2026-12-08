"""Export the complete playable skin catalog and verify the segmented Unity review ZIP."""
import runpy
import json
import subprocess
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
project = root / 'unity/NebulaCombat'
client = root / 'dist/client'
output = client / 'unity-download'
resources = project / 'Assets/Resources/OutfitMotion'
art = project / 'Assets/Art'
resources.mkdir(parents=True, exist_ok=True)

# The same loaded rig registry and motion functions drive both the editor clips and the game.
rigs = json.loads(subprocess.check_output(
    ['node', '-e', "process.stdout.write(JSON.stringify(require('./tools/export-unity-skins.cjs').bake()))"],
    cwd=root))
book = json.loads((art / 'CombatPoses.json').read_text())
for skin in book['skins']:
    key, rig = skin['key'], rigs[skin['key']]
    painted = client / 'assets/hero-rigs' / (key + '.webp')
    with Image.open(painted) as atlas:
        for field in ('body', 'palm'):
            for i, region in enumerate(rig[field]):
                target = art / (skin[field] + str(i) + '.png')
                # Keep original high-resolution source cels. The five Eclipse launch rigs
                # have dynamic occlusion masks for their four base poses.
                if target.exists() and not (field == 'palm' and i < 4 and key.endswith('-season2')):
                    continue
                target.parent.mkdir(parents=True, exist_ok=True)
                canvas = Image.new('RGBA', (512, 512))
                if region:
                    sx, sy, w, h, x, y = region
                    canvas.paste(atlas.crop((sx, sy, sx+w, sy+h)), (x, y))
                canvas.save(target, compress_level=6)
        for entry, part in zip(skin['parts'], rig['parts'], strict=True):
            target = art / (entry['image'] + '.png')
            if key.endswith('-season2') or not target.exists():
                sx, sy, w, h = part['rect']
                atlas.crop((sx, sy, sx+w, sy+h)).save(target)
        if skin['extra']:
            with Image.open(client / 'assets/paladin-motion' / (key + '.webp')) as arm:
                for i, cel in enumerate(skin['extra'], len(rig['body'])):
                    for field in ('body', 'palm'):
                        sx, sy, w, h, x, y = cel[field]
                        canvas = Image.new('RGBA', (512, 512))
                        canvas.paste(arm.crop((sx, sy, sx+w, sy+h)), (x, y))
                        canvas.save(art / (skin[field] + str(i) + '.png'))
        for p in skin['paints']:
            if p['pose'] >= skin['originalCount']:
                assert p['pose'] - skin['originalCount'] < len(skin['passages'])
                assert (client / 'assets/body-motion' / (key + '.webp')).is_file()
                continue
            for field in ('body','palm'):
                assert (art / (skin[field] + str(p['pose']) + '.png')).is_file(), (key,p['pose'],field)

js = (root / 'web/client/secondary-art.js').read_text()
layers = json.loads(js[js.index('{'):js.rindex('}') + 1])
files = sorted({piece['file'] for poses in layers.values() for pose in poses for piece in pose})
sizes = {}
for filename in files:
    with Image.open(client / 'assets/secondary-motion' / filename) as src:
        rgba = src.convert('RGBA')
        sizes[filename] = [0, 0, *rgba.size]
        rgba.save(resources / (Path(filename).stem + '.bytes'), format='PNG', optimize=True)

records = []
for key, poses in layers.items():
    native = []
    more = next(skin['extra'] for skin in book['skins'] if skin['key'] == key)
    for i in range(len(rigs[key]['body']) + len(more)):
        # New intermediate attack paintings include the complete garment. The last two
        # entries of the attachment catalog belong to travel and must never be reused here.
        state = poses[i] if i < 4 else poses[2] if more else []
        items = [{**piece, 'src': piece.get('src', sizes[piece['file']]),
                  'file': Path(piece['file']).stem} for piece in state]
        native.append({'layers': items})
    records.append({'key': key, 'poses': native})
(resources / 'poses.json').write_text(json.dumps({'outfits': records}, separators=(',', ':')))

paths = [p for p in art.rglob('*') if p.is_file() and p.suffix in ('.png','.jpg','.json')]
paths += [p for p in resources.iterdir() if p.suffix in ('.bytes','.json')]
paths += [project / s for s in ['Assets/Editor/NebulaCombatScene.cs', 'Assets/Scripts/CombatReview.cs',
          'Assets/Scripts/AttachmentSpring.cs','Assets/Scripts/GarmentReview.cs','Packages/manifest.json',
          'ProjectSettings/ProjectVersion.txt','README.txt']]

# Keep the editor download in sync with the full-resolution original art and the web project.
pack = runpy.run_path(str(Path(__file__).with_name('compact-review.py')))['package_review']
pack(client, project, output, paths, rigs, book)
