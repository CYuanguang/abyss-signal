"""Rebuild the binary geographic vector mesh (Python 3, Shapely 2.1+)."""
import argparse
import hashlib
import json
import math
import struct
from pathlib import Path
from urllib.request import urlopen

from shapely import box, constrained_delaunay_triangles
from shapely.geometry import shape

SOURCE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_land.geojson"
SHA256 = "e874b27a51d146452be360cafb3cc50c86001074a67d534113e6534682f9826b"
ROOT = Path(__file__).resolve().parents[1]


def polygons(geometry):
    if geometry.is_empty:
        return
    if geometry.geom_type == "Polygon":
        yield geometry
    elif hasattr(geometry, "geoms"):
        for part in geometry.geoms:
            yield from polygons(part)


def quantize(point):
    return tuple(round(coord * 100) for coord in point[:2])


def main():
    args = argparse.ArgumentParser()
    args.add_argument("--source", type=Path, help="Use an already downloaded GeoJSON.")
    path = args.parse_args().source
    raw = path.read_bytes() if path else urlopen(SOURCE, timeout=60).read()
    if hashlib.sha256(raw).hexdigest() != SHA256:
        raise ValueError("Source SHA-256 differs. Review the dataset before rebuilding.")
    index = {}
    points, triangles, rings, coast = [], [], [], []
    tile = 3
    for feature in json.loads(raw)["features"]:
        land = shape(feature["geometry"]).simplify(0.025, preserve_topology=True)
        for poly in polygons(land):
            for ring in [poly.exterior, *poly.interiors]:
                boundary = [quantize(p) for p in list(ring.coords)[:-1]]
                if len(boundary) >= 3:
                    rings.append(len(boundary))
                    coast.extend(boundary)
            west, south, east, north = poly.bounds
            for x in range(math.floor(west / tile) * tile, math.ceil(east / tile) * tile, tile):
                for y in range(math.floor(south / tile) * tile, math.ceil(north / tile) * tile, tile):
                    cell = box(x, y, x + tile, y + tile)
                    if not poly.intersects(cell):
                        continue
                    for patch in polygons(poly.intersection(cell)):
                        for tri in constrained_delaunay_triangles(patch).geoms:
                            a, b, c = map(quantize, list(tri.exterior.coords)[:3])
                            area = (b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0])
                            if not area:
                                continue
                            for point in (a, b, c) if area > 0 else (a, c, b):
                                if point not in index:
                                    index[point] = len(points)
                                    points.append(point)
                                triangles.append(index[point])
    with (ROOT / "data/earth-land.bin").open("wb") as out:
        out.write(struct.pack("<4sIIII", b"EL01", len(points), len(triangles), len(rings), len(coast)))
        for point in points:
            out.write(struct.pack("<hh", *point))
        out.write(struct.pack(f"<{len(triangles)}I", *triangles))
        out.write(struct.pack(f"<{len(rings)}I", *rings))
        for point in coast:
            out.write(struct.pack("<hh", *point))
    print(f"{len(points):,} vertices, {len(triangles)//3:,} triangles, {len(rings):,} coastline rings.")


if __name__ == "__main__":
    main()
