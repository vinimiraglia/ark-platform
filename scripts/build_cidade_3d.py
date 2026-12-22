"""Gera a cidade em 3D usada pelo mapa do relatório (`assets/data/cidade/`).

Fontes (todas exigem crédito visível no mapa):
- Prédios, ruas, áreas verdes e água: Overture Maps, que reúne OpenStreetMap (ODbL),
  Microsoft (ODbL) e Google Open Buildings (CC BY 4.0).
- Altura dos prédios: Google Open Buildings 2.5D Temporal, estimativa por satélite de 2023 (CC BY 4.0).
- Relevo: Terrain Tiles (AWS Open Data).

Formato de cada bloco `{coluna}_{linha}.bin` (600 m de lado):
  uint32 quantidade de int16; depois os int16; depois um JSON com os nomes de rua.
  int16: nPredios, nVias, nAreas, nGrade; relevo (nGrade², decímetros, do noroeste para sudeste);
  prédios [altura*4, nPontos, x, y, ...]; vias [classe, nome(1..n ou 0), nPontos, x, y, ...];
  áreas [tipo, nPontos, x, y, ...]. x cresce para leste, y para o sul, em unidades de 2 cm.
  Classe da via: 1 expressa/primária, 2 secundária, 3 terciária, 4 residencial, 5 serviço, 6 pedestre, 7 trilho.
  Tipo da área: 1 verde, 2 água, 3 quadra, 4 escola/hospital.

Uso: pip install pyarrow shapely rasterio scipy pillow
     python3 scripts/build_cidade_3d.py --dados /tmp/cidade3d
"""

import argparse, collections, io, json, math, os, shutil, struct, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlparse

import numpy as np
import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as fs
import pyarrow.parquet as pq
import rasterio
import shapely
from PIL import Image
from rasterio.features import rasterize
from rasterio.transform import from_origin
from rasterio.warp import transform as wt
from rasterio.windows import from_bounds
from scipy.ndimage import gaussian_filter, map_coordinates
from shapely.geometry import LineString, box

RAIZ = Path(__file__).resolve().parent.parent
ap = argparse.ArgumentParser(description="Gera assets/data/cidade")
ap.add_argument("--dados", default="/tmp/cidade3d", help="pasta com os downloads (reaproveitada entre execuções)")
ap.add_argument("--saida", default=str(RAIZ / "assets/data/cidade"))
ap.add_argument("--versao", default="2026-12-16.0", help="versão do Overture Maps")
args = ap.parse_args()
DADOS, SAIDA = Path(args.dados), Path(args.saida)
DADOS.mkdir(parents=True, exist_ok=True)
CAIXA = (-46.60, -23.79, -46.43, -23.59)
ALTURAS = "https://storage.googleapis.com/open-buildings-temporal-data/v1/"
MANIFESTO = ALTURAS + "manifests/95_EPSG_32723_2023_06_30.json"


def baixar_overture(tema, tipo, colunas):
    destino = DADOS / f"ov_{tipo}.parquet"
    if destino.exists():
        return
    u = urlparse(os.environ.get("HTTPS_PROXY", ""))
    proxy = (
        {
            "proxy_options": {
                "scheme": "http",
                "host": u.hostname,
                "port": u.port,
                **({"username": u.username, "password": u.password} if u.username else {}),
            }
        }
        if u.hostname
        else {}
    )
    s3 = fs.S3FileSystem(anonymous=True, region="us-west-2", **proxy)
    d = ds.dataset(f"overturemaps-us-west-2/release/{args.versao}/theme={tema}/type={tipo}/", filesystem=s3, format="parquet")
    f = pc.field
    dentro = (f("bbox", "xmin") > CAIXA[0]) & (f("bbox", "xmax") < CAIXA[2]) & (f("bbox", "ymin") > CAIXA[1]) & (f("bbox", "ymax") < CAIXA[3])
    pq.write_table(d.to_table(columns=colunas, filter=dentro), destino)


