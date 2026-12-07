"""Build the two globe meshes from Natural Earth land and lake polygons.
Requires Python 3, NumPy, and Shapely 2.1+. Use --cache DIR to reuse source downloads.
"""
import argparse
import hashlib
import json
from pathlib import Path
import struct
from urllib.request import urlopen

import numpy as np
import shapely
from shapely.geometry import box, shape

ROOT = Path(__file__).resolve().parents[1]
REV = "ca96624a56bd078437bca8184e78163e5039ad19"
BASE_URL = f"https://raw.githubusercontent.com/nvkelso/natural-earth-vector/{REV}/geojson/"
SOURCES = {
    "land": "1ac90796408bc6ad6911d69448485d3c4dbf2190370080368a09976e1c9f7416",
    "lakes": "2d036f53dedec578001c5c30c2959ee7d4eebc1306900fa4367c49929ec8f2d9",
}
LEVELS = {
    "base": ("earth-land.bin", b"EL01", .04, 100, "<i2"),
    "hd": ("earth-land-hd.bin", b"EL02", .003, 10000, "<i4"),
}


def polygons(geometry):
    if geometry.is_empty:
        return
    if geometry.geom_type == "Polygon":
        yield geometry
    elif hasattr(geometry, "geoms"):
        for part in geometry.geoms:
            yield from polygons(part)


def load_layer(name, cache):
    filename = f"ne_10m_{name}.geojson"
    path = cache / filename if cache else None
    raw = path.read_bytes() if path and path.exists() else urlopen(BASE_URL + filename, timeout=90).read()
    if hashlib.sha256(raw).hexdigest() != SOURCES[name]:
        raise ValueError(f"{name} source SHA-256 mismatch")
    if path and not path.exists():
        path.write_bytes(raw)
    pieces = []
    for feature in json.loads(raw)["features"]:
        geom = shape(feature["geometry"])
        if not geom.is_valid:
            geom = shapely.make_valid(geom)
        pieces.extend(polygons(geom))
    return shapely.union_all(pieces)


def patches(poly):
    """Partition broad polygons so that straight triangle chords follow the globe."""
    west, south, east, north = poly.bounds
    if max(east - west, north - south) <= 3:
        yield poly
        return
    if east - west >= north - south:
        middle = round((west + east) * .5, 2)
        cells = (box(west, south, middle, north), box(middle, south, east, north))
    else:
        middle = round((south + north) * .5, 2)
        cells = (box(west, south, east, middle), box(west, middle, east, north))
    for cell in cells:
        for part in polygons(poly.intersection(cell)):
            yield from patches(part)


def build(ground, level):
    filename, magic, tolerance, scale, dtype = LEVELS[level]
    coast, triangles = [], []
    # Perform shoreline simplification before cutting the globe into mesh patches.
    simplified = shapely.simplify(ground, tolerance, preserve_topology=True)
    surface = shapely.set_precision(simplified, 1 / scale)
    for poly in polygons(surface):
        if level == "base" and poly.area < .012:
            continue
        for ring in [poly.exterior, *poly.interiors]:
            coast.append(np.rint(shapely.get_coordinates(ring)[:-1] * scale).astype(dtype))
        for part in patches(poly):
            faces = shapely.constrained_delaunay_triangles(part)
            xy = shapely.get_coordinates(faces).reshape(-1, 4, 2)[:, :3]
            if xy.size:
                triangles.append(np.rint(xy * scale).astype("int32"))
    faces = np.concatenate(triangles)
    # Use int64 for the high-resolution cross products.
    ab = (faces[:, 1] - faces[:, 0]).astype("int64")
    ac = (faces[:, 2] - faces[:, 0]).astype("int64")
    cross = ab[:, 0] * ac[:, 1] - ab[:, 1] * ac[:, 0]
    flipped = cross < 0
    faces[flipped] = faces[flipped][:, [0, 2, 1], :]
    faces = faces[cross != 0]
    vertices, indices = np.unique(faces.reshape(-1, 2), axis=0, return_inverse=True)
    lengths = np.asarray([len(ring) for ring in coast], dtype="<u4")
    boundary = np.concatenate(coast)
    path = ROOT / "data" / filename
    with path.open("wb") as out:
        out.write(struct.pack("<4sIIII", magic, len(vertices), indices.size, len(coast), len(boundary)))
        vertices.astype(dtype).tofile(out)
        indices.astype("<u4").tofile(out)
        lengths.tofile(out)
        boundary.tofile(out)
    print(f"{level}: {len(vertices):,} vertices, {len(faces):,} triangles, "
          f"{len(coast):,} coastline/lake rings, {path.stat().st_size:,} bytes", flush=True)


