"""Build a dated VIIRS land color mosaic from NASA GIBS true-color WMS."""
import argparse
import concurrent.futures
import datetime as dt
import hashlib
import json
from pathlib import Path
from urllib.parse import urlencode
import subprocess
import numpy as np
from PIL import Image

URL='https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi'
LAYER='VIIRS_NOAA21_CorrectedReflectance_TrueColor'
WIDTH,HEIGHT=4096,2048
root=Path(__file__).resolve().parents[1]/'assets'/'maps'

def fetch(date,cache):
    path=cache/(date+'.jpg')
    if not path.exists():
        args=dict(SERVICE='WMS',VERSION='1.1.1',REQUEST='GetMap',TIME=date,LAYERS=LAYER,
                  FORMAT='image/jpeg',STYLES='',HEIGHT=HEIGHT,SRS='EPSG:4326',WIDTH=WIDTH,BBOX='-180,-90,180,90')
        temp=path.with_suffix('.tmp')
        subprocess.run(['curl.exe','-fLsS','--retry','1','--max-time','22',URL+'?'+urlencode(args),'-o',str(temp)],check=True)
        temp.replace(path)
    with Image.open(path) as image:
        if image.size!=(WIDTH,HEIGHT):
            raise ValueError(f'{date}: {image.size}')
        return np.asarray(image.convert('RGB'))

def build(end,cache):
    wanted=[(end-dt.timedelta(days=x)).isoformat() for x in (0,1,2,3,5,6,8,10,12,14,16,18)]
    frames={}
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as executor:
        futures={executor.submit(fetch,date,cache):date for date in wanted}
        for f in concurrent.futures.as_completed(futures):
            date=futures[f]
            try:
                frame=f.result()
                if np.count_nonzero(frame[::16,::16].max(axis=-1)>12)<3000:
                    raise ValueError('limited coverage')
                frames[date]=frame
                print(date,flush=True)
            except Exception as e: print(f'Skipped {date}: {e}',flush=True)
    if len(frames)<6:
        raise ValueError(f'Only {len(frames)} usable frames')
    dates=sorted(frames)
    out=np.zeros((HEIGHT,WIDTH,4),dtype=np.uint8)
    for y in range(0,HEIGHT,32):
        stop=min(HEIGHT,y+32)
        raw=np.stack([frames[date][y:stop] for date in dates])
        a=raw.astype(np.float32)
        mid=a[...,0]*.25+a[...,1]*.56+a[...,2]*.19
        valid=mid>11
        count=valid.sum(axis=0)
        # Prefer darker clear-looking pixels while averaging several similar candidates.
        # Does not claim cloud classification or guaranteed cloud-free observations.
        score=np.where(valid,mid,1000.0)
        threshold=np.partition(score,2,axis=0)[2]
        over=np.maximum(0.,score-threshold[None]-4.)
        below=np.maximum(0.,threshold[None]-score-23.)
        weights=valid*(1./(1.+(over/5.)**3))*np.exp(-below*.075)
        denom=weights.sum(axis=0)
        rgb=(a*weights[...,None]).sum(axis=0)/np.maximum(denom[...,None],1e-6)
        alpha=np.clip((count-2.)/4.,0.,1.)
        lat=90.-(np.arange(y,stop)+.5)*180./HEIGHT
        # Fade away from the unlit/short-day Arctic instead of turning black gaps into land.
        alpha*=np.clip((81.-lat)/14.,0.,1.)[:,None]
        out[y:stop,:,:3]=np.clip(np.rint(rgb),0,255).astype(np.uint8)
        out[y:stop,:,3]=np.rint(alpha*255).astype(np.uint8)
    image=Image.fromarray(out)
    files={}
    for width,tag in ((1024,'low'),(2048,'medium'),(4096,'high')):
        path=root/f'earth-viirs-{tag}.webp'
        resized=image if width==WIDTH else image.resize((width,width//2),Image.Resampling.LANCZOS)
        resized.save(path,format='WEBP',quality=88,method=6)
        files[tag]={'width':width,'height':width//2,'bytes':path.stat().st_size,
                    'sha256':hashlib.sha256(path.read_bytes()).hexdigest()}
    metadata={'layer':LAYER,'product':'NASA GIBS / NOAA-21 VIIRS true-color corrected reflectance',
              'dates':dates,'method':'Multi-date low-reflectance blend; residual cloud and winter gaps possible.',
              'coverage':{'validAlpha':round(float((out[:,:,3]>0).mean()),4),'opaqueAlpha':round(float((out[:,:,3]==255).mean()),4)},'files':files}
    (root/'earth-viirs.json').write_text(json.dumps(metadata,indent=2)+'\n','utf-8')
    print(metadata,flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--end',required=True,type=dt.date.fromisoformat)
    parser.add_argument('--cache',required=True,type=Path)
    args=parser.parse_args()
    args.cache.mkdir(parents=True,exist_ok=True)
    build(args.end,args.cache)
