"""Build the 60 registered Unity sprite sheets from the game's transparent effect paintings."""
from functools import lru_cache
from pathlib import Path
from math import sin, cos, pi, radians
import json
import numpy as np
from PIL import Image, ImageOps

CLIENT = Path(__file__).resolve().parents[1] / 'dist/client'
ART = CLIENT / 'assets'
OUT = ART / 'skill-casts'
OUT.mkdir(exist_ok=True)
CELL = 160
HD_CELL = 320
JOB_SHEETS = ['0fde21e25e436bee8dbd','34c252fc09e91184fda1','3ce232df06857367a68b',
              '6227c7f670664bbb3b6d','4f6db3238434e42c9bf3']
PIVOTS = dict(slash=(.93,.4), cross=(.52,.54), earth=(.49,.72), vortex=(.5,.5),
              wind=(.90,.52), lance=(.82,.83), ward=(.5,.78), heal=(.50,.83),
              fire=(.47,.8), ice=(.46,.77), bolt=(.43,.84), mist=(.59,.77),
              snare=(.50,.68), phoenix=(.10,.73), poison=(.48,.79))
SIGNATURE = [(32,77),(44,53),(49,67),(48,51),(44,66),(51,51),(46,51),(47,80),
             (47,82),(50,64),(50,73),(50,80),(53,54),(50,61),(48,47),(46,66),
             (70,43),(84,45),(69,43),(43,68)]
# Local coordinates are relative to the actual contact. Rotation is counterclockwise.
def layer(art, size=144, start=0, end=1, angle=0, turn=0, dx=0, dy=0,
          travel=(0,0), tint=None, alpha=1, flip=False, scale=(1,1), frames=(0,15)):
    return (art,size,start,end,angle,turn,dx,dy,travel,tint,alpha,flip,scale,frames)

# Registration points measured at the contact band of the original 160px paintings.
# For example the explosive flame's hot base sits on rows 135–138 throughout its life.
FLOOR_IDS = {2,11,13,15,19,23,28,32,33,36,38,41,43,49,50,53,55,57,58}
FLOOR_PIVOTS = dict(fire=(73,136), earth=(79,116), ice=(71,126), ward=(80,125),
                    heal=(80,140), snare=(80,109), mist=(85,131), poison=(78,131),
                    lance=(111,141), bolt=(68,137))

def rings(art, tint=None):
    return [layer(art, 102, .12, .86, dx=-18, tint=tint),layer(art,128,.22,1,dx=19,tint=tint)]

