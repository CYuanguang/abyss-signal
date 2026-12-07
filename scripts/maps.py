"""Rebuild local texture levels and transparent previews. Requires Pillow and NumPy.

    python -m pip install pillow numpy
    python scripts/maps.py
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from urllib.request import Request, urlopen
from io import BytesIO
import argparse
import hashlib
import json
import shutil
import numpy as np
from PIL import Image, ImageFilter

from cassini_saturn import SOURCES as CASSINI_SOURCES
from cassini_saturn import fetch_source as fetch_cassini
from cassini_saturn import north_cap, ring_atlas, saturn_atlas

OUTPUT = Path(__file__).resolve().parents[1] / "assets" / "maps"
SCOPE = "https://www.solarsystemscope.com/textures/download/"
JUNOCAM_MAP = "PJ09_cyl-map.jpg"
JUNOCAM_SHA256 = "50485377a2fa23a2684cb23d22b6a530f9ccb76100ffdcebacda75005e98e31c"
JUNOCAM_CLOSEUP_ROOT = "https://junocam.pictures/gerald/uploads/20171112/"
JUNOCAM_CLOSEUPS = {
    84: "6fb40a425943c0c00da275b25102ece470be799b931ec1cf8a24f641ee8796c1",
    85: "6481ab6f5834659e7986c990dfad6bc0df03962a235099b1423c7465aad84ae4",
    88: "06463a601a943f63845d38f54c13c7d3769959b41ea827398086a4297f1511d9",
    89: "b3692d515489a7711bcb6b1abfe754db2112863f54a866e29ff07d2f2a123690",
}
# Bounds in the 10 px/degree global grid. Close-up maps have 30 px/degree.
JUNOCAM_DETAIL_BOX = (2820, 640, 3260, 1160)
FILES = {
    "mercury": "https://upload.wikimedia.org/wikipedia/commons/0/04/Mercury_-_complete_mono_basemap_2500mpp_equirectangular.png",
    "venus": SCOPE + "4k_venus_atmosphere.jpg",
    "venus-surface": SCOPE + "8k_venus_surface.jpg",
    "mars": SCOPE + "8k_mars.jpg",
    "jupiter": "https://junodownloads.s3.amazonaws.com/junocam_maps/JunoCam-global-maps_PJ1-PJ12.zip",
    "saturn": CASSINI_SOURCES["saturn"][1],
    "uranus": SCOPE + "2k_uranus.jpg",
    "neptune": SCOPE + "2k_neptune.jpg",
    "ring": CASSINI_SOURCES["ring"][1],
}


def fetch_resource(item, cache):
    key, url = item
    if key in ("saturn","ring"):
        return key, fetch_cassini(key,cache)
    path = cache / (JUNOCAM_MAP if key == "jupiter" else key)
    if not path.exists():
        request = Request(url, headers={"User-Agent": "Mozilla/5.0 SolarAtlas/1.0"})
        with urlopen(request, timeout=90) as response:
            content = response.read()
        if key == "jupiter":
            with ZipFile(BytesIO(content)) as archive:
                content = archive.read(JUNOCAM_MAP)
            verify_junocam(content)
        with Image.open(BytesIO(content)) as check:
            check.verify()
        path.write_bytes(content)
    elif key == "jupiter":
        verify_junocam(path.read_bytes())
    return key, path


def verify_junocam(content):
    if hashlib.sha256(content).hexdigest() != JUNOCAM_SHA256:
        raise ValueError("Unexpected JunoCam PJ9 source checksum")


def prepare_junocam(image):
    pixels = np.array(image, dtype=np.float32)
    height, width = pixels.shape[:2]

    # The PJ9 exposures differ across the ±180° meridian.
    fade = np.cos(np.linspace(0, np.pi/2, 80, dtype=np.float32)) ** 2
    correction = (pixels[:, -1] - pixels[:, 0]) * .5
    pixels[:, :80] += correction[:, None, :] * fade[None, :, None]
    pixels[:, -80:] -= correction[:, None, :] * fade[None, ::-1, None]

    # Continue the adjacent colors into the incomplete polar strips.
    for cap, rows in ((pixels, 120), (pixels[::-1], 50)):
        edge = cap[rows].copy()
        pole = edge.mean(axis=0)
        weight = np.sin(np.linspace(0, np.pi/2, rows, endpoint=False, dtype=np.float32)) ** 2
        cap[:rows] = pole + (edge - pole) * weight[:, None, None]

    # The 10 pixels/degree source is one column short of a 2:1 grid.
    if width + 1 != 2 * height:
        raise ValueError(f"Unexpected JunoCam PJ9 grid {width} × {height}")
    pixels = np.concatenate((pixels, pixels[:, :1]), axis=1)
    updated = Image.fromarray(np.clip(pixels, 0, 255).astype(np.uint8))
    luma = updated.convert("L")
    fine = np.asarray(luma.filter(ImageFilter.GaussianBlur(1.1)), dtype=np.float32)
    broad = np.asarray(luma.filter(ImageFilter.GaussianBlur(5)), dtype=np.float32)
    latitude = np.abs((np.arange(height) + .5) / 10 - 90)
    equatorial_gain = np.clip((27 - latitude) / 12, 0, 1)
    correction = np.clip((fine - broad) * 1.15, -13, 13) * equatorial_gain[:, None]
    pixels += correction[..., None]
    pixels[:, -1] = pixels[:, 0]
    return Image.fromarray(np.clip(np.rint(pixels), 0, 255).astype(np.uint8))


def junocam_detail_sources(cache):
    for number, expected in JUNOCAM_CLOSEUPS.items():
        name = f"PJ09-frame-{number}.png"
        path = cache / name
        url = (JUNOCAM_CLOSEUP_ROOT + f"JNCE_2017297_09C000{number}_V01-raw.bmp_cyl_"
               "30px_30.297000s_cx814.0_000000_taylorIncEm.bmp_sphC_.png")
        if path.exists():
            content = path.read_bytes()
        else:
            request = Request(url, headers={"User-Agent": "Mozilla/5.0 SolarAtlas/1.0"})
            with urlopen(request, timeout=90) as response:
                content = response.read()
        if hashlib.sha256(content).hexdigest() != expected:
            raise ValueError(f"Unexpected JunoCam PJ9 image {number} checksum")
        if not path.exists():
            path.write_bytes(content)
        yield url, expected, path


def build_junocam_detail(base, cache):
    x0, y0, x1, y1 = JUNOCAM_DETAIL_BOX
    size = ((x1-x0)*3, (y1-y0)*3)
    total = np.zeros((size[1],size[0]), dtype=np.float32)
    weights = np.zeros_like(total)
    sources = []
    for url, digest, path in junocam_detail_sources(cache):
        with Image.open(path) as frame:
            if frame.size != (5400,10800):
                raise ValueError(f"Unexpected PJ9 projection size {frame.size}")
            # The source places latitude along its horizontal axis.
            tile = frame.transpose(Image.Transpose.ROTATE_90).crop(
                tuple(coord*3 for coord in JUNOCAM_DETAIL_BOX)
            )
        pixels = np.asarray(tile)
        valid = ((pixels.max(axis=2)>35) & (pixels.min(axis=2)<230)).astype(np.uint8)*255
        reduced = Image.fromarray(valid).resize((size[0]//4,size[1]//4), Image.Resampling.BOX)
        mask = reduced.filter(ImageFilter.MinFilter(7)).filter(ImageFilter.GaussianBlur(3))
        weight = np.asarray(mask.resize(size, Image.Resampling.BILINEAR),dtype=np.float32)/255
        luma = tile.convert("L")
        fine = np.asarray(luma.filter(ImageFilter.GaussianBlur(1)), dtype=np.float32)
        coarse = np.asarray(luma.filter(ImageFilter.GaussianBlur(18)), dtype=np.float32)
        # Transfer the measured fine structure while retaining the atlas's color and exposure.
        total += weight * np.clip((fine-coarse)*2.15,-48,48)
        weights += weight
        sources.append({"url":url,"sha256":digest})

    backdrop = base.crop(JUNOCAM_DETAIL_BOX).resize(size,Image.Resampling.LANCZOS)
    backdrop = backdrop.filter(ImageFilter.GaussianBlur(10))
    color = np.asarray(backdrop,dtype=np.float32) + (total/np.maximum(weights,.001))[...,None]
    y,x = np.ogrid[:size[1],:size[0]]
    feather = np.minimum(
        np.minimum(x,size[0]-1-x),np.minimum(y,size[1]-1-y)
    )
    alpha = np.clip(weights,0,1) * np.clip(feather/55,0,1)
    rgba = np.dstack((np.clip(color,0,255),alpha*255)).round().astype(np.uint8)
    output = OUTPUT / "jupiter-equator.webp"
    Image.fromarray(rgba).save(output,quality=92,method=6)
    return {"sources":sources,"gridBox":JUNOCAM_DETAIL_BOX,"size":size,
            "sha256":hashlib.sha256(output.read_bytes()).hexdigest()}


def globe_preview(key, surface, rings=None):
    # Orthographic portrait with a common off-axis studio light.
    size = 448
    scale = 2.38 if rings is not None else 1.06
    yy, xx = np.mgrid[0:size, 0:size]
    x = ((xx + .5) * 2 / size - 1) * scale
    y = (1 - (yy + .5) * 2 / size) * scale
    angle = np.radians(15 if rings is not None else 0)
    u = x * np.cos(angle) + y * np.sin(angle)
    v = -x * np.sin(angle) + y * np.cos(angle)
    z = np.sqrt(np.maximum(0, 1 - x*x - y*y))
    visible = x*x + y*y <= 1
    tilt = np.radians(20 if rings is not None else -18 if key == "jupiter" else 6)
    latitude = np.arcsin(np.clip(v * np.cos(tilt) + z * np.sin(tilt), -1, 1))
    longitude = np.arctan2(u, z*np.cos(tilt) - v*np.sin(tilt))
    centre = np.radians({"jupiter":-92, "mars":-52}.get(key, 0))
    texture = np.asarray(surface)
    h,w = texture.shape[:2]
    tx = ((longitude + centre) / (2*np.pi) * w + w/2).astype(int) % w
    ty = np.clip(((.5 - latitude/np.pi) * h).astype(int), 0, h-1)
    light = .15 + .9 * np.maximum(0, -.58*x + .34*y + .74*z)**.72
    disk = np.clip(texture[ty, tx] * light[...,None], 0, 255)
    result = np.zeros((size,size,4), dtype=np.uint8)
    result[visible, :3] = disk[visible]
    result[visible, 3] = 255
    if rings is not None:
        ring_radius = np.sqrt(u*u + (v / np.sin(tilt))**2)
        ring_z = -v / np.tan(tilt)
        foreground = ~visible | (ring_z > z)
        mask = (ring_radius >= 1.11) & (ring_radius < 2.34) & foreground
        strip = np.asarray(rings)[0]
        index = np.clip(((ring_radius - 1.11)/1.23 * len(strip)).astype(int), 0, len(strip)-1)
        rgba = strip[index].astype(float)
        rgba[...,:3] = np.clip(rgba[...,:3] * 1.32, 0, 255)
        opacity = rgba[...,3:4] / 255
        base_alpha = result[...,3:4] / 255
        combined = opacity + base_alpha*(1-opacity)
        rgb = (rgba[...,:3]*opacity + result[...,:3]*base_alpha*(1-opacity)) / np.maximum(combined, 1e-6)
        result[mask,:3] = rgb[mask]
        result[mask,3] = (combined[:,:,0]*255)[mask]
    Image.fromarray(result).resize((224,224), Image.Resampling.LANCZOS).save(OUTPUT / f"{key}-thumb.webp", quality=92)


def build(inputs, cache):
    ring_strip = None
    manifest = OUTPUT / "atlas-sources.json"
    report = {}
    if set(inputs)!=set(FILES) and manifest.exists():
        report = json.loads(manifest.read_text(encoding="utf-8"))
    if "ring" in inputs:
        ring_strip = ring_atlas(inputs["ring"])
        for level,width in [("low",512), ("medium",2048), ("high",8192)]:
            ring_strip.resize((width,4),Image.Resampling.LANCZOS).save(OUTPUT / f"ring-{level}.png")
    for key, path in inputs.items():
        if key == "ring":
            continue
        if key == "saturn":
            native_size, source_format = (3601,1801), "FITS"
            image = saturn_atlas(path,fetch_cassini("mt2",cache))
            polar = north_cap(image,fetch_cassini("polar",cache),OUTPUT / "saturn-polar.webp")
            image.resize((2048,1024),Image.Resampling.LANCZOS).save(
                OUTPUT / "saturn-compact.webp",quality=89,method=6
            )
        else:
            with Image.open(path) as original:
                native_size, source_format = original.size, original.format
                image = original.convert("RGB")
        if key == "jupiter":
            image = prepare_junocam(image)
            image.resize((2048,1024),Image.Resampling.LANCZOS).save(
                OUTPUT / "jupiter-compact.webp", quality=87, method=6
            )
        for level,width in [("low",512), ("medium",min(1536,image.width)), ("high",min(8192,image.width))]:
            surface = image if width == image.width else image.resize((width,width//2),Image.Resampling.LANCZOS)
            output = OUTPUT / f"{key}-{level}.jpg"
            direct = level == "high" and key != "jupiter" and source_format == "JPEG" and surface.size == native_size
            if direct:
                # Do not re-encode an already-compressed native RGB atlas.
                shutil.copyfile(path, output)
            elif level == "high":
                # Preserve the grayscale encoding of the Mercury mosaic.
                if key == "mercury": surface = surface.convert("L")
                surface.save(output, quality=97, subsampling=0, optimize=True)
            else:
                surface.save(output, quality=88, optimize=True)
            if level == "high":
                report[key] = {
                    "source":FILES[key], "native":native_size, "packaged":surface.size,
                    "nativeJpegCopied":direct, "bytes":output.stat().st_size,
                    "sha256":hashlib.sha256(output.read_bytes()).hexdigest()
                }
        if key == "jupiter":
            report[key].update(sourceEntry=JUNOCAM_MAP, sourceSha256=JUNOCAM_SHA256,
                               equator=build_junocam_detail(image,cache))
        if key == "saturn":
            report[key].update(sourceSha256=CASSINI_SOURCES["saturn"][2],polar=polar,
                               infrared={"source":CASSINI_SOURCES["mt2"][1],"sha256":CASSINI_SOURCES["mt2"][2]},
                               rings={"source":CASSINI_SOURCES["ring"][1],
                                      "sourceSha256":CASSINI_SOURCES["ring"][2],
                                      "sha256":hashlib.sha256((OUTPUT / "ring-high.png").read_bytes()).hexdigest()})
        preview = image.resize((1024,512),Image.Resampling.LANCZOS)
        if key != "venus-surface":
            globe_preview(key,preview,ring_strip if key=="saturn" else None)
        print(key, image.size, flush=True)
    (OUTPUT / "atlas-sources.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache",type=Path,help="Use a persistent local download cache")
    target = parser.add_mutually_exclusive_group()
    target.add_argument("--jupiter-only", action="store_true", help="Rebuild only the JunoCam textures")
    target.add_argument("--saturn-only", action="store_true", help="Rebuild only the Cassini textures")
    args = parser.parse_args()
    OUTPUT.mkdir(exist_ok=True,parents=True)
    with TemporaryDirectory() as work:
        cache = args.cache or Path(work)
        cache.mkdir(exist_ok=True,parents=True)
        with ThreadPoolExecutor(3) as pool:
            keys = ("jupiter",) if args.jupiter_only else ("saturn","ring") if args.saturn_only else FILES
            inputs = dict(pool.map(lambda item: fetch_resource(item,cache),
                                   ((key,FILES[key]) for key in keys)))
        build(inputs, cache)


if __name__ == "__main__":
    main()
