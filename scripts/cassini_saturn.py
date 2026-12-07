"""Prepare Saturn textures from the Cassini ISS archive and NASA Photojournal."""
import hashlib
from urllib.request import Request, urlopen

import numpy as np
from PIL import Image, ImageFilter

PDS = "https://atmos.nmsu.edu/PDS/data/PDS4/co_iss_global-maps/data_derived/"
PHOTO = "https://assets.science.nasa.gov/content/dam/science/psd/photojournal/pia/"
SOURCES = {
    "saturn": ("saturn-rgb.fits", PDS + "Cassini_ISS_RGB_Saturn_global_color_map_original.fits",
               "32a62eca9b82255c7dd763ba0752cee1664ae73d5ec4d5d5260227deecd422af"),
    "mt2": ("saturn-mt2.fits", PDS + "Cassini_ISS_MT2_Saturn_global_map.fits",
            "04e2d221e3c6f0803c68f27e7854964d30c019182a8c5337a5b0fade46b1ed0c"),
    "ring": ("rings.jpg", PHOTO + "pia11/pia11142/PIA11142.jpg",
             "b606f18d7a9a65320f6bc9fa023c0f506b45802141d9526e09c9fff823fc0d56"),
    "polar": ("hexagon.jpg", PHOTO + "pia17/pia17652/PIA17652.jpg",
              "29b65d1370390fda5ff32ad0e73bfc774cd0c4755a237005031663a46facb452"),
}
EQUATORIAL_RADIUS_KM = 60268
RING_INNER, RING_OUTER = 1.11, 2.34
# Horizontal landmarks from the middle of PIA11142, from B outward to F.
RING_RADII_KM = np.array([117580,122170,133589,136775,140221])
RING_PIXELS = np.array([8100,8480,10582,11064,11633])


def fetch_source(key, cache):
    name, url, expected = SOURCES[key]
    path = cache / name
    if path.exists():
        content = path.read_bytes()
    else:
        request = Request(url, headers={"User-Agent":"Mozilla/5.0 SolarAtlas/1.0"})
        with urlopen(request, timeout=120) as response:
            content = response.read()
    if hashlib.sha256(content).hexdigest() != expected:
        raise ValueError(f"Unexpected Saturn source checksum for {name}")
    if not path.exists():
        path.write_bytes(content)
    return path


def read_grid(path, channels):
    # These fixed PDS FITS products have a one-block header, float32 samples, and
    # grid nodes at both longitude ends and both poles.
    with path.open("rb") as source:
        header = source.read(2880)
    cards = {}
    for offset in range(0,len(header),80):
        card = header[offset:offset+80].decode("ascii")
        if card.startswith("END"):
            break
        if card[8:10] == "= ":
            cards[card[:8].strip()] = card[10:].split("/")[0].strip().strip("'")
    if (cards.get("BITPIX"),cards.get("NAXIS1"),cards.get("NAXIS2")) != ("-32","3601","1801"):
        raise ValueError(f"Unexpected Cassini FITS grid in {path.name}")
    if (channels==3 and cards.get("NAXIS3")!="3") or (channels==1 and cards.get("NAXIS")!="2"):
        raise ValueError(f"Unexpected Cassini FITS bands in {path.name}")

    raw = np.memmap(path,dtype=">f4",mode="r",offset=2880,shape=(channels,1801,3601))
    # The archived browse map confirms north-first image rows: the
    # broad shadow in the RGB array lies south of the equator.
    # Shift longitude so the texture wraps at the 180° meridian.
    nodes = np.roll(raw[:,:,:-1],1800,axis=2).astype(np.float32)
    next_lon = np.roll(nodes,-1,axis=2)
    cells = (nodes[:,:-1]+nodes[:,1:]+next_lon[:,:-1]+next_lon[:,1:])*.25
    valid = ((nodes>0)&(next_lon>0)).all(axis=0)
    return cells.transpose(1,2,0), valid[:-1]&valid[1:]