L=layer
# Each recipe is ordered back to front. Span is in viewport widths; time is in ms.
# "crest" samples the four original hand-painted key poses for that exact ability.
CASTS=[
 ('greatsword',.49,580,[L('earth',95,.21),L('slash',157,turn=-23),L('crest',112,.09,.85)]),
 ('crushing-combo',.44,515,[L('slash',139,angle=-28,turn=38),L('crest',142,.10),L('slash',120,.29,angle=105,turn=-32)]),
 ('earthsplit',.55,690,[L('earth',178),L('crest',142,.03),L('earth',104,.23,dx=26)]),
 ('blade-storm',.53,700,[L('crest',151,turn=-44),L('vortex',166,turn=-125),L('slash',112,.26,angle=115,turn=-57)]),
 ('shadow-lunge',.47,490,[L('wind',163,angle=8,travel=(22,-5),tint='violet'),L('crest',135,.08,turn=-13)]),
 ('twin-moons',.46,560,[L('slash',142,angle=-27,tint='violet'),L('crest',151,.08),L('slash',132,.28,angle=132,tint='violet')]),
 ('dark-brand',.42,660,[L('mist',143,travel=(0,-12)),L('crest',135,.10,turn=16)]),
 ('eclipse-dance',.52,705,[L('vortex',152,turn=135,tint='violet'),L('crest',141,.07),L('cross',132,.22,turn=-42)]),
 ('holy-strike',.49,610,[L('lance',138,angle=-14),L('crest',135,.10),L('earth',104,.24,tint='gold')]),
 ('guardian-shield',.44,660,[L('ward',159,tint='frost'),L('crest',129,.04),L('wind',102,.29,angle=-18,tint='frost')]),
 ('healing-oath',.45,740,[L('heal',159,tint='jade'),L('crest',119,.08),L('heal',96,.21,travel=(0,-19),tint='jade')]),
 ('heavenly-judgment',.55,720,[L('lance',158),L('crest',141,.10),L('bolt',116,.22,tint='gold')]),
 ('fireball',.45,590,[L('fire',154),L('crest',132,.06),L('fire',79,.22,dx=14,travel=(3,-11))]),
 ('frozen-tome',.49,650,[L('ice',166),L('crest',130,.10),L('snare',112,.26)]),
 ('lightning-chapter',.50,580,[L('bolt',172),L('crest',137,.05),L('bolt',112,.28,angle=15)]),
 ('meteor-finale',.56,760,[L('lance',161,0,.54,tint='ember'),L('crest',141,.12),L('fire',149,.20),L('earth',132,.31)]),
 ('wind-arrow',.44,530,[L('wind',166,turn=5),L('crest',123,.10,.91)]),
 ('triple-shot',.46,520,[L('wind',132,angle=13),L('crest',151,.04),L('wind',115,.28,angle=-13)]),
 ('piercing-shot',.49,420,[
     L('wind',167,0,.78,dx=-8,travel=(52,0),tint='aether',scale=(1,.35),frames=(4,15)),
     L('vortex',83,0,.84,travel=(12,0),tint='frost',scale=(.37,.88),frames=(3,15)),
     L('vortex',53,.15,1,dx=16,travel=(18,0),tint='aether',scale=(.27,.76),flip=True),
     L('wind',105,0,.68,dx=3,travel=(22,0),tint='silver',flip=True,scale=(1,.40),frames=(5,15)),
     L('wind',84,.16,.88,dx=18,travel=(61,0),tint='frost',scale=(1,.36),frames=(3,15))]),
 ('starlit-rain',.55,710,[
     L('lance',116,0,.56,tint='starlight',frames=(8,15)),
     L('crest',117,0,.88,tint='starlight'),L('lance',87,.15,.76,dx=-32,tint='silver',frames=(7,15)),
     L('lance',105,.37,1,dx=24,tint='starlight',frames=(7,15)),
     L('earth',115,.11,.93,tint='starlight',scale=(1,.52))]),
 ('armor-break',.44,555,[L('slash',142,angle=-30,tint='ember'),L('earth',123,.18,turn=-9),L('cross',78,.26,tint='ember')]),
 ('battle-cry',.52,715,[L('ward',166,tint='gold'),L('vortex',144,.12,turn=-49,tint='gold'),L('earth',143,.21)]),
 ('siphon-cut',.47,610,[L('slash',162,angle=8,turn=-22,tint='red'),L('mist',110,.16,travel=(-39,-11),tint='red')]),
 ('seismic-wave',.56,700,[L('earth',154,travel=(15,0)),L('earth',139,.16,dx=28),L('fire',90,.28,dx=2,tint='gold')]),
 ('venom-knife',.41,545,[L('wind',139,angle=-9,tint='jade'),L('poison',115,.11),L('cross',85,.26,tint='jade')]),
 ('smokeblade',.51,690,[L('mist',165,travel=(15,-11)),L('slash',133,.14,turn=25,tint='violet'),L('mist',90,.28,dx=17)]),
 ('assassinate',.48,510,[L('wind',160,angle=18,tint='red'),L('cross',154,.12,turn=-17,tint='red')]),
 ('shadow-veil',.47,750,[L('ward',150,tint='violet'),L('mist',135,.09,dx=-4,travel=(0,-15)),L('vortex',90,.22,turn=76,tint='violet')]),
 ('sanctuary',.52,740,[L('ward',150),L('heal',154,.10),L('earth',135,.27,tint='gold')]),
 ('heaven-chain',.54,635,[L('bolt',164,angle=-25,tint='gold'),L('bolt',118,.16,angle=36,dx=12,tint='gold'),L('lance',89,.26)]),
 ('resolve',.46,740,[L('ward',158),L('heal',123,.12,travel=(0,-21)),L('lance',67,.25,angle=145)]),
 ('purifying-light',.46,660,[L('heal',161),L('lance',118,.12,angle=-35),L('ward',85,.25,tint='silver')]),
 ('flame-field',.54,770,[L('fire',151),*rings('fire'),L('earth',151,.16,tint='ember')]),
 ('frost-prison',.50,735,[L('snare',142),*rings('ice'),L('ice',109,.10)]),
 ('arcane-focus',.45,735,[L('vortex',138,turn=105,tint='violet'),L('ward',150,.06,tint='violet'),L('bolt',89,.22,tint='violet')]),
 ('mana-barrier',.47,660,[L('ward',155,tint='frost'),L('vortex',111,.10,turn=-74,tint='frost'),L('bolt',89,.2,angle=31)]),
 ('explosive-arrow',.54,690,[
     L('earth',178,0,.82,tint='ember',scale=(1,.67),frames=(3,15)),
     L('fire',110,.12,.88,dx=-15,flip=True,tint='ember'),
     L('fire',174,0,1,frames=(1,15)),L('earth',145,.19,1)]),
 ('marked-shot',.44,610,[L('wind',140,tint='gold'),L('vortex',99,.10,turn=-37,tint='gold'),L('cross',88,.22,tint='gold')]),
 ('poison-trap',.51,770,[L('snare',145,tint='jade'),L('poison',160,.09),L('mist',98,.27,travel=(8,-9),tint='jade')]),
 ('focused-shot',.53,585,[L('wind',181,angle=1,tint='gold'),L('lance',124,.10,angle=40),L('cross',77,.23,tint='silver')]),
 ('hook-cut',.47,570,[L('slash',155,angle=45,turn=-65,tint='red'),L('slash',100,.22,angle=130,turn=-54,tint='red')]),
 ('rock-surge',.55,715,[L('earth',168,travel=(11,0)),L('earth',110,.14,dx=-18),L('ice',120,.21,tint='stone')]),
 ('iron-counter',.46,610,[L('ward',137,0,.66,tint='frost'),L('slash',157,.14,angle=18,turn=-34),L('cross',90,.29,tint='silver')]),
 ('falling-star',.54,690,[L('lance',176,tint='ember'),L('slash',144,.10,angle=-37,turn=-25,tint='ember'),L('earth',122,.23)]),
 ('jade-dagger',.45,595,[L('wind',156,angle=14,tint='jade'),L('cross',119,.10,tint='jade'),L('poison',87,.27)]),
 ('mist-veil',.52,740,[L('mist',167,turn=8),L('vortex',123,.12,turn=108,tint='violet'),L('slash',100,.24,angle=21,tint='violet')]),
 ('crimson-ambush',.48,550,[L('slash',145,angle=-16,turn=22,tint='red'),L('cross',132,.1,tint='red'),L('wind',101,.25,angle=17,tint='red')]),
 ('night-raven',.54,650,[L('phoenix',163,flip=True,tint='violet'),L('mist',130,.13),L('cross',98,.25,angle=33)]),
 ('solar-lance',.52,630,[L('lance',176,angle=34),L('wind',132,.09,tint='gold'),L('heal',82,.26)]),
 ('silver-sanctuary',.55,750,[L('ward',169,tint='silver'),L('heal',134,.10,tint='silver'),L('snare',120,.23,tint='silver')]),
 ('judgment-hammer',.51,630,[L('lance',125),L('earth',162,.09,tint='gold'),L('ward',106,.23)]),
 ('seraph-lance',.55,670,[L('lance',172,angle=20),L('phoenix',124,.12,flip=True,tint='gold'),L('lance',100,.25,angle=44)]),
 ('ice-shards',.46,600,[L('ice',157,angle=-11),L('wind',102,.09,tint='frost'),L('ice',100,.22,angle=24)]),
 ('cinder-ring',.54,765,[L('vortex',156,tint='ember',scale=(1,.23)),L('fire',133,.08),*rings('fire')]),
 ('forked-lightning',.53,605,[L('bolt',169,angle=9),L('bolt',135,.13,angle=-26,dx=14),L('cross',108,.22,tint='violet')]),
 ('blue-comet',.56,735,[L('lance',166,tint='frost'),L('ice',145,.13),L('fire',125,.22,tint='frost'),L('earth',106,.31,tint='frost')]),
 ('wind-feather',.47,540,[L('wind',168,angle=10,tint='jade'),L('phoenix',109,.12,flip=True,tint='jade')]),
 ('twilight-rain',.55,710,[
     L('lance',148,0,.68,frames=(8,15)),
     L('earth',144,0,.8,tint='gold',scale=(1,.52),frames=(2,15)),
     L('lance',99,.18,.79,dx=-27,tint='ember',frames=(7,15)),
     L('lance',115,.36,1,dx=26,frames=(7,15)),
     L('earth',130,.34,1,dx=12,scale=(1,.62))]),
 ('frost-snare',.52,740,[L('snare',168),L('ice',136,.14),L('vortex',136,.18,tint='frost',scale=(1,.23))]),
 ('phoenix-arrow',.57,745,[L('phoenix',166,flip=True,travel=(25,-8)),L('fire',144,.15),L('wind',112,.27,tint='ember')])
]
PALETTE = dict(red=(231,45,66), ember=(248,109,44), jade=(91,212,112), violet=(175,103,255),
               aether=(162,122,255), starlight=(154,224,247), gold=(250,192,82), frost=(98,192,251), stone=(175,126,82), silver=(190,209,232))

