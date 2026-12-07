"""Bake registered hand-painted impact sheets and costume accents.

The source paintings in art/skill-impact-paintings contain either twelve exposure
drawings, or four painted poses. Bidirectional image-flow inbetweens complete the
latter. No skill silhouette is generated from drawing primitives.
"""
import csv
import json
import math
import random
import re
from functools import lru_cache
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter, ImageOps

ROOT=Path(__file__).resolve().parents[1]
CLIENT=ROOT/'dist/client'
ART=CLIENT/'assets'
OUT=ART/'skill-impacts'
PAINT=ROOT/'art/skill-impact-paintings'
N=256
LANCZOS=Image.Resampling.LANCZOS
GROUND={2,11,13,15,19,23,28,32,33,36,38,41,43,49,50,53,55,57,58}
HERO_PEAK={1:5,2:6,13:5,14:5,15:5}
@lru_cache(maxsize=16)
def grid(h,w):
    y,x=np.mgrid[:h,:w].astype(np.float32)
    return x,y

def sample(im,x,y):
    """Bilinear sampling on a shared contact coordinate system."""
    h,w=im.shape[:2]
    x=np.clip(x,0,w-1.001);y=np.clip(y,0,h-1.001)
    ix=x.astype(np.int32);iy=y.astype(np.int32)
    fx=x-ix;fy=y-iy
    if im.ndim==3:fx=fx[...,None];fy=fy[...,None]
    lo=im[iy,ix]*(1-fx)+im[iy,ix+1]*fx
    hi=im[iy+1,ix]*(1-fx)+im[iy+1,ix+1]*fx
    return (lo*(1-fy)+hi*fy).astype(np.float32)

def resize_plane(im,n):
    return np.asarray(Image.fromarray(im.astype(np.float32)).resize((n,n),Image.Resampling.BILINEAR))

def mean_box(im,r):
    pad=np.pad(im,((r,r),(r,r)),mode='edge')
    area=np.pad(pad,((1,0),(1,0))).cumsum(0,dtype=np.float64).cumsum(1)
    w=2*r+1
    return ((area[w:,w:]-area[:-w,w:]-area[w:,:-w]+area[:-w,:-w])/(w*w)).astype(np.float32)

def optical_flow(first,last):
    # Coarse-to-fine, locally regularised Lucas-Kanade on the painted material.
    # A regularizer keeps flat smoke and empty pixels from generating wild motion.
    prev=0
    for n in (24,48,96):
        a=resize_plane(first,n);b=resize_plane(last,n)
        if prev:
            dx=resize_plane(dx,n)*(n/prev);dy=resize_plane(dy,n)*(n/prev)
        else:dx=np.zeros_like(a);dy=np.zeros_like(a)
        x,y=grid(n,n)
        for _ in range(4):
            warped=sample(b,x+dx,y+dy)
            gy,gx=np.gradient((warped+a)*.5)
            err=a-warped
            xx=mean_box(gx*gx,3)+.00065; yy=mean_box(gy*gy,3)+.00065
            xy=mean_box(gx*gy,3);xt=mean_box(gx*err,3);yt=mean_box(gy*err,3)
            det=xx*yy-xy*xy
            dx=mean_box(dx+np.clip((yy*xt-xy*yt)/det,-1.4,1.4),1)
            dy=mean_box(dy+np.clip((xx*yt-xy*xt)/det,-1.4,1.4),1)
        prev=n
    return tuple(np.clip(resize_plane(f,N)*(N/prev),-.19*N,.19*N) for f in (dx,dy))

def packed(im):
    return np.asarray(im.convert('RGBa'),dtype='float32')/255

def unpack(values):
    return Image.fromarray(np.uint8(np.clip(values*255+.5,0,255)),'RGBa').convert('RGBA')

def inbetweens(a,b,steps):
    aa,bb=packed(a),packed(b)
    # Include alpha so even black feathers on a bright battlefield retain their silhouette.
    ga=aa[:,:,:3]@[.22,.62,.16]+aa[:,:,3]*.20
    gb=bb[:,:,:3]@[.22,.62,.16]+bb[:,:,3]*.20
    ax,ay=optical_flow(ga,gb);bx,by=optical_flow(gb,ga)
    x,y=grid(N,N)
    for n in range(1,steps):
        t=n/steps;mix=t*t*(3-2*t)
        front=sample(aa,x-t*ax,y-t*ay);back=sample(bb,x-(1-t)*bx,y-(1-t)*by)
        yield unpack(front*(1-mix)+back*mix)