def saturn_atlas(rgb_path, mt2_path):
    rgb, valid = read_grid(rgb_path,3)
    infrared, infrared_valid = read_grid(mt2_path,1)
    rows = np.arange(rgb.shape[0])
    counts = valid.sum(axis=1)
    known = rows[counts > rgb.shape[1]/2]
    means = (rgb*valid[...,None]).sum(axis=1)/np.maximum(counts[:,None],1)
    profile = np.stack([np.interp(rows,known,means[known,c]) for c in range(3)],axis=1)
    fill = np.broadcast_to(profile[:,None,:],rgb.shape).copy()

    # Use observed methane-band structure only where the equatorial RGB strips
    # are hidden by the rings or their shadows. Keep visible RGB unchanged.
    infrared = infrared[:,:,0]
    ir_usable = infrared_valid & (infrared<109)
    ir_counts = ir_usable.sum(axis=1)
    ir_mean = (infrared*ir_usable).sum(axis=1)/np.maximum(ir_counts,1)
    residual = np.clip(infrared-ir_mean[:,None],-8,8)*1.4
    equatorial = (np.abs(rows-899.5)<230)[:,None]
    fill += (residual*ir_usable*equatorial)[...,None]
    base = np.where(valid[...,None],rgb,fill)
    return Image.fromarray(np.clip(np.rint(base),0,255).astype(np.uint8))


def north_cap(base, path, output):
    with Image.open(path) as original:
        if original.size!=(1024,1024):
            raise ValueError("Unexpected PIA17652 frame size")
        image = np.asarray(original.convert("RGB"),dtype=np.float32)
    height, width = 900,3600
    latitude = 90-(np.arange(height)+.5)*20/height
    longitude = (np.arange(width)+.5)*2*np.pi/width
    # PIA17652 is centered on the pole, with the edge at about 70° N.
    radius = np.tan(np.radians(90-latitude)*.5)/np.tan(np.radians(10))
    x = 511.5*(1+radius[:,None]*np.sin(longitude))
    y = 511.5*(1-radius[:,None]*np.cos(longitude))
    ix, iy = x.astype(int), y.astype(int)
    fx, fy = (x-ix)[...,None], (y-iy)[...,None]
    top = image[iy,ix]*(1-fx)+image[iy,ix+1]*fx
    bottom = image[iy+1,ix]*(1-fx)+image[iy+1,ix+1]*fx
    sample = top*(1-fy)+bottom*fy

    # Retain measured shape and tonal differences. Use blue-green and gold
    # display colors in place of the source's assigned violet and pink.
    signal = sample@np.array([.28,.49,.23])
    inside = np.clip((sample[:,:,2]-sample[:,:,1]-10)/105,0,1)
    warm, cool = np.array([202,176,137]),np.array([116,151,155])
    cap = warm + (cool-warm)*inside[...,None] + ((signal-105)*.66)[...,None]
    opacity = np.clip((latitude-70)/3,0,1)
    opacity = opacity*opacity*(3-2*opacity)
    alpha = np.broadcast_to(opacity[:,None],(height,width))
    tile = np.dstack((np.clip(np.rint(cap),0,255),np.rint(alpha*255))).astype(np.uint8)
    patch = Image.fromarray(tile)
    patch.save(output,quality=90,method=6)
    small_cap = patch.resize((width,200),Image.Resampling.LANCZOS)
    base.paste(small_cap,(0,0),small_cap)
    return {"source":SOURCES["polar"][1],"sourceSha256":SOURCES["polar"][2],
            "size":[width,height],"sha256":hashlib.sha256(output.read_bytes()).hexdigest()}


def ring_atlas(path):
    with Image.open(path) as source:
        if source.size!=(12126,1439):
            raise ValueError("Unexpected PIA11142 ring image size")
        # A narrow equatorial scan avoids smearing the radially curved gaps.
        strip = np.asarray(source.convert("RGB").crop((0,715,12126,724))).mean(axis=0)

    width=8192
    radius=(RING_INNER+(RING_OUTER-RING_INNER)*(np.arange(width)+.5)/width)*EQUATORIAL_RADIUS_KM
    anchors_r = np.r_[75000,RING_RADII_KM,141300]
    anchors_x = np.r_[8100+(75000-117580)/6.45,RING_PIXELS,11633+(141300-140221)/6.45]
    x=np.interp(radius,anchors_r,anchors_x)
    rgb = np.stack([np.interp(x,np.arange(len(strip)),strip[:,i]) for i in range(3)],axis=1)
    brightness = rgb@np.array([.2126,.7152,.0722])/255
    opacity = np.sqrt(np.clip((brightness-.025)/.73,0,1))
    opacity *= np.interp(radius,[74500,75000,91800,92000,117579,117580,122169,122170],
                         [0,.42,.55,.96,.96,.48,.48,.90])
    rgb = np.clip(rgb*1.08,0,255)
    rgba = np.rint(np.column_stack((rgb,opacity*255))).astype(np.uint8)
    return Image.fromarray(rgba[None,:,:])
