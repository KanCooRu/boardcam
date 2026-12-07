"""Render the painted equipment in its wielder's camera plane for each stance.

Input remains the original transparent illustration. Project around its measured
grip, then extract the pixels in front of and behind the body into two draws.
The same homography locates the bow tips, arrow rest and melee impact point.
"""
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
DIST=ROOT/'dist/client'
ART=DIST/'assets'
OUT=ART/'weapon-views'
COUNT=12
# Long-axis tilt, face roll, and grip depth in the idle, wind-up, hit and recovery poses.
VIEWS={
    'sword': ([14,-31,15,-12],[44,51,-17,32],[28,28,29,56]),
    'dagger': ([21,-17,29,7],[-24,-47,19,-31],[21,16,26,20]),
    'offhand': ([-41,-30,-12,-35],[49,25,42,48],[-5,-9,6,-7]),
    'mace': ([-15,-29,24,-12],[28,35,-16,24],[64,46,30,54]),
    'shield': ([7,-6,11,6],[29,49,12,28],[38,32,48,38]),
    'staff': ([-15,-24,6,-11],[-29,23,13,-24],[16,14,20,17]),
    'book': ([22,10,-17,17],[22,32,-8,21],[13,9,19,13]),
    'bow': ([-24,-12,2,-18],[43,28,18,37],[4,5,11,5]),
}

def js_object(path):
    return json.loads(path.read_text().split('=',1)[1].strip().rstrip(';'))

def phase_values(kind,index):
    a=index//3; t=index%3/3
    t=t*t*(3-2*t)
    return [v[a]+(v[(a+1)%4]-v[a])*t for v in VIEWS[kind]]

def rounded(p):
    return [round(float(x),3) for x in p]

def projection(axis,grip,angles):
    ux,uy=axis/np.linalg.norm(axis);vx,vy=-uy,ux
    long,roll=np.deg2rad(angles[:2])
    # Perspective camera in the 512-unit character frame; depth is measured
    # relative to the gripping hand so the authored grip is exactly invariant.
    ca,sa,cb,sb=np.cos(long),np.sin(long),np.cos(roll),np.sin(roll)
    basis=np.array([[ux,vx],[uy,vy]])
    orient=np.array([[ca,-sa*sb],[0,cb]])
    rotation=basis@orient@basis.T
    z=np.array([sa,ca*sb])@basis.T
    perspective=np.vstack((rotation,-z/800))
    matrix=np.eye(3)
    matrix[:,:2]=perspective
    matrix[:,2]-=perspective@grip
    return matrix,z

def render_view(image,pivot,size,tip,nocks,kind,index):
    w,h=size; grip=np.multiply(pivot,size)
    target=np.multiply(tip,size)
    points=[np.multiply(k,size) for k in nocks]
    axis=points[0]-points[1] if nocks else target-grip
    mat,depth=projection(axis,grip,phase_values(kind,index))
    def screen(p):
        x,y,z=mat@[*p,1];return np.array([x/z,y/z])
    bounds=np.array([screen(p) for p in [(0,0),(w,0),(w,h),(0,h)]])
    margin=np.floor(bounds.min(axis=0))-2
    dims=np.ceil(bounds.max(axis=0)).astype(int)+2-margin.astype(int)
    inv=np.linalg.inv(mat)
    ib=inv@np.array([[1,0,margin[0]],[0,1,margin[1]],[0,0,1]])
    ib[:2]*=np.array([image.width/w,image.height/h])[:,None]
    ib/=ib[2,2]
    dest=image.convert('RGBa').transform(tuple(dims),Image.Transform.PERSPECTIVE,ib.reshape(-1)[:8],Image.Resampling.BICUBIC).convert('RGBA')
    c=np.asarray(dest).copy()
    yy,xx=np.indices((dims[1],dims[0]),dtype=np.float32)
    den=ib[2,0]*xx+ib[2,1]*yy+1
    u=((ib[0,0]*xx+ib[0,1]*yy+ib[0,2])/den)*(w/image.width)-grip[0]
    v=((ib[1,0]*xx+ib[1,1]*yy+ib[1,2])/den)*(h/image.height)-grip[1]
    z=depth[0]*u+depth[1]*v
    c[:,:,:3]=np.clip(c[:,:,:3]*np.clip(1+z[:,:,None]*.0008,.91,1.05),0,255).astype('uint8')
    grip_depth=phase_values(kind,index)[2]
    near=z+grip_depth>=0
    layers=[]
    for coverage in (~near,near):
        pixels=c.copy()
        pixels[:,:,3]*=coverage
        im=Image.fromarray(pixels)
        box=im.getbbox()
        layers.append((im.crop(box),int(margin[0])+box[0],int(margin[1])+box[1]) if box else None)
    # Endpoints are relative to the planted grip in the unrolled, projected view.
    line=[rounded(screen(p))+[round(float(depth@(p-grip)+grip_depth),3)] for p in points]
    return layers,rounded(screen(grip+[5,-4] if nocks else target)),line

