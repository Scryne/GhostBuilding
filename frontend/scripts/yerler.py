"""Arayüzün gösterdiği ölçülmüş yerleri hazırlar: src/olcum/yerler.json ve public/karo/.

Sayılar yeniden hesaplanmaz; docs/ altındaki kayıtlı ölçümlerden okunur:
reference-scan.json (27 referans yeri), calibration-z16*.json (60 sıradan yer),
olcum-bina-izleri-ml-osm.json, olcum-ton-farki.json. Karolar verilen klasörden alınır, ağa çıkılmaz.
    python scripts/yerler.py <karo klasörü>     içinde {kaynak}_16_{x}_{y}.jpg   (pillow)
"""
import ast
import json
import math
import sys
import unicodedata
from pathlib import Path

from PIL import Image

TILES = Path(sys.argv[1])
FRONT = Path(__file__).resolve().parent.parent
ROOT = FRONT.parent
OUT = FRONT / "public" / "karo"
STRIP = 72  # kıyas şeridindeki küçük karo
SHORT = {
    "Groom Lake (Area 51), ABD": "Groom Lake", "Pine Gap, Avustralya": "Pine Gap",
    "RAF Menwith Hill, Birleşik Krallık": "Menwith Hill", "Yongbyon, Kuzey Kore": "Yongbyon",
    "Natanz, İran": "Natanz", "Dimona, İsrail": "Dimona", "Île Longue, Fransa": "Île Longue",
    "Istres-Le Tubé hava üssü, Fransa": "Istres-Le Tubé", "Volkel hava üssü, Hollanda": "Volkel",
    "Sivastopol körfezi": "Sivastopol", "Brest askeri limanı, Fransa": "Brest",
    "Cherbourg askeri limanı, Fransa": "Cherbourg", "Taverny hava üssü (BA 921), Fransa": "Taverny",
    "Mont Verdun (BA 942), Fransa": "Mont Verdun", "CEA Valduc, Fransa": "Valduc",
    "Marcoule nükleer sahası, Fransa": "Marcoule", "Saint-Dizier hava üssü (BA 113), Fransa": "Saint-Dizier",
    "Avord hava üssü (BA 702), Fransa": "Avord", "Luxeuil hava üssü (BA 116), Fransa": "Luxeuil",
    "Kadıköy, İstanbul": "Kadıköy", "Berlin Mitte": "Berlin", "Paris merkez": "Paris",
    "Iowa tarım alanı": "Iowa", "Tours merkez": "Tours", "Reims merkez": "Reims",
    "Montpellier merkez": "Montpellier",
}
# Taban listesindeki adlar ASCII/İngilizce; ekranda Türkçe yazılır.
NAMES = {
    "Istanbul Kadikoy": "Kadıköy", "Ankara Kizilay": "Ankara", "Izmir Alsancak": "İzmir", "Konya merkez": "Konya",
    "Eskisehir": "Eskişehir", "Berlin Mitte": "Berlin", "Madrid Centro": "Madrid", "Rome Trastevere": "Roma",
    "Warsaw": "Varşova", "Chicago Loop": "Chicago", "Mexico City": "Meksiko", "Bogota": "Bogotá",
    "Sao Paulo": "São Paulo", "Cairo Zamalek": "Kahire", "Casablanca": "Kazablanka", "Mumbai Bandra": "Mumbai",
    "Jakarta": "Cakarta", "Seoul": "Seul", "Iowa farmland": "Iowa tarlaları", "Anatolia farmland": "Anadolu tarlaları",
    "Ukraine farmland": "Ukrayna tarlaları", "Sahara edge": "Sahra kıyısı", "Norway coast": "Norveç kıyısı",
    "Amazon edge": "Amazon kıyısı", "Alps valley": "Alp vadisi", "Scottish highlands": "İskoç dağları",
}


def read(name):
    return json.loads((ROOT / "docs" / name).read_text(encoding="utf-8"))


