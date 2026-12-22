#!/usr/bin/env python3
"""Miniatures des photos des fiches, hébergées avec l'appli sur GitHub Pages.

Pourquoi : la version allégée passait par la transformation d’images de Supabase, qui compte chaque photo
transformée (100 incluses par mois). Ici on prépare les photos une fois pour toutes, au build.

  python3 adresses/tools/miniatures.py         (lancé automatiquement par adresses/build.py)

- Sources : adresses/data/fiches-en-review.json (export CRM) + adresses/data/photos-crm.json
  (liste des photos des fiches « En review » du CRM, 6 max par fiche, à rafraîchir par une requête en lecture).
- Téléchargement de l'original par l'URL publique brute /storage/v1/object/public/… (lecture seule).
- 640 px de large maximum (jamais agrandi), WebP qualité 75 -> adresses/img/photos/<sha1 court>.webp
  (sha1 du chemin « <bucket>/<chemin> »). Incrémental : une miniature déjà présente n'est pas retéléchargée.
- Index : adresses/img/photos/index.json  { "<bucket>/<chemin>": "<fichier>.webp" }
"""
import concurrent.futures as cf, hashlib, io, json, os, sys, urllib.request

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOSSIER = os.path.join(HERE, 'img', 'photos')
PUBLIC = '/storage/v1/object/public/'
LARGEUR, QUALITE = 640, 75


def chemin(u):
    """URL publique du stockage -> « bucket/chemin » (None si ce n'est pas une photo du stockage)."""
    if not isinstance(u, str) or PUBLIC not in u:
        return None
    return u.split(PUBLIC, 1)[1].split('?', 1)[0]


def nom(c):
    return hashlib.sha1(c.encode()).hexdigest()[:16] + '.webp'


def sources():
    urls = []
    f = os.path.join(HERE, 'data', 'fiches-en-review.json')
    if os.path.exists(f):
        urls += [u for r in json.load(open(f, encoding='utf-8')) for u in (r.get('photos') or [])]
    f = os.path.join(HERE, 'data', 'photos-crm.json')
    if os.path.exists(f):
        urls += json.load(open(f, encoding='utf-8'))
    vus, out = set(), []
    for u in urls:
        c = chemin(u)
        if c and c not in vus:
            vus.add(c); out.append((c, u.split(PUBLIC, 1)[0] + PUBLIC + c))
    return out


def fabriquer(c, url):
    from PIL import Image
    dest = os.path.join(DOSSIER, nom(c))
    if os.path.exists(dest):
        return c, 'deja', 0
    try:
        with urllib.request.urlopen(url, timeout=60) as r:
            brut = r.read()
        im = Image.open(io.BytesIO(brut)); im = im.convert('RGB')
        if im.width > LARGEUR:
            im = im.resize((LARGEUR, round(im.height * LARGEUR / im.width)), Image.LANCZOS)
        tmp = dest + '.tmp'
        im.save(tmp, 'WEBP', quality=QUALITE, method=6)
        os.replace(tmp, dest)
        return c, 'ok', len(brut)
    except Exception as e:
        return c, 'erreur: %s' % e, 0


def main():
    os.makedirs(DOSSIER, exist_ok=True)
    liste = sources()
    stats = {'ok': 0, 'deja': 0, 'erreur': 0}
    poids_orig = 0
    with cf.ThreadPoolExecutor(8) as ex:
        for c, etat, n in ex.map(lambda x: fabriquer(*x), liste):
            k = etat if etat in stats else 'erreur'
            stats[k] += 1; poids_orig += n
            if k == 'erreur':
                print('  ', c, etat, file=sys.stderr)
    index = {c: nom(c) for c, _ in liste if os.path.exists(os.path.join(DOSSIER, nom(c)))}
    json.dump(index, open(os.path.join(DOSSIER, 'index.json'), 'w'), ensure_ascii=False, sort_keys=True, separators=(',', ':'))
    poids = sum(os.path.getsize(os.path.join(DOSSIER, f)) for f in set(index.values()))
    print('miniatures : %d au total (%d nouvelles, %d déjà là, %d en erreur), %.1f Mo'
          % (len(index), stats['ok'], stats['deja'], stats['erreur'], poids / 1e6))
    if stats['ok']:
        print('  originaux téléchargés : %.1f Mo, soit %.0f Ko en moyenne' % (poids_orig / 1e6, poids_orig / stats['ok'] / 1e3))
    return index


if __name__ == '__main__':
    main()
