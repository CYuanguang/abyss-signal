"""Build offline cell-centered relief levels from NOAA's 60-arcsecond ice-surface DEM.

Requires Python 3, NumPy and Pillow (libtiff). Supply --source to use a local
download. Each output contains horizontally differenced signed metre values.
"""
import argparse
import gzip
import hashlib
import json
import struct
import tempfile
from pathlib import Path
from urllib.request import urlretrieve
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1] / "data" / "earth-relief"
SOURCE = ("https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/60s/"
          "60s_surface_elev_gtif/ETOPO_2022_v1_60s_N90W180_surface.tif")
SHA256 = "9d27d4b8ea8e76977e2988bca667d7c8fa68b927355feffcddd6b4875a7fd08e"
LEVELS = {"base": 12, "medium": 6, "detail": 3}
# Longitude east, latitude north. Wide limits separate geography and orientation mistakes.
PLACES = {"Tibetan Plateau": (88.5, 32.5, 3500, 6500),
          "central Pacific": (-145, 0, -6000, -3000),
          "Greenland ice sheet": (-42, 72, 2000, 3500),
          "Andean Altiplano": (-67.5, -21, 3000, 6000),
          "Dead Sea": (35.45, 31.5, -600, -40)}


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def pack(level, grid, step):
    height, width = grid.shape
    delta = grid.copy()
    np.subtract(grid[:, 1:], grid[:, :-1], out=delta[:, 1:])
    words = delta.view(np.uint16)
    target = ROOT / (level + ".bin")
    with target.open("wb") as raw, gzip.GzipFile(filename="", mode="wb", fileobj=raw,
                                                 compresslevel=7, mtime=0) as packed:
        packed.write(struct.pack("<4sII", b"ERH1", width, height))
        packed.write(words.astype(np.uint8).tobytes())
        packed.write((words >> 8).astype(np.uint8).tobytes())
    samples = {}
    for place, (lon, lat, low, high) in PLACES.items():
        i, j = int((lon + 180) * width / 360), int((90 - lat) * height / 180)
        samples[place] = int(grid[j, i])
        assert low < samples[place] < high, (place, samples[place], level)
    print(level, step, grid.shape, samples, target.stat().st_size, flush=True)
    return dict(width=width, height=height, arcminutes=step, minMetres=int(grid.min()),
                maxMetres=int(grid.max()), testCells=samples, bytes=target.stat().st_size,
                sha256=digest(target))


def build(source):
    if digest(source) != SHA256:
        raise ValueError("ETOPO source SHA-256 mismatch")
    # The source is pinned above and decoded in latitude strips.
    Image.MAX_IMAGE_PIXELS = None
    grids = {k: np.empty((10800 // step, 21600 // step), np.int16)
             for k, step in LEVELS.items()}
    with Image.open(source) as image:
        assert image.mode == "F" and image.size == (21600, 10800)
        assert image.tag_v2[33922][3:5] == (-180., 90.)
        assert np.allclose(image.tag_v2[33550][:2], [1 / 60] * 2)
        for y in range(0, image.height, 120):
            values = np.asarray(image.crop((0, y, image.width, y + 120)))
            assert np.isfinite(values).all() and -16384 < np.min(values) <= np.max(values) < 16384
            for k, step in LEVELS.items():
                # Equal angular cells, arithmetic mean followed by round to nearest metre.
                block = values.reshape(120 // step, step, image.width // step, step)
                means = block.mean(axis=(1, 3), dtype=np.float64)
                grids[k][y // step:(y + 120) // step] = np.rint(means)
    manifest = {key: pack(key, grids[key], step) for key, step in LEVELS.items()}
    (ROOT / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--source", type=Path)
    source = args.parse_args().source
    ROOT.mkdir(parents=True, exist_ok=True)
    if source:
        build(source)
    else:
        with tempfile.TemporaryDirectory() as working:
            download = Path(working) / "etopo.tif"
            urlretrieve(SOURCE, download)
            build(download)