@lru_cache(None)
def sheet(path):
    return Image.open(path).convert('RGBA')

@lru_cache(1400)
def source(art, frame, k, tint):
    special=art=='crest'
    im=sheet(ART/(JOB_SHEETS[k//4]+'.webp') if special else ART/'skill-motion'/(art+'.webp'))
    ix,iy=(frame%4,k%4) if special else (frame%4,frame//4)
    im=im.crop(tuple(round(n) for n in (ix*im.width/4,iy*im.height/4,(ix+1)*im.width/4,(iy+1)*im.height/4)))
    if tint:
        a=np.asarray(im); energy=np.max(a[:,:,:3],axis=2).astype(float)/255
        color=np.array(PALETTE[tint]); whites=np.maximum(0,(energy-.73)/.27)**1.5
        rgb=(color+(255-color)*whites[:,:,None])*energy[:,:,None]
        im=Image.fromarray(np.dstack((rgb,a[:,:,3])).astype('uint8'))
    return im

def draw(canvas, spec, t, k, samples=1):
    art,width,start,end,base,turn,dx,dy,(vx,vy),tint,opacity,flip,(sx,sy),(first,last)=spec
    u=(t-start)/(end-start)
    if not 0<=u<=1:return
    # Distribute more frames around release/contact, taper the tail on the last cels.
    phase=min(1,.12+.88*u)
    peak=sin(pi*u/2)
    if art=='crest':
        phase=min(3,phase*3.6)
        ix=int(phase)
        a=source(art,ix,k,tint);b=source(art,min(3,ix+1),k,tint)
        im=Image.blend(a.convert('RGBa'),b.resize(a.size,Image.Resampling.LANCZOS).convert('RGBa'),phase-ix).convert('RGBA')
        px,py=[v/100 for v in SIGNATURE[k]]
    else:
        im=source(art,min(last,first+int(phase*(last-first+1))),0,tint)
        px,py=PIVOTS[art]
        if k in FLOOR_IDS and art in FLOOR_PIVOTS:
            xrow,yrow=FLOOR_PIVOTS[art]
            px,py=xrow/160,yrow/160
    size=round(samples*width*(.83+.17*peak))
    w=max(1,round(size*sx))
    h=max(1,round(size*sy*im.height/im.width))
    im=im.resize((w,h),Image.Resampling.LANCZOS)
    if flip:im=ImageOps.mirror(im);px=1-px
    alpha=opacity*min(1,(1-u)*5+.02)
    im.putalpha(im.getchannel('A').point(lambda a:round(max(0,a-3)*alpha)))
    angle=base+turn*peak
    if angle:im=im.rotate(angle,resample=Image.Resampling.BICUBIC,expand=True)
    ax=(px-.5)*w;ay=(py-.5)*h;theta=radians(angle)
    x=canvas.width/2+samples*(dx+vx*u)-(cos(theta)*ax+sin(theta)*ay)
    y=canvas.height/2+samples*(dy+vy*u)-(-sin(theta)*ax+cos(theta)*ay)
    canvas.alpha_composite(im,(round(x-im.width/2),round(y-im.height/2)))

def project_foreground(im, samples=1):
    # Below the strike, the painted cracks, glints and spreading dust lie along
    # the floor. Project their depth into a shallow foreground without moving the
    # contact or compressing any of the rising flame, splinters or cast silhouette.
    floor=im.height//2
    depth=im.height-floor
    perspective=9*samples
    dest=lambda z: round(z*perspective/(perspective+z))
    mesh=[]; start=0
    for z in range(1,depth+1):
        if dest(z)==dest(start):
            continue
        box=(0,floor+dest(start),im.width,floor+dest(z))
        quad=(0,floor+start,0,floor+z,im.width,floor+z,im.width,floor+start)
        mesh.append((box,quad))
        start=z
    result=im.transform(im.size,Image.Transform.MESH,mesh,resample=Image.Resampling.BICUBIC)
    result.paste(im.crop((0,0,im.width,floor)),(0,0))
    return result

def render(k, layers, frame, samples):
    side = 512 * samples
    im = Image.new('RGBA', (side, side))
    for spec in layers:
        draw(im, spec, (frame + .30) / 16, k, samples)
    return project_foreground(im, samples) if k in FLOOR_IDS else im

def bake(k,recipe):
    name,span,life,layers=recipe
    frames=[render(k,layers,f,1) for f in range(16)]
    bounds=[b for im in frames if (b:=im.getchannel('A').point(lambda a:255 if a>6 else 0).getbbox())]
    left=min(b[0] for b in bounds);right=max(b[2] for b in bounds)
    top=min(b[1] for b in bounds);bottom=max(b[3] for b in bounds)
    size=max(right-left,bottom-top)+8
    left=(left+right-size)//2;top=(top+bottom-size)//2
    out=Image.new('RGBA',(4*CELL,4*CELL));poster=None
    hd = Image.new('RGBA', (4*HD_CELL, 4*HD_CELL))
    hd_crop = (left*2, top*2, (left+size)*2, (top+size)*2)
    # Re-render every source layer at double precision against the same contact.
    # Drawing transforms and high-resolution job paintings are sampled before compositing.

    for f,im in enumerate(frames):
        cell=im.crop((left,top,left+size,top+size)).resize((CELL,CELL),Image.Resampling.LANCZOS)
        out.paste(cell,(f%4*CELL,f//4*CELL))
        detail = render(k,layers,f,2).crop(hd_crop).resize((HD_CELL,HD_CELL),Image.Resampling.LANCZOS)
        hd.paste(detail,(f%4*HD_CELL,f//4*HD_CELL))
        if f==7:poster=detail.resize((96,96),Image.Resampling.LANCZOS)
    out.save(OUT/(name+'.webp'),quality=78,method=4,alpha_quality=80)
    hd.save(OUT/(name+'.avif'),quality=61,speed=7,max_threads=2)
    return [name,span,life,round((256-left)/size,4),round((256-top)/size,4)],poster

# One bolt crosses the primary target. Other victims receive only the short,
# local pressure wave. The two painted edges separate, turn and evaporate.
PIERCE_RIPPLE = ('pierce-pressure', .185, 230, [
    L('vortex',83,0,.88,angle=-7,turn=9,tint='frost',scale=(.43,1),frames=(3,15)),
    L('vortex',60,.04,1,angle=5,turn=-7,dx=3,travel=(7,0),tint='aether',
      scale=(.32,.91),flip=True,frames=(3,15))])

if __name__=='__main__':
    from concurrent.futures import ThreadPoolExecutor
    assert len(CASTS)==60
    with ThreadPoolExecutor(max_workers=4) as workers:
        baked=list(workers.map(bake,range(60),CASTS))
    meta=[];peaks=Image.new('RGBA',(96*8,96*8))
    for i,(record,cell) in enumerate(baked):
        meta.append(record);peaks.paste(cell,(96*(i%8),96*(i//8)))
    peaks.save(OUT/'contacts.webp',quality=84)
    ripple,ripple_poster=bake(18,PIERCE_RIPPLE)
    ripple_poster.save(OUT/'pierce-pressure-poster.webp',quality=85)
    (CLIENT.parents[1]/'web/client/skill-films.js').write_text('// Generated by tools/bake-skill-effects.py. URL stem, width fraction, milliseconds, contact x/y.\nconst SKILL_FILMS=[\n'+',\n'.join(' '+json.dumps(row,separators=(',',':')) for row in meta)+'\n];\nconst PIERCE_RIPPLE_FILM='+json.dumps(ripple,separators=(',',':'))+';\n')
