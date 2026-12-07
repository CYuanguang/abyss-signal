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
from PIL import Image

OUTPUT = Path(__file__).resolve().parents[1] / "assets" / "maps"
SCOPE = "https://www.solarsystemscope.com/textures/download/"
JUNOCAM_MAP = "PJ09_cyl-map.jpg"
JUNOCAM_SHA256 = "50485377a2fa23a2684cb23d22b6a530f9ccb76100ffdcebacda75005e98e31c"
FILES = {
    "mercury": "https://upload.wikimedia.org/wikipedia/commons/0/04/Mercury_-_complete_mono_basemap_2500mpp_equirectangular.png",
    "venus": SCOPE + "4k_venus_atmosphere.jpg",
    "venus-surface": SCOPE + "8k_venus_surface.jpg",
    "mars": SCOPE + "8k_mars.jpg",
    "jupiter": "https://junodownloads.s3.amazonaws.com/junocam_maps/JunoCam-global-maps_PJ1-PJ12.zip",
    "saturn": SCOPE + "8k_saturn.jpg",
    "uranus": SCOPE + "2k_uranus.jpg",
    "neptune": SCOPE + "2k_neptune.jpg",
    "ring": SCOPE + "8k_saturn_ring_alpha.png",
}


def fetch_resource(item, cache):
    key, url = item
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
    return Image.fromarray(np.clip(pixels, 0, 255).astype(np.uint8))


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


def build(inputs):
    ring_strip = None
    manifest = OUTPUT / "atlas-sources.json"
    report = {}
    if "ring" in inputs:
        with Image.open(inputs["ring"]) as rings:
            # This texture represents a radial profile repeated vertically.
            ring_strip = rings.convert("RGBA").resize((8192,1),Image.Resampling.BOX)
        for level,width in [("low",512), ("medium",2048), ("high",8192)]:
            ring_strip.resize((width,4),Image.Resampling.LANCZOS).save(OUTPUT / f"ring-{level}.png")
    elif manifest.exists():
        report = json.loads(manifest.read_text(encoding="utf-8"))
    for key, path in inputs.items():
        if key == "ring":
            continue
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
            report[key].update(sourceEntry=JUNOCAM_MAP, sourceSha256=JUNOCAM_SHA256)
        preview = image.resize((1024,512),Image.Resampling.LANCZOS)
        if key != "venus-surface":
            globe_preview(key,preview,ring_strip if key=="saturn" else None)
        print(key, image.size, flush=True)
    (OUTPUT / "atlas-sources.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache",type=Path,help="Use a persistent local download cache")
    parser.add_argument("--jupiter-only", action="store_true", help="Rebuild only the JunoCam textures")
    args = parser.parse_args()
    OUTPUT.mkdir(exist_ok=True,parents=True)
    with TemporaryDirectory() as work:
        cache = args.cache or Path(work)
        cache.mkdir(exist_ok=True,parents=True)
        with ThreadPoolExecutor(3) as pool:
            sources = (("jupiter", FILES["jupiter"]),) if args.jupiter_only else FILES.items()
            inputs = dict(pool.map(lambda item: fetch_resource(item,cache),sources))
        build(inputs)


if __name__ == "__main__":
    main()
