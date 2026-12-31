"""Haritanın hazır kabartmasını üretir: public/kabartma/{z}/{x}/{y}.webp (512 px).

Bir kez koşulur, çıktısı depoda durur; çalışma anında yükselti için dışarı istek gitmez.
Kaynak: AWS Terrain Tiles (terrarium). Dünya z0-4, Batı ve Orta Avrupa z5-6.
    python scripts/kabartma.py <önbellek klasörü>        (numpy, pillow)
"""
import sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

CACHE = Path(sys.argv[1])
OUT = Path(__file__).resolve().parent.parent / "public" / "kabartma"
URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
# Batı, doğu, kuzey, güney; z6 karosu (512 px) sınırlarına yuvarlanır. src/components/harita/altlik.ts ile aynı.
EUROPE = (30, 36, 18, 26)
# Karolar öne çıksın diye soluk; yalnız yükseklik okunur.
RAMP = [(-30, "d3ddc6"), (80, "d9e0c4"), (300, "e2dfbd"), (700, "e3d0a6"), (1300, "d6b78e"), (2200, "c9a688"), (3400, "f3eee6"), (6000, "fffdf9")]
SEA = [(-9000, "4f8f9f"), (-4000, "5f9dab"), (-1500, "74aeb8"), (-200, "8fc0c5"), (-30, "a3cdcf")]


def rgb(h):
    return [int(h[i : i + 2], 16) for i in (0, 2, 4)]


def tile(z, x, y):
    f = CACHE / f"{z}_{x}_{y}.png"
    if not f.exists():
        with urllib.request.urlopen(URL.format(z=z, x=x, y=y), timeout=40) as r:
            f.write_bytes(r.read())
    a = np.asarray(Image.open(f).convert("RGB"), np.float32)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


def mosaic(z, x0, x1, y0, y1):
    keys = [(x, y) for y in range(y0, y1) for x in range(x0, x1)]
    with ThreadPoolExecutor(24) as pool:
        got = list(pool.map(lambda k: tile(z, *k), keys))
    m = np.zeros(((y1 - y0) * 256, (x1 - x0) * 256), np.float32)
    for (x, y), t in zip(keys, got):
        m[(y - y0) * 256 : (y - y0 + 1) * 256, (x - x0) * 256 : (x - x0 + 1) * 256] = t
    return m


def ramp(e, stops):
    xs = [s[0] for s in stops]
    cs = np.array([rgb(s[1]) for s in stops], np.float32)
    return np.stack([np.interp(e, xs, cs[:, i]) for i in range(3)], -1)


def paint(e, z, y0):
    """e: z zoom'unda (512 px karo) yükselti; y0: ilk satırın dünya pikseli."""
    n = 512 * 2**z
    lat = np.arctan(np.sinh(np.pi * (1 - 2 * (np.arange(e.shape[0]) + y0 + 0.5) / n)))
    metre = 40075016.7 * np.cos(lat)[:, None] / n
    boost = 9 * 0.62 ** max(0, z - 2)  # uzak ölçekte eğim kaybolur, yükseklik abartılır
    gy, gx = np.gradient(np.where(e < 0, e * 0.35, e))
    dx, dy = gx / metre * boost, gy / metre * boost
    # Işık kuzeybatıdan, 45 derece.
    shade = (0.7071 + 0.5 * (dx + dy)) / np.sqrt(1 + dx * dx + dy * dy)
    k = np.clip((shade - 0.7071) * 1.15, -0.42, 0.24)[..., None]
    base = np.where((e < -30)[..., None], ramp(e, SEA), ramp(np.maximum(e, -30), RAMP))
    dark = np.array(rgb("3d5a55"), np.float32)
    return np.where(k < 0, base * (1 + k) + dark * -k * 0.75, base + (255 - base) * k).clip(0, 255).astype(np.uint8)


def save(img, z, x0, y0):
    for j in range(img.shape[0] // 512):
        for i in range(img.shape[1] // 512):
            f = OUT / str(z) / str(x0 + i) / f"{y0 + j}.webp"
            f.parent.mkdir(parents=True, exist_ok=True)
            Image.fromarray(img[j * 512 : (j + 1) * 512, i * 512 : (i + 1) * 512]).save(f, quality=62, method=6)


def half(e):
    return e.reshape(e.shape[0] // 2, 2, e.shape[1] // 2, 2).mean((1, 3))


CACHE.mkdir(parents=True, exist_ok=True)
world = mosaic(5, 0, 32, 0, 32)
for z in range(4, -1, -1):
    save(paint(world, z, 0), z, 0, 0)
    world = half(world)
x0, x1, y0, y1 = EUROPE
europe = mosaic(7, x0 * 2, x1 * 2, y0 * 2, y1 * 2)
for z in (6, 5):
    save(paint(europe, z, y0 * 512), z, x0, y0)
    europe, x0, y0 = half(europe), x0 // 2, y0 // 2