def check(level):
    """Check independent coastline parity and triangle coverage in the packed output."""
    filename, magic, _, scale, dtype = LEVELS[level]
    raw = (ROOT / "data" / filename).read_bytes()
    header, nv, ni, nr, count = struct.unpack_from("<4sIIII", raw)
    stride = np.dtype(dtype).itemsize * 2
    expected = 20 + (nv + count) * stride + (ni + nr) * 4
    if header != magic or len(raw) != expected or ni % 3:
        raise ValueError(f"Corrupt {filename} header or payload")
    coords = np.frombuffer(raw, dtype, nv * 2, 20).reshape(-1, 2) / scale
    offset = 20 + nv * stride
    indices = np.frombuffer(raw, "<u4", ni, offset).reshape(-1, 3)
    lengths = np.frombuffer(raw, "<u4", nr, offset + ni * 4)
    if np.any(lengths < 3) or sum(map(int, lengths)) != count:
        raise ValueError(f"Corrupt {filename} boundary rings")
    coast = np.frombuffer(raw, dtype, offset=offset + (ni + nr) * 4).reshape(-1, 2) / scale
    ends = np.cumsum(lengths).astype(int) - 1
    successors = np.roll(coast, -1, axis=0)
    successors[ends] = coast[np.r_[0, ends[:-1] + 1]]
    x0, y0 = coast.T
    x1, y1 = successors.T
    faces = coords[indices]
    lower, upper = faces.min(axis=1), faces.max(axis=1)
    landmarks = [
        ("Lake Superior", -87, 47.4, False), ("Lake Baikal", 108.65, 53.65, False),
        ("Lake Victoria", 32.8, -1.1, False), ("Caspian Sea", 50.6, 42.1, False),
        ("Isle Royale", -88.88, 47.99, True), ("Taiwan", 121, 23.75, True),
        ("Malta", 14.42, 35.89, True), ("Reunion", 55.53, -21.12, True),
        ("Pacific Ocean", -150, 0, False), ("Sahara", 12, 24, True), ("Antarctica", 0, -82, True),
    ]
    for name, lon, lat, land in landmarks:
        crosses = (y0 > lat) != (y1 > lat)
        crossing_x = x0[crosses] + (x1[crosses] - x0[crosses]) * (lat - y0[crosses]) / (y1[crosses] - y0[crosses])
        within_ring = np.count_nonzero(lon < crossing_x) % 2 == 1
        at = np.array([lon, lat])
        candidates = faces[np.all((at >= lower) & (at <= upper), axis=1)]
        edge = np.roll(candidates, -1, axis=1) - candidates
        ray = at - candidates
        det = edge[:, :, 0] * ray[:, :, 1] - edge[:, :, 1] * ray[:, :, 0]
        within_mesh = bool(np.any(np.all(det >= -1e-9, axis=1)))
        if within_ring != land or within_mesh != land:
            raise ValueError(f"{filename}: shoreline or mesh mismatch at {name}")
    print(f"{filename}: header, boundary rings and mesh pass {len(landmarks)} geographic probes")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path)
    parser.add_argument("--level", choices=[*LEVELS, "all"], default="all")
    parser.add_argument("--check", action="store_true", help="Verify packed data without downloading sources")
    args = parser.parse_args()
    levels = LEVELS if args.level == "all" else [args.level]
    if args.check:
        for level in levels:
            check(level)
        return
    if args.cache:
        args.cache.mkdir(parents=True, exist_ok=True)
    ground = load_layer("land", args.cache).difference(load_layer("lakes", args.cache))
    for level in levels:
        build(ground, level)
        check(level)


if __name__ == "__main__":
    main()
