"""Build compact WebP variants from the existing full-size atlases."""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1] / 'assets' / 'maps'
for name in ('mercury', 'mars', 'jupiter', 'venus-surface'):
    full = root / f'{name}-high.jpg'
    compact = root / f'{name}-compact.webp'
    with Image.open(full) as original:
        height = round(original.height * 4096 / original.width)
        image = original.convert('RGB').resize((4096, height), Image.Resampling.LANCZOS)
        image.save(compact, 'WEBP', quality=87, method=6)
    print(f'{name}: {full.stat().st_size:,} -> {compact.stat().st_size:,} bytes')