def source_frames(stem):
    sheet=Image.open(PAINT/(stem+'.webp')).convert('RGBA')
    unit=sheet.width//4
    assert sheet.width==unit*4 and sheet.height in (unit,unit*3),stem
    frames=[sheet.crop((x*unit,y*unit,(x+1)*unit,(y+1)*unit)) for y in range(sheet.height//unit) for x in range(4)]
    # One transform for the complete take. Preserve motion between painted poses.
    bounds=[im.getchannel('A').point(lambda p:255 if p>36 else 0).getbbox() for im in frames]
    useful=[b for b in bounds if b]
    if not useful:raise ValueError('Empty painting '+stem)
    left=min(b[0] for b in useful);top=min(b[1] for b in useful)
    right=max(b[2] for b in useful);bottom=max(b[3] for b in useful)
    pad=max(6,round(max(right-left,bottom-top)*.055))
    span=max(right-left,bottom-top)+pad*2
    cx=(left+right)/2;cy=(top+bottom)/2
    x=round(cx-span/2);y=round(cy-span/2)
    box=(x,y,x+span,y+span)
    return [im.crop(box).resize((N,N),LANCZOS) for im in frames]

def twelve(stem):
    keys=source_frames(stem)
    if len(keys)==12:return keys
    frames=[keys[0]]
    for a,b,steps in zip(keys,keys[1:],(4,4,3)):
        frames.extend(inbetweens(a,b,steps));frames.append(b)
    assert len(frames)==12
    return frames

def opacity(im,value):
    im=im.copy();im.putalpha(im.getchannel('A').point(lambda p:round(p*value)))
    return im

MAT = ['metal','rock','ice','cinder','wood','feather','paper','drop']
SKINS = {
    'warrior':'metal/bbcbd1 cinder/e38577 ice/affeef rock/d49a64 metal/9abde6 metal/ffe8b3 feather/ff9862 metal/c2abfa',
    'shadow':'metal/b2a6cc metal/928ba9 ice/bcb9fd feather/9d87bc drop/e67a8d feather/e1d5e9 feather/ff9571 paper/b8a1da',
    'paladin':'metal/c4b6a1 metal/ccdae5 metal/f9ca67 paper/ffc8aa metal/e5b791 ice/ffe392 feather/ffab77 ice/c2dbff',
    'mage':'paper/e1c49e paper/8ebcfa drop/74ddc1 ice/b9acff cinder/ff9366 paper/ffe5a5 feather/ffac70 paper/c5a4ee',
    'archer':'wood/d1a27c feather/9bc88f feather/dc897e ice/b4c9f6 wood/71dab0 metal/f3cf80 feather/ffa361 feather/a6a0dc',
}

def rgb(h):
    return tuple(bytes.fromhex(h))

def set_alpha(im, strength):
    cp=im.copy()
    cp.putalpha(cp.getchannel('A').point(lambda n: round(n*min(1,max(0,strength)))))
    return cp

@lru_cache(maxsize=160)
def shard(material, tint):
    i=8 if material=='metal' and rgb(tint)[0]>rgb(tint)[2]+27 else MAT.index(material)
    x,y=i%3*96,i//3*96
    tile=materials.crop((x,y,x+96,y+96))
    tone=ImageOps.colorize(ImageOps.grayscale(tile),tuple(c//5 for c in rgb(tint)),tuple(min(255,int(c*.82+43)) for c in rgb(tint))).convert('RGBA')
    tone.putalpha(tile.getchannel('A'))
    return Image.blend(tile,tone,.77)

def particles(im,t,seed,material,motion,count,tint,center,scale):
    rng=random.Random(seed)
    for i in range(count):
        side=-1 if i%2==0 else 1
        speed=rng.uniform(.74,1.20)
        spread=rng.uniform(.68,1.12)
        rot=rng.uniform(-95,95)
        w=rng.uniform(9,15)*(1.18 if material=='rock' else 1)*scale
        delay=rng.uniform(.13,.26)
        u=max(0,(t-delay)/(1-delay))
        if u<=0:continue
        travel=1-math.exp(-2.2*u)
        a=(i+.23*spread)*math.tau/count+.72
        if motion=='ground':
            dx=side*(18+10*i)*speed*u
            rise=90*spread;gravity=99*speed;land=rise/gravity
            dy=-rise*u+gravity*u*u
            if u>land:
                dt=u-land
                dy=min(0,-rise*.23*dt+gravity*dt*dt)
        elif motion=='forward':
            dx=(42+8*i)*speed*travel;dy=(i-(count-1)/2)*16*spread*u-22*u+27*u*u
        elif motion=='sweep':
            dx=side*(26+7*i)*speed*travel;dy=-74*spread*u+(59+5*i)*u*u
        elif motion=='lift':
            dx=side*(8+8*i)*u+6*math.sin(3*u+i)*u;dy=-(47+6*i)*speed*u
        elif motion=='orbit':
            angle=a+1.85*u;dx=math.cos(angle)*(13+36*u);dy=math.sin(angle)*(8+24*u)-12*u
        elif motion=='inward':
            dx=math.cos(a)*52*(1-u)**1.5;dy=math.sin(a)*38*(1-u)**1.5-8*u
        elif motion=='discharge':
            dx=math.cos(a)*(14+45*travel);dy=math.sin(a)*(9+33*travel)+16*u*u
        else:
            dx=math.cos(a)*(8+46*travel);dy=math.sin(a)*(5+24*travel)+11*u*u
        opacity=min(1,u*17)*min(1,(1.045-u)*4)
        height=max(3,round(w*(1-.32*u)))
        width=max(3,round(height*(.72+.24*abs(math.cos(rot+u*3)))))
        piece=shard(material,tint).resize((width,height),LANCZOS).rotate(rot+u*(105 if side>0 else -135),Image.Resampling.BICUBIC,expand=True)
        x=center[0]+dx*scale; y=center[1]+dy*scale
        im.alpha_composite(set_alpha(piece,opacity),(round(x-piece.width/2),round(y-piece.height/2)))


def bake_skins():
    for j,(job,entries) in enumerate(SKINS.items()):
        sheet=Image.new('RGBA',(12*96,8*96))
        for row,entry in enumerate(entries.split()):
            mat,tint=entry.split('/')
            movement={'feather':'lift','ice':'sweep','metal':'sweep','paper':'orbit','drop':'outward','wood':'forward','cinder':'lift','rock':'ground'}[mat]
            for f in range(12):
                frame=Image.new('RGBA',(96,96))
                particles(frame,f/11,2909+59*j+row*17,mat,movement,2,tint,(48,49),.72)
                sheet.alpha_composite(frame,(f*96,row*96))
        sheet.save(OUT/('skin-'+job+'.webp'),quality=94)


def bake():
    legacy=json.loads(re.search(r'const SKILL_FILMS=(\[.*?\]);',(CLIENT.parents[1]/'web/client/skill-films.js').read_text(),re.S)[1])
    with Path(__file__).with_name('impact-directions.tsv').open(encoding='utf-8') as f:rows=list(csv.DictReader(f,delimiter='\t'))
    assert len(rows)==len(legacy)==60
    poster=Image.new('RGBA',(8*N,8*N))
    manifest=[]
    for idx,(r,spec) in enumerate(zip(rows+[{'slug':'pierce-pressure'}],legacy+[None])):
        stem=r['slug'];frames=twelve(stem);peak=HERO_PEAK.get(idx,4)
        sheet=Image.new('RGBA',(4*N,3*N))
        for i,cel in enumerate(frames):
            # The contact clock starts on impact. Let residue clear before the next action.
            strength=(.64,.9,1,1,1,1,1,1,.97,.87,.64,.27)[i]
            sheet.paste(opacity(cel,strength),(i%4*N,i//4*N))
        sheet.save(OUT/(stem+'.webp'),quality=94,method=4,alpha_quality=100)
        if idx==60:
            frames[peak].save(OUT/'pierce-pressure-poster.webp',quality=94)
            break
        assert stem==spec[0]
        poster.paste(frames[peak],(idx%8*N,idx//8*N))
        py=.83 if idx in (14,54) else .77 if idx in GROUND else .58
        width,duration={2:(.61,790),23:(.57,740)}.get(idx,(round(spec[1]*.87,3),round(spec[2]*.56)))
        manifest.append([stem,width,duration,.50,py,12,r['palette'],'#'+r['tint'],peak])
    # The airborne sheet has its own registration, independent of the terrain.
    with Image.open(PAINT/'earth-ejecta.webp') as air:
        air.resize((4*N,3*N),LANCZOS).save(OUT/'earth-ejecta.webp',quality=95,method=5,alpha_quality=100)
    poster.save(OUT/'contacts.webp',quality=92,method=4)
    bake_skins()
    (CLIENT.parents[1]/'web/client/skill-impacts.js').write_text('// Stem, width, duration, registered contact x/y, cels, light, tint, still frame.\nconst SKILL_IMPACTS=[\n'+',\n'.join(' '+json.dumps(s,separators=(',',':')) for s in manifest)+'\n];\n',encoding='utf-8')

if __name__=='__main__':
    materials=Image.open(OUT/'materials.webp').convert('RGBA')
    bake()

