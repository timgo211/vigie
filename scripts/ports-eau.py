"""Retire de public/donnees/ports.json les « ports » qui ne sont pas au bord de l'eau.

L'UN/LOCODE marque « port » (fonction 1) beaucoup de lieux qui n'en sont pas : domaines viticoles,
dépôts, villages dont le code a été demandé pour la douane, ou coordonnées fausses (Penmarch placé
en Bourgogne, par exemple). On mesure donc la distance de chaque port à une vraie étendue d'eau,
d'après la couche « water » d'Overture Maps (données OpenStreetMap, licence ODbL), et on garde :

- les ports à 5 km au plus de la mer (océan, mer, baie, détroit, lagune, chenal, bassin de port) ;
- sinon ceux à 1,8 km au plus d'un fleuve, d'une rivière, d'un canal ou d'un lac ;
- sinon, si le lieu est aussi gare, route, aéroport ou poste (grande ville, coordonnées au centre),
  ceux à 5 km au plus d'une grande étendue d'eau : fleuve assez large pour être tracé en surface
  ou lac d'au moins GRANDE km². Un ruisseau tracé en simple ligne ne suffit pas (Étalans, Doubs).

Quelques vrais ports placés trop loin de leur quai par l'UN/LOCODE sont gardés d'office (VRAIS_PORTS).

Les ruisseaux, fossés, mares et piscines ne comptent pas.

    python3 -m pip install pyarrow fsspec aiohttp requests shapely numpy
    python3 scripts/ports-eau.py            # après node scripts/donnees-lieux.mjs

Seules les parties du fichier Overture proches des ports sont lues (quelques Go, ~10 min).
--cache distances.json garde les mesures pour relancer le filtre sans tout retélécharger.
"""
import argparse, json, math, os, re
from concurrent.futures import ProcessPoolExecutor, as_completed

import fsspec, numpy as np, pyarrow.parquet as pq, requests, shapely

S3 = "https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/"
FICHIER = "public/donnees/ports.json"
MARGE = 0.05  # degrés autour de chaque port (~5 km)

MER = {"ocean/ocean", "physical/sea", "physical/bay", "physical/strait", "lake/lagoon",
       "water/tidal_channel", "water/fairway", "water/dock"}
INTERIEUR = {"river/river", "canal/canal", "lake/lake"}
SEUIL_MER, SEUIL_INTERIEUR, SEUIL_VILLE = 5, 1.8, 5
GRANDE = 0.2  # km² : surface d'eau intérieure qui compte comme fleuve large ou vrai lac
# Vrais ports dont les coordonnées UN/LOCODE tombent au centre-ville, loin du quai.
VRAIS_PORTS = {"CNYAT", "CNGLN", "CNFLG", "DEKRE", "RUKNY", "SEENK", "BRPVH", "BRPEO", "BRPET", "BRSSI", "PFNHV"}


def derniere_version():
    t = requests.get(S3 + "?list-type=2&prefix=release/&delimiter=/").text
    return sorted(re.findall(r"<Prefix>release/([^<]+)/</Prefix>", t))[-1]


def fichiers(version):
    t = requests.get(S3 + f"?list-type=2&prefix=release/{version}/theme=base/type=water/").text
    return re.findall(r"<Key>([^<]+\.parquet)</Key>", t)


def boites(cle):
    """Boîte englobante de chaque groupe de lignes, lue dans les statistiques du fichier."""
    md = pq.ParquetFile(fsspec.filesystem("https").open(S3 + cle)).metadata
    noms = [md.row_group(0).column(i).path_in_schema for i in range(md.row_group(0).num_columns)]
    ix = [noms.index(f"bbox.{n}") for n in ("xmin", "xmax", "ymin", "ymax")]
    out = []
    for g in range(md.num_row_groups):
        st = [md.row_group(g).column(i).statistics for i in ix]
        out.append((g, st[0].min, st[1].max, st[2].min, st[3].max))
    return cle, out


