#!/usr/bin/env python3
"""Range les images de la page Facebook Mikalo dans l'app.

Usage : python3 scripts/importer-images.py ~/Téléchargements/mikalo-images.json

Le fichier contient { "photo-<id>" | "video-<id>": jpeg en base64 }.
  originaux/            toutes les images, en taille d'origine
  src/assets/photos/    galerie (1600 px max)
  src/assets/sorties/   pochettes des sorties, nommées d'après l'id de la vidéo
"""
import base64, io, json, re, sys
from pathlib import Path
from PIL import Image

RACINE = Path(__file__).resolve().parent.parent
HORS_GALERIE = {"1413174750817141", "1398926235575326"}  # mème, pochette de Tantano
POCHETTES = {"4071124013198722": "photo-1398926235575326"}  # la vignette vidéo est noire
SANS_SORTIE = {"1164595982779937", "1522547892311035"}    # teasers

lot = json.loads(Path(sys.argv[1]).expanduser().read_text())
for d in ("originaux", "src/assets/photos", "src/assets/sorties"):
    (RACINE / d).mkdir(parents=True, exist_ok=True)


def ecrire(brut: bytes, dest: Path, cote: int):
    im = Image.open(io.BytesIO(brut)).convert("RGB")
    im.thumbnail((cote, cote))
    im.save(dest, quality=82, optimize=True, progressive=True)


for cle, b64 in lot.items():
    m = re.fullmatch(r"(photo|video)-(\d+)", cle)
    if not m:
        continue
    genre, ident = m.groups()
    brut = base64.b64decode(b64)
    (RACINE / "originaux" / f"{cle}.jpg").write_bytes(brut)
    if genre == "photo" and ident not in HORS_GALERIE:
        ecrire(brut, RACINE / "src/assets/photos" / f"{ident}.jpg", 1600)
    elif genre == "video" and ident not in SANS_SORTIE:
        source = base64.b64decode(lot.get(POCHETTES.get(ident, ""), b64))
        ecrire(source, RACINE / "src/assets/sorties" / f"{ident}.jpg", 900)
print(f"{len(lot)} images rangées.")
