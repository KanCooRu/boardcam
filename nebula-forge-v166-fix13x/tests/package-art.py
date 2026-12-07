"""Pack generated art into runtime atlases; no anatomy or costume manipulation.

Inputs are preserved ImageGen outputs. Only sprite extraction, uniform resizing,
transparent padding and WebP encoding occur here. Generated alpha is retained.
"""
from PIL import Image
from pathlib import Path
import json, sys
import numpy as np

ROOT=Path(__file__).resolve().parents[1]
INPUT=Path(sys.argv[1])
SOURCES=json.loads((ROOT/'tests/art-generation.json').read_text())
OUT=ROOT/'dist/client/assets/proportions'
OUT.mkdir(parents=True,exist_ok=True)
META={}
# The Phoenix previews now come from the layered weapon compositor. Keep its
# registered foot positions when repacking these earlier standalone illustrations.
rigged_meta=json.loads((OUT/'metadata.json').read_text())
REPAIRS=json.loads((ROOT/'tests/art-repairs.json').read_text()) if (ROOT/'tests/art-repairs.json').exists() else {}

def save_webp(im,path,quality):
 temp=path.with_suffix('.tmp.webp')
 im.save(temp,quality=quality,method=2)
 with Image.open(temp) as check:check.load()
 temp.replace(path)

def source(key):return Image.open(INPUT/SOURCES[key]['file']).convert('RGBA')
def cell(im,col,row,cols,rows):
 w,h=im.size
 return im.crop((round(w*col/cols),round(h*row/rows),round(w*(col+1)/cols),round(h*(row+1)/rows)))
def bounds(im):return im.getchannel('A').point(lambda a:255 if a>40 else 0).getbbox()
def split_quad(im):
 # Generated cells are not always divided at the exact canvas midpoint.
 # Split inside the nearest transparent gutter, retaining weapon tips.
 def gutter(counts):
  n=len(counts);lo,hi=round(n*.42),round(n*.58)
  score=np.convolve(counts,np.ones(5),mode='same')
  m=score[lo:hi].min();candidates=np.flatnonzero(score[lo:hi]==m)+lo
  cut=int(candidates[np.argmin(abs(candidates-n/2))])
  if m>0:raise ValueError('No transparent gutter between animation frames')
  return cut
 a=np.array(im.getchannel('A'))>40;w,h=im.size
 y=gutter(a.sum(axis=1));frames=[]
 for top,bottom in [(0,y),(y,h)]:
  x=gutter(a[top:bottom].sum(axis=0))
  for left,right in [(0,x),(x,w)]:frames.append(im.crop((left,top,right,bottom)))
 return frames
def feet(im):
 a=np.array(im.getchannel('A')); b=bounds(im)
 yy,xx=np.nonzero(a[max(b[1],b[3]-max(3,int((b[3]-b[1])*.045))):b[3]]>80)
 return (float(np.quantile(xx,.05)+np.quantile(xx,.95))/2,b[3]-1)
def pack(key,frames,replace=False):
 # One uniform factor per outfit preserves body proportions across the animation.
 span=max(max(b[2]-b[0],b[3]-b[1]) for b in map(bounds,frames))
 factor=448/span
 packed=[]
 for frame in frames:
  b=bounds(frame); fx,fy=feet(frame)
  im=frame.crop(b); im=im.resize((round(im.width*factor),round(im.height*factor)),Image.Resampling.LANCZOS)
  x=round(256-(fx-b[0])*factor);y=round(480-(fy-b[1])*factor)
  # Keep the entire weapon/cape in the square even on extended strike frames.
  x=max(12,min(500-im.width,x));y=max(12,min(500-im.height,y))
  canvas=Image.new('RGBA',(512,512));canvas.paste(im,(x,y));packed.append(canvas)
 atlas=Image.new('RGBA',(2048,512))
 for i,im in enumerate(packed):atlas.paste(im,(512*i,0))
 if replace or not (OUT/(key+'-combat.webp')).exists():save_webp(atlas,OUT/(key+'-combat.webp'),92)
 idle=packed[0]
 if replace or not (OUT/(key+'.webp')).exists():save_webp(idle,OUT/(key+'.webp'),94)
 b=bounds(idle);x,y=feet(idle)
 META[key]={'x':round(x/512,5),'y':round(y/512,5),'height':round((b[3]-b[1])/512,5),'span':round((b[2]-b[0])/512,5)}

for id in ['warrior','shadow','paladin','mage','archer']:
 normal=source(id+'-normal')
 for r in range(4):pack(id+'-'+str(5 if id=='archer' and r==3 else r),[cell(normal,c,r,4,4) for c in range(4)])
 if id!='archer':
  prestige=source(id+'-prestige')
  for r in range(2):pack(id+'-'+str(r+4),[cell(prestige,c,r,4,2) for c in range(4)])
 else:
  for r,k in [(4,'archer-mythic'),(3,'archer-celestial')]:
   im=source(k);pack('archer-'+str(r),[cell(im,c%2,c//2,2,2) for c in range(4)])
 META[id+'-event']=rigged_meta[id+'-event']

for key,record in REPAIRS.items():
 if key.endswith('-event'):continue
 im=Image.open(INPUT/record['file']).convert('RGBA')
 pack(key,split_quad(im),replace=True)

pets=source('pets-atlas');petout=ROOT/'dist/client/assets/pets';petout.mkdir(exist_ok=True)
for i in range(12):
 im=cell(pets,i%4,i//4,4,3);im=im.crop(bounds(im));im.thumbnail((264,264),Image.Resampling.LANCZOS)
 canvas=Image.new('RGBA',(320,320));canvas.paste(im,((320-im.width)//2,(320-im.height)//2));canvas.save(petout/f'companion-{i}.webp',quality=94,method=2)
icon=source('boss-icon');icon.thumbnail((256,256),Image.Resampling.LANCZOS);icon.save(ROOT/'dist/client/assets/boss-challenge.webp',quality=94,method=2)
(OUT/'metadata.json').write_text(json.dumps(META,ensure_ascii=False,indent=2))
(ROOT/'web/client/art-metadata.js').write_text('const MATURE_ART='+json.dumps(META,separators=(',',':'))+';\n')
print('Packaged',len(META),'outfits,',len(META)*4,'animation frames, 12 pets and boss emblem')