def native_parts(key,rig):
    source=Image.open(ART/'hero-rigs'/(key+'.webp')).convert('RGBA')
    for part in rig['parts']:
        kind=part['kind'];x,y,w,h=part['rect']
        cut=source.crop((x,y,x+w,y+h));px,py=part['pivot']
        tip=part.get('tip')
        if not tip:
            if kind=='dagger' or kind=='offhand':
                # Native dagger textures are authored in their own attack orientation.
                tip=[0 if px>w/2 else w-1,h*.80]
            elif kind in ('shield','book'):
                tip=[w*.50,h*.10]
            else:tip=[w-2 if px<w/2 else 2,h*.50]
        yield kind,cut,[px/w,py/h],[w,h],[tip[0]/w,tip[1]/h],[[a/w,b/h] for a,b in part.get('stringTips',[])]

def catalog_parts(key,job,skin,geometry):
    im=Image.open(ART/('season-weapons' if skin else 'weapon-forge')/(job+'-'+str(skin)+'.webp')).convert('RGBA')
    for kind in {'warrior':['sword'],'shadow':['dagger','offhand'],'paladin':['mace'],'mage':['staff'],'archer':['bow']}[job]:
        g=geometry
        if not skin:
            g={'grip':[.5,.8858],'tip':[.492,.0082]} if job=='warrior' else {'grip':[.90764,.51691],'tip':[.916,.505],'nocks':[[.02842,.07729],[.03020,.93076]]}
        wph=im.width/im.height
        h={'sword':270,'dagger':108,'offhand':96,'mace':177,'staff':403,'bow':302}[kind]
        if kind=='sword':
            delta=(np.array(g['tip'])-g['grip'])*[wph,1]
            h=250/np.linalg.norm(delta)
        yield kind,im,g['grip'],[wph*h,h],g['tip'],g.get('nocks',[])

def bake(task):
    key,category,params=task
    pieces=native_parts(key,params) if category=='native' else catalog_parts(key,*params)
    result={};all_tiles=[]
    for kind,image,grip,size,tip,nocks in pieces:
        result[kind]=[]
        for n in range(COUNT):
            layers,end,line=render_view(image,grip,size,tip,nocks,kind,n)
            entry=[None,None,end]+([line] if line else [])
            for k,layer in enumerate(layers):
                if layer:all_tiles.append((layer,entry,k))
            result[kind].append(entry)
    width=1024;x=y=row=2
    for (im,dx,dy),entry,k in sorted(all_tiles,key=lambda it:-it[0][0].height):
        if x+im.width+2>width:x=2;y+=row+4;row=0
        entry[k]=[x,y,im.width,im.height,dx,dy];x+=im.width+4;row=max(row,im.height)
    sheet=Image.new('RGBA',(width,y+row+2))
    for (im,_,_),entry,k in all_tiles:sheet.paste(im,tuple(entry[k][:2]))
    sheet.save(OUT/(key+'.webp'),quality=91,alpha_quality=100,method=4)
    return key,result

if __name__=='__main__':
    OUT.mkdir(exist_ok=True)
    rigs=js_object(DIST.parents[1]/'web/client/skin-rigs.js')
    seasons=(DIST.parents[1]/'web/client/season-rigs.js').read_text()
    seasons=json.loads(seasons[seasons.index('{'):seasons.rindex('}')+1])
    rigs.update(seasons)
    tasks=[(k,'native',v) for k,v in rigs.items()]
    book=json.loads((ART/'season-weapons/geometry.json').read_text())
    for job,items in book.items():
        for n,g in enumerate(items,1):tasks.append((job+'-skin'+str(n),'skin',(job,n,g)))
    for job in ('archer','warrior'):tasks.append((job+'-skin0','skin',(job,0,None)))
    views={}
    if sys.argv[1:]:
        wanted=set(sys.argv[1:])
        tasks=[task for task in tasks if task[0] in wanted]
        if len(tasks)!=len(wanted):
            raise SystemExit("Unknown weapon rig")
        views=js_object(OUT/'views.js')
    with ProcessPoolExecutor(6) as pool:views.update(pool.map(bake,tasks))
    (OUT/'views.js').write_text('const WEAPON_VIEWS='+json.dumps(views,separators=(',',':'))+';\n')
