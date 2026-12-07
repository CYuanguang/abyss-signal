"""Audit local high-detail maps and optionally the bytes served by the website.
Run: python scripts/check-atlases.py [--url http://127.0.0.1:4173/]
Requires Pillow. Works offline without --url.
"""
import argparse
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen
from urllib.parse import urljoin
from PIL import Image

root = Path(__file__).resolve().parents[1] / "assets" / "maps"
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--url")
base = parser.parse_args().url
manifest = json.loads((root / "atlas-sources.json").read_text())
expected = {"mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "venus-surface"}
assert set(manifest) == expected, "incomplete manifest"
for key, spec in manifest.items():
    for level,width in (("low",512),("medium",1536),("high",spec["packaged"][0])):
        name = f"{key}-{level}.jpg"
        path = root / name
        with Image.open(path) as image:
            assert image.format == "JPEG" and image.size == (width,width//2), name
            image.load()
        if level == "high":
            digest = hashlib.sha256(path.read_bytes()).hexdigest()
            assert digest == spec["sha256"] and path.stat().st_size == spec["bytes"], name
            # The JunoCam map omits the duplicate wrap column.
            native_width = spec["native"][0] + (1 if key == "jupiter" else 0)
            assert width <= native_width and width <= 8192, name
        if base:
            with urlopen(urljoin(base.rstrip("/")+"/","assets/maps/"+name), timeout=15) as response:
                assert response.status == 200 and response.read() == path.read_bytes(), name
    if key == "jupiter":
        detail = spec["equator"]
        path = root / "jupiter-equator.webp"
        with Image.open(path) as image:
            assert image.mode == "RGBA" and image.size == tuple(detail["size"])
            assert image.getchannel("A").getextrema() == (0,255)
        assert hashlib.sha256(path.read_bytes()).hexdigest() == detail["sha256"]
        if base:
            with urlopen(urljoin(base.rstrip("/")+"/","assets/maps/"+path.name),timeout=15) as response:
                assert response.status == 200 and response.read() == path.read_bytes()
    if key == "saturn":
        polar = root / "saturn-polar.webp"
        with Image.open(polar) as image:
            assert image.mode == "RGBA" and image.size == tuple(spec["polar"]["size"])
            assert image.getchannel("A").getextrema() == (0,255)
        ring = root / "ring-high.png"
        with Image.open(ring) as image:
            assert image.mode == "RGBA" and image.size == (8192,4)
            alpha = image.getchannel("A")
            radius_pixel = lambda radius: int((radius/60268-1.11)/(2.34-1.11)*8192)
            assert alpha.getpixel((radius_pixel(115000),1)) > alpha.getpixel((radius_pixel(119300),1))
            assert alpha.getpixel((radius_pixel(133589),1)) < alpha.getpixel((radius_pixel(133400),1))
        for path, item in ((polar,spec["polar"]),(ring,spec["rings"])):
            assert hashlib.sha256(path.read_bytes()).hexdigest() == item["sha256"]
            if base:
                with urlopen(urljoin(base.rstrip("/")+"/","assets/maps/"+path.name),timeout=15) as response:
                    assert response.status == 200 and response.read() == path.read_bytes()
    print(key, *spec["packaged"])
print("PASS: all 8 image layers x 3 levels; all high-detail checksums and dimensions")