def baixar_alturas(passo=4):
    if (DADOS / "altura.npy").exists():
        return
    fontes = [s for t in json.loads(urllib.request.urlopen(MANIFESTO).read())["tilesets"] for s in t["sources"]]
    X, Y = wt("EPSG:4326", "EPSG:32723", [CAIXA[0], CAIXA[2]], [CAIXA[1], CAIXA[3]])
    grade = np.zeros((int((Y[1] - Y[0]) / passo), int((X[1] - X[0]) / passo)), np.float32)
    for s in fontes:
        t, d = s["affineTransform"], s["dimensions"]
        x0, y1 = t["translateX"], t["translateY"]
        a, b = max(x0, X[0]), min(x0 + d["width"] * 0.5, X[1])
        c, e = max(y1 - d["height"] * 0.5, Y[0]), min(y1, Y[1])
        if a >= b or c >= e:
            continue
        with rasterio.open("/vsicurl/" + ALTURAS + "geotiffs/9" + s["uris"][0]) as r:
            z = r.read(2, window=from_bounds(a, c, b, e, r.transform), out_shape=(int((e - c) / passo), int((b - a) / passo)), masked=True).filled(0)
        i, j = int((Y[1] - e) / passo), int((a - X[0]) / passo)
        alvo = grade[i : i + z.shape[0], j : j + z.shape[1]]
        np.maximum(alvo, z[: alvo.shape[0], : alvo.shape[1]], out=alvo)
    np.save(DADOS / "altura.npy", grade)
    json.dump([X, Y, passo], open(DADOS / "altura.json", "w"))


baixar_overture("buildings", "building", ["height", "num_floors", "geometry"])
baixar_overture("transportation", "segment", ["subtype", "class", "names", "geometry"])
baixar_overture("base", "land_use", ["class", "geometry"])
baixar_overture("base", "water", ["class", "geometry"])
baixar_alturas()

T0 = time.time()
LON0, LAT0, LON1, LAT1 = -46.585, -23.76, -46.455, -23.60
KX = 111320 * math.cos(math.radians(-23.68))
KY = 110750
TAM = 600
U = 0.02


# metros locais: x leste, y sul, origem no canto noroeste
def loc(g):
    return shapely.transform(g, lambda c: np.c_[(c[:, 0] - LON0) * KX, (LAT1 - c[:, 1]) * KY])


NX = math.ceil((LON1 - LON0) * KX / TAM)
NY = math.ceil((LAT1 - LAT0) * KY / TAM)
print(NX, NY)
t = pq.read_table(DADOS / "ov_building.parquet", columns=["height", "num_floors", "geometry"])
g = shapely.from_wkb(t["geometry"].to_numpy(zero_copy_only=False))
b = shapely.bounds(g)
m = (b[:, 0] > LON0) & (b[:, 2] < LON1) & (b[:, 1] > LAT0) & (b[:, 3] < LAT1)
g = g[m]
h = t["height"].to_numpy(zero_copy_only=False).astype(float)[m]
f = t["num_floors"].to_numpy(zero_copy_only=False).astype(float)[m]
print(len(g), time.time() - T0)
# alturas: Google Open Buildings 2.5D, 2023
A = np.load(DADOS / "altura.npy")
X, Y, R = json.load(open(DADOS / "altura.json"))


def utm(c):
    x, y = wt("EPSG:4326", "EPSG:32723", c[:, 0], c[:, 1])
    return np.c_[x, y]


gu = shapely.transform(g, utm)
tr = from_origin(X[0], Y[1], R, R)
ids = rasterize(((s, i + 1) for i, s in enumerate(gu)), out_shape=A.shape, transform=tr, dtype="int32")
ok = (ids > 0) & (A > 1.5)
i = ids[ok] - 1
v = A[ok]
o = np.lexsort((v, i))
i = i[o]
v = v[o]
cnt = np.bincount(i, minlength=len(g))
ini = np.r_[0, np.cumsum(cnt)[:-1]]
H = np.where(cnt > 0, v[np.minimum(ini + (cnt * 0.8).astype(int), len(v) - 1)], 0)
c = shapely.centroid(gu)
jx = ((shapely.get_x(c) - X[0]) / R).astype(int).clip(0, A.shape[1] - 1)
jy = ((Y[1] - shapely.get_y(c)) / R).astype(int).clip(0, A.shape[0] - 1)
H = np.where(H <= 0, A[jy, jx], H)
H = np.where(np.isfinite(f), np.maximum(f * 3, H), H)
H = np.where(H < 2.6, np.where(np.isfinite(h), h, 3.2), H).clip(2.6, 120)
print("alturas", np.percentile(H, [5, 50, 90, 99, 99.9]), (H > 30).sum(), time.time() - T0)
# relevo
Z = 14
n = 2**Z