def tile(lat, lng, z=16):
    n = 2**z
    p = math.radians(lat)
    return int((lng + 180) / 360 * n), int((1 - math.asinh(math.tan(p)) / math.pi) / 2 * n)


def image(provider, lat, lng):
    x, y = tile(lat, lng)
    im = Image.open(TILES / f"{provider}_16_{x}_{y}.jpg").convert("RGB")
    return im if im.width == 256 else im.resize((256, 256), Image.LANCZOS)


def slug(text):
    plain = unicodedata.normalize("NFKD", text.replace("ı", "i")).encode("ascii", "ignore").decode()
    return plain.lower().replace(" ", "-")


def constants(path):
    """Taban koordinatları kalibrasyon betiğinden okunur; betik çalıştırılmaz."""
    tree = ast.parse((ROOT / "backend" / "scripts" / path).read_text(encoding="utf-8"))
    return {n.target.id: ast.literal_eval(n.value) for n in tree.body if isinstance(n, ast.AnnAssign)}


OUT.mkdir(parents=True, exist_ok=True)
buildings = read("olcum-bina-izleri-ml-osm.json")
tones = read("olcum-ton-farki.json")
places = []
for r in read("reference-scan.json")["konumlar"]:
    short = SHORT.get(r["konum"], r["konum"])
    key = slug(short)
    for p in r["kaynaklar"]:
        image(p, r["lat"], r["lng"]).save(OUT / f"{key}_{p}.webp", quality=84, method=6)
    b = buildings.get(r["konum"], {})
    x, y = tile(r["lat"], r["lng"])
    places.append({
        "id": key, "name": r["konum"], "short": short, "kind": r["tur"], "lat": r["lat"], "lng": r["lng"], "x": x, "y": y,
        "providers": r["kaynaklar"], "rawDiff": round(r["ham_piksel_farki"], 2), "rawBlur": r["ham_sansur"],
        "diff": round(r["piksel_puani"], 2), "blur": round(r["bulaniklik_puani"], 2), "flagged": bool(r["anomaliler"]),
        "osm": b.get("osm"), "ml": b.get("ml"),
        # İki kaynakta tek çift vardır; üç kaynakta ölçülen çift, puanın çiftinden başka olabilir.
        "tone": tones[r["konum"]]["ton_esit"] if len(r["kaynaklar"]) == 2 and r["konum"] in tones else None,
    })

coords = constants("calibrate_diff.py")
baseline = {}
for n, doc, group in ((2, "calibration-z16.json", "BASELINE_LOCATIONS"), (3, "calibration-z16-fransa.json", "FRANCE_BASELINE")):
    data = read(doc)
    where = {name: (lat, lng) for name, lat, lng in coords[group]}
    rows = [r for r in data["rows"] if len(r["kaynaklar"]) == n]
    # Şeritte yerin en ayrıntılı karosu değil, her yerde aynı kaynak (Esri) durur: seçme yapılmaz.
    sheet = Image.new("RGB", (STRIP * len(rows), STRIP))
    for i, r in enumerate(rows):
        sheet.paste(image("esri", *where[r["konum"]]).resize((STRIP, STRIP), Image.LANCZOS), (i * STRIP, 0))
    sheet.save(OUT / f"taban-{n}.webp", quality=80, method=6)
    pick = lambda d: {"p90": d["p90"], "p99": d["p99"], "max": d["max"]}  # noqa: E731
    baseline[n] = {
        "diff": pick(data["diff_score"]), "blur": pick(data["censorship"]),
        "places": [{"name": NAMES.get(r["konum"], r["konum"]), "diff": r["diff_score"], "blur": r["censorship"]} for r in rows],
    }

(FRONT / "src" / "olcum" / "yerler.json").write_text(
    json.dumps({"places": places, "baseline": baseline}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n"
)
print(len(places), {n: len(b["places"]) for n, b in baseline.items()})
