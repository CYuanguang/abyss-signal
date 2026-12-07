"""Convert RESOLVE Ecoregions 2017 polygons to numeric biome IDs. Requires pyshp and Pillow."""
import argparse
import gzip
import hashlib
import struct
from pathlib import Path

import shapefile
from PIL import Image, ImageDraw

SOURCE = "https://storage.googleapis.com/teow2016/Ecoregions2017.zip"
SHA256 = "be36d6209e443038d02e309f0447c6e7f2a62f5fe60c605ffe90d064952f2a60"
OUTPUT = Path(__file__).resolve().parents[1] / "data/earth-biomes.bin.gz"
WIDTH, HEIGHT = 3600, 1800


def pixel(lon, lat):
    return ((lon + 180) * WIDTH / 360 - .5, (90 - lat) * HEIGHT / 180 - .5)


def build(source):
    if hashlib.sha256(source.read_bytes()).hexdigest() != SHA256:
        raise ValueError("Unexpected RESOLVE source file")
    result = Image.new("L", (WIDTH, HEIGHT))
    with shapefile.Reader(str(source), encoding="cp1252") as reader:
        for feature in reader.iterShapeRecords():
            biome = int(feature.record["BIOME_NUM"])
            if not 1 <= biome <= 14:
                continue
            # Draw each feature in its own mask so holes preserve previously drawn features.
            mask = Image.new("1", result.size)
            draw = ImageDraw.Draw(mask)
            geo = feature.shape.__geo_interface__
            polygons = geo["coordinates"] if geo["type"] == "MultiPolygon" else [geo["coordinates"]]
            for polygon in polygons:
                for index, ring in enumerate(polygon):
                    draw.polygon([pixel(*point[:2]) for point in ring], fill=int(index == 0))
            result.paste(biome, mask=mask)
    for longitude, latitude, expected in [(16, 24, 13), (-62, -4, 1), (22, -65, 0)]:
        x, y = pixel(longitude, latitude)
        assert result.getpixel((round(x), round(y))) == expected
    payload = struct.pack("<4sHH", b"BIO1", WIDTH, HEIGHT) + result.tobytes()
    OUTPUT.write_bytes(gzip.compress(payload, compresslevel=9, mtime=0))
    print(f"{OUTPUT.name}: {WIDTH} x {HEIGHT}, {OUTPUT.stat().st_size:,} bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help=f"ZIP downloaded from {SOURCE}")
    build(parser.parse_args().source)