def tx(lon):
    return (lon + 180) / 360 * n


def ty(lat):
    r = math.radians(lat)
    return (1 - math.asinh(math.tan(r)) / math.pi) / 2 * n


x0, x1 = int(tx(LON0 - 0.004)), int(tx(LON1 + 0.004))
y0, y1 = int(ty(LAT1 + 0.004)), int(ty(LAT0 - 0.004))
D = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256))


def e(q):
    a, b = q
    im = np.array(
        Image.open(io.BytesIO(urllib.request.urlopen(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{a}/{b}.png").read())).convert(
            "RGB"
        )
    ).astype(float)
    D[(b - y0) * 256 : (b - y0 + 1) * 256, (a - x0) * 256 : (a - x0 + 1) * 256] = im[..., 0] * 256 + im[..., 1] + im[..., 2] / 256 - 32768


with ThreadPoolExecutor(12) as p:
    list(p.map(e, [(a, b) for a in range(x0, x1 + 1) for b in range(y0, y1 + 1)]))
D = gaussian_filter(D, 5)


def elev(xm, ym):
    lon = LON0 + xm / KX
    lat = LAT1 - ym / KY
    py = (1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2 * n
    return map_coordinates(D, [(py - y0) * 256 - 0.5, ((lon + 180) / 360 * n - x0) * 256 - 0.5], order=1, mode="nearest")


print("relevo", D.min(), D.max(), time.time() - T0)
g = loc(g)
g = shapely.simplify(g, 0.45)
ar = shapely.area(g)
P = [[] for _ in range(NX * NY)]
c = shapely.centroid(g)
cx = shapely.get_x(c)
cy = shapely.get_y(c)


def pts(co, ox, oy):
    return np.round((np.asarray(co) - [ox, oy]) / U).astype(int).ravel().tolist()


for k in np.nonzero(ar > 22)[0]:
    s = g[k]
    if s.geom_type == "MultiPolygon":
        s = max(s.geoms, key=lambda q: q.area)
    if s.geom_type != "Polygon":
        continue
    a, b = int(cx[k] // TAM), int(cy[k] // TAM)
    co = list(s.exterior.coords)[:-1]
    if not s.exterior.is_ccw:
        co = co[::-1]
    if len(co) < 3 or len(co) > 200:
        continue
    q = pts(co, a * TAM, b * TAM)
    if max(map(abs, q)) > 32000:
        continue
    P[b * NX + a].append([int(round(H[k] * 4)), len(co)] + q)
print("predios", sum(map(len, P)), time.time() - T0)
CL = {
    "motorway": 1,
    "trunk": 1,
    "primary": 1,
    "secondary": 2,
    "tertiary": 3,
    "residential": 4,
    "living_street": 4,
    "unclassified": 4,
    "unknown": 4,
    "pedestrian": 5,
    "service": 5,
    "footway": 6,
    "path": 6,
    "cycleway": 6,
    "steps": 6,
}
s = pq.read_table(DADOS / "ov_segment.parquet").to_pylist()
V = [[] for _ in P]
N = [{} for _ in P]


def tiles(gm):
    b = gm.bounds
    for a in range(max(0, int(b[0] // TAM)), min(NX - 1, int(b[2] // TAM)) + 1):
        for c in range(max(0, int(b[1] // TAM)), min(NY - 1, int(b[3] // TAM)) + 1):
            z = gm.intersection(box(a * TAM, c * TAM, (a + 1) * TAM, (c + 1) * TAM))
            if not z.is_empty:
                yield a, c, z


# vértices usados por duas vias são cruzamentos: não podem sumir na simplificação (o caminho a pé depende deles)
def chave(c):
    return (round(c[0] * 1e7), round(c[1] * 1e7))


usos = collections.Counter()
for r in s:
    r["g"] = shapely.from_wkb(r["geometry"])
    if r["g"].geom_type == "LineString":
        usos.update({chave(c) for c in r["g"].coords})


def simplificar(g):
    co = list(g.coords)
    corte = [0] + [i for i in range(1, len(co) - 1) if usos[chave(co[i])] > 1] + [len(co) - 1]
    fim = []
    for a, b in zip(corte, corte[1:]):
        t = loc(np.array([LineString(co[a : b + 1])]))[0].simplify(0.4)
        fim += list(t.coords)[(1 if fim else 0) :]
    return LineString(fim)


for r in s:
    k = (
        7
        if r["subtype"] == "rail" and r["class"] in ("standard_gauge", "light_rail", "subway", "unknown")
        else CL.get(r["class"]) if r["subtype"] == "road" else None
    )
    if not k or r["g"].geom_type != "LineString" or r["g"].length == 0:
        continue
    gm = simplificar(r["g"])
    nm = (r["names"] or {}).get("primary") if k < 6 else None
    for a, b, z in tiles(gm):
        for l in getattr(z, "geoms", [z]):
            if l.geom_type != "LineString" or l.length < 2:
                continue
            d = N[b * NX + a]
            ni = d.setdefault(nm, len(d) + 1) if nm else 0
            V[b * NX + a].append([k, ni, len(l.coords)] + pts(l.coords, a * TAM, b * TAM))
AR = [[] for _ in P]


def areas(fn, sel):
    for r in pq.read_table(fn).to_pylist():
        k = sel(r)
        if not k:
            continue
        gm = loc(np.array([shapely.from_wkb(r["geometry"])]))[0]
        if gm.geom_type not in ("Polygon", "MultiPolygon"):
            if k == 2 and gm.geom_type == "LineString":
                gm = gm.buffer({"river": 7, "canal": 5}.get(r["class"], 1.6), cap_style="flat")
            else:
                continue
        gm = gm.simplify(0.6)
        if not gm.is_valid:
            gm = gm.buffer(0)
        for a, b, z in tiles(gm):
            for l in getattr(z, "geoms", [z]):
                if l.geom_type == "Polygon" and l.area > 30:
                    AR[b * NX + a].append([k, len(l.exterior.coords) - 1] + pts(list(l.exterior.coords)[:-1], a * TAM, b * TAM))


G = {
    "park",
    "village_green",
    "garden",
    "grass",
    "recreation_ground",
    "forest",
    "nature_reserve",
    "meadow",
    "playground",
    "allotments",
    "golf_course",
    "dog_park",
}
areas(
    DADOS / "ov_land_use.parquet",
    lambda r: (
        1
        if r["class"] in G
        else 3 if r["class"] in ("pitch", "track") else 4 if r["class"] in ("school", "hospital", "university", "college") else None
    ),
)
areas(DADOS / "ov_water.parquet", lambda r: 2 if r["class"] not in ("swimming_pool", "fountain") else None)
OUT = str(SAIDA)
shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(OUT)
tot = 0
mx = 0
ne = 16
for b in range(NY):
    for a in range(NX):
        i = b * NX + a
        gx, gy = np.meshgrid(np.linspace(a * TAM, (a + 1) * TAM, ne + 1), np.linspace(b * TAM, (b + 1) * TAM, ne + 1))
        el = np.round(elev(gx.ravel(), gy.ravel()) * 10).astype(int).tolist()
        w = (
            [len(P[i]), len(V[i]), len(AR[i]), ne + 1]
            + el
            + [q for l in P[i] for q in l]
            + [q for l in V[i] for q in l]
            + [q for l in AR[i] for q in l]
        )
        nomes = json.dumps(list(N[i]), ensure_ascii=False).encode()
        raw = struct.pack("<I", len(w)) + np.array(w, dtype="<i2").tobytes() + nomes
        open(f"{OUT}/{a}_{b}.bin", "wb").write(raw)
        tot += len(raw)
        mx = max(mx, len(raw))
json.dump(dict(lon0=LON0, lat1=LAT1, kx=KX, ky=KY, tam=TAM, u=U, nx=NX, ny=NY), open(f"{OUT}/indice.json", "w"))
print("total", tot / 1e6, "max", mx / 1e3, time.time() - T0)