def mesurer(cle, groupes, px, py):
    """Pour chaque port proche, distance (km) à chaque sorte d'eau, si moins de 5 km."""
    f = pq.ParquetFile(fsspec.filesystem("https").open(S3 + cle, block_size=8 << 20))
    out = {}
    for g in groupes:
        t = f.read_row_group(g, columns=["subtype", "class", "geometry", "bbox"])
        bb = t.column("bbox").combine_chunks()
        x0, x1, y0, y1 = (bb.field(n).to_numpy() for n in ("xmin", "xmax", "ymin", "ymax"))
        proches = np.where((px >= x0.min() - MARGE) & (px <= x1.max() + MARGE)
                           & (py >= y0.min() - MARGE) & (py <= y1.max() + MARGE))[0]
        if not len(proches):
            continue
        sous, classe, geo = t.column("subtype").to_pylist(), t.column("class").to_pylist(), t.column("geometry")
        for i in proches:
            sel = np.where((x0 <= px[i] + MARGE) & (x1 >= px[i] - MARGE)
                           & (y0 <= py[i] + MARGE) & (y1 >= py[i] - MARGE))[0]
            kx = math.cos(math.radians(py[i])) * 111.32
            for j in sel:
                sorte = f"{sous[j]}/{classe[j]}"
                if sorte not in MER and sorte not in INTERIEUR:
                    continue
                forme = shapely.transform(shapely.from_wkb(geo[int(j)].as_py()),
                                          lambda c: np.column_stack([(c[:, 0] - px[i]) * kx, (c[:, 1] - py[i]) * 110.57]))
                d = shapely.distance(forme, shapely.Point(0, 0))
                if d < 5:
                    o = out.setdefault(int(i), {})
                    o[sorte] = min(o.get(sorte, 99), round(float(d), 2))
                    if sorte in INTERIEUR and forme.area >= GRANDE:
                        o["grande"] = min(o.get("grande", 99), round(float(d), 2))
    return out


def distances(ports):
    px = np.array([p[3] for p in ports]); py = np.array([p[2] for p in ports])
    version = derniere_version()
    print("Overture", version, flush=True)
    with ProcessPoolExecutor(16) as ex:
        stats = dict(ex.map(boites, fichiers(version)))
    taches = []
    for cle, gs in stats.items():
        utiles = [g for g, x0, x1, y0, y1 in gs
                  if ((px >= x0 - MARGE) & (px <= x1 + MARGE) & (py >= y0 - MARGE) & (py <= y1 + MARGE)).any()]
        taches += [(cle, utiles[i:i + 4]) for i in range(0, len(utiles), 4)]
    res = {}
    with ProcessPoolExecutor(8) as ex:
        futurs = [ex.submit(mesurer, c, g, px, py) for c, g in taches]
        for n, fu in enumerate(as_completed(futurs)):
            for i, o in fu.result().items():
                r = res.setdefault(ports[i][0], {})
                for s, d in o.items():
                    r[s] = min(r.get(s, 99), d)
            print(f"\r{n + 1}/{len(taches)}", end="", flush=True)
    print()
    return res


def au_bord_de_l_eau(port, dist):
    if port[0] in VRAIS_PORTS:
        return True
    d = dist.get(port[0], {})
    mer = min([v for s, v in d.items() if s in MER] or [99])
    interieur = min([v for s, v in d.items() if s in INTERIEUR] or [99])
    ville = any(c in port[6][1:5] for c in "2345")
    return mer <= SEUIL_MER or interieur <= SEUIL_INTERIEUR or (ville and d.get("grande", 99) <= SEUIL_VILLE)


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--cache", help="fichier JSON des distances (lu s'il existe, écrit sinon)")
    args = a.parse_args()
    ports = json.load(open(FICHIER))
    if args.cache and os.path.exists(args.cache):
        dist = json.load(open(args.cache))
    else:
        dist = distances(ports)
        if args.cache:
            json.dump(dist, open(args.cache, "w"))
    gardes = [p for p in ports if au_bord_de_l_eau(p, dist)]
    with open(FICHIER, "w") as f:
        json.dump(gardes, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(gardes)} ports gardés, {len(ports) - len(gardes)} retirés (loin de l'eau).")
