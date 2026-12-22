#!/usr/bin/env python3
"""Construit « Le Swipe Ultime » (Tinder des adresses) à partir de adresses/src/app.html.

  python3 adresses/build.py test                     -> adresses/test/index.html  (GitHub Pages, simulation, données de démo)
  python3 adresses/build.py apercu CHEMIN.json DOSSIER [andy.webp] -> DOSSIER/index.html (privé, simulation, échantillon CRM + photos)

Mode « simulation » : comptes, swipes et statut « Accepté » restent dans le navigateur. Rien n'est écrit dans Supabase.
Lien Test : vraies fiches « En review » du CRM en clair (validé par Paul le 04/12/2026), photos servies par le stockage du CRM.
"""
import base64, csv, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HERE = os.path.join(ROOT, 'adresses')
FONTS = [('LGU Sans', '5_LGUSans', 800, 'italic'), ('LGU Sans', '6_LGUSans', 900, 'italic'), ('LGU Sans', '2_LGUSans', 500, 'normal'),
         ('LGU Sans', '3_LGUSans', 700, 'normal'), ('LGU Sans', '1_LGUSans', 400, 'normal'), ('LGU Pixel', '7_LGUPixel', 400, 'normal'),
         ('You Rock', '8_YouRock', 400, 'normal')]


def fonts_css():
    out = []
    for fam, f, w, st in FONTS:
        b = base64.b64encode(open(os.path.join(ROOT, 'source', 'fonts', f + '.woff2'), 'rb').read()).decode()
        out.append("@font-face{font-family:'%s';src:url(data:font/woff2;base64,%s) format('woff2');font-weight:%d;font-style:%s;font-display:swap}" % (fam, b, w, st))
    return '\n'.join(out)


# Comptes = comptes du CRM (profils_admin) + membres de la bande de l'appli LGU. Photos : celles de l'appli LGU (ph_ puis tm_).
# Aucune adresse e-mail ici (le dépôt est public).
MEMBRES = [('adelie', 'Adélie', True), ('andy', 'Andy', True), ('aurelien', 'Aurélien', True), ('charlotte', 'Charlotte', True),
           ('helena', 'Helena', True), ('maelia', 'Maélia', True), ('manon', 'Manon', True), ('nora', 'Nora', True), ('paul', 'Paul', True),
           ('asya', 'Asya', False), ('betti', 'Betti', False), ('elodie', 'Elodie', False), ('ezechiel', 'Ezéchiel', False),
           ('laura', 'Laura', False), ('marianne', 'Marianne', False), ('meriem', 'Meriem', False), ('roch', 'Roch', False)]


def membres(extra_photos=None):
    out = []
    for mid, prenom, crm_ in MEMBRES:
        photo = None
        for pre in ('ph_', 'tm_'):
            f = os.path.join(ROOT, 'source', 'img', pre + mid + '.webp')
            if os.path.exists(f):
                photo = 'data:image/webp;base64,' + base64.b64encode(open(f, 'rb').read()).decode(); break
        if extra_photos and mid in extra_photos:
            photo = 'data:image/webp;base64,' + base64.b64encode(open(extra_photos[mid], 'rb').read()).decode()
        out.append({'id': 'm-' + mid, 'prenom': prenom, 'crm': crm_, 'photo': photo})
    return out


def demo():
    rows = list(csv.DictReader(open(os.path.join(ROOT, 'source', 'data', 'plaques.csv'), encoding='utf-8')))
    return [{'id': 'demo-%d' % i, 'nom': r['nom'], 'categorie': r['categorie'], 'ville': r['ville'],
             'adresse': ' '.join(x for x in (r['adresse'], r['quartier']) if x), 'prix': r['prix'], 'statut': 'en_review'}
            for i, r in enumerate(rows) if r['nom']]


def mini_index():
    """Miniatures pré-générées (adresses/tools/miniatures.py) : « bucket/chemin » -> fichier dans adresses/img/photos/."""
    f = os.path.join(HERE, 'img', 'photos', 'index.json')
    return json.load(open(f)) if os.path.exists(f) else {}


def allege(u):
    # photos du stockage du CRM : URL publique brute, sans paramètre (l'appli remplace par la miniature locale).
    # Jamais la transformation d’images de Supabase : compte chaque transformation (100 par mois incluses).
    if isinstance(u, str) and '/storage/v1/object/public/' in u:
        return u.split('?', 1)[0]
    return u


def crm(path):
    keep = ('id', 'nom', 'categorie', 'ville', 'adresse', 'prix', 'note', 'avis', 'instagram', 'maps', 'photos')
    rows = [dict({k: r.get(k) for k in keep}, statut='en_review') for r in json.load(open(path, encoding='utf-8'))]
    for r in rows:
        r['photos'] = [allege(u) for u in (r.get('photos') or [])]
    return rows


def build(env, data, source, label, out, membres_=None, paquets_=None):
    html = open(os.path.join(HERE, 'src', 'app.html'), encoding='utf-8').read()
    envjs = 'window.SWIPE_ENV=' + json.dumps({'env': env, 'mode': 'simulation', 'source': source, 'label': label}, ensure_ascii=False) + ';'
    datajs = 'window.SWIPE_DATA=' + json.dumps(data, ensure_ascii=False).replace('</', '<\\/') + ';'
    membresjs = 'window.SWIPE_MEMBRES=' + json.dumps(membres_ or membres(), ensure_ascii=False) + ';' + ('window.SWIPE_BUNDLES=' + json.dumps(paquets_) + ';' if paquets_ else '')
    for tag, val in (('/*%%FONTS%%*/', fonts_css()), ('/*%%ENV%%*/', envjs), ('/*%%DATA%%*/', datajs), ('/*%%MEMBRES%%*/', membresjs),
                     ('/*%%PHOTOS%%*/', 'window.SWIPE_MINI=' + json.dumps(mini_index(), separators=(',', ':')) + ';')):
        assert html.count(tag) == 1, tag
        html = html.replace(tag, val)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, 'w', encoding='utf-8').write(html)
    print(env, '->', os.path.relpath(out, ROOT), '(%d adresses, %s)' % (len(data), source))


def build_live(envd, membres_, out):
    html = open(os.path.join(HERE, 'src', 'app.html'), encoding='utf-8').read()
    for tag, val in (('/*%%FONTS%%*/', fonts_css()), ('/*%%ENV%%*/', 'window.SWIPE_ENV=' + json.dumps(envd, ensure_ascii=False) + ';'),
                     ('/*%%DATA%%*/', 'window.SWIPE_DATA=[];'), ('/*%%MEMBRES%%*/', 'window.SWIPE_MEMBRES=' + json.dumps(membres_, ensure_ascii=False) + ';'),
                     ('/*%%PHOTOS%%*/', 'window.SWIPE_MINI=' + json.dumps(mini_index(), separators=(',', ':')) + ';')):
        assert html.count(tag) == 1, tag
        html = html.replace(tag, val)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, 'w', encoding='utf-8').write(html)
    print('reel ->', out, '(%d membres)' % len(membres_))


if __name__ == '__main__':
    what = sys.argv[1] if len(sys.argv) > 1 else 'reel'
    if what in ('test', 'reel') and '--sans-miniatures' not in sys.argv:
        sys.path.insert(0, os.path.join(HERE, 'tools'))
        import miniatures
        miniatures.main()
    sys.argv = [a for a in sys.argv if a != '--sans-miniatures']
    if what == 'test':
        # test [CHEMIN.json] : avec un export du CRM (fiches « En review » + photos), sinon données de démo.
        # 04/12/2026 : Paul a validé de mettre les vraies fiches « En review » en clair sur le lien Test (dépôt public).
        if len(sys.argv) > 2:
            build('test', crm(sys.argv[2]), 'crm', 'TEST · SIMULATION · RIEN N\'EST ENVOYÉ AU CRM', os.path.join(HERE, 'test', 'index.html'))
        else:
            build('test', demo(), 'demo', 'TEST · SIMULATION · DÉMO', os.path.join(HERE, 'test', 'index.html'))
    elif what == 'reel':
        # reel [DOSSIER_SORTIE] : version branchée (connexion LGU Drop + fonction serveur du CRM). Aucune donnée embarquée.
        # Réglages et e-mails dans adresses/supabase/config.local.json et membres.local.json (hors dépôt).
        import hashlib
        cfg = json.load(open(os.path.join(HERE, 'supabase', 'config.local.json')))
        assert cfg.get('dropKey'), 'clé publique LGU Drop manquante dans config.local.json'
        mem = json.load(open(os.path.join(HERE, 'supabase', 'membres.local.json')))
        base = {m[0].replace('m-', ''): m for m in [(x['id'], x) for x in membres()]}
        liste = []
        for email, (prenom, mid) in mem.items():
            photo = base.get(mid, (None, {}))[1].get('photo') if mid else None
            liste.append({'h': hashlib.sha256(email.strip().lower().encode()).hexdigest(), 'prenom': prenom, 'photo': photo})
        # Lien officiel unique (choix de Paul le 07/12/2026) : adresses/index.html, sans bandeau.
        out = sys.argv[2] if len(sys.argv) > 2 else HERE
        html_env = {'env': 'prod', 'mode': 'live', 'source': 'live', 'label': None, 'api': cfg['api'], 'dropUrl': cfg['dropUrl'], 'dropKey': cfg['dropKey']}
        build_live(html_env, liste, os.path.join(out, 'index.html'))
    elif what == 'apercu':
        # apercu CHEMIN.json DOSSIER [photo_andy.webp] -> DOSSIER/index.html (les photos du JSON sont des chemins relatifs à DOSSIER)
        extra = {'andy': sys.argv[4]} if len(sys.argv) > 4 else None
        data = crm(sys.argv[2]); out = sys.argv[3]
        # photos regroupées en paquets JSON (chemin -> data URI) pour limiter le nombre de fichiers
        paquets, cur, taille, noms = [], {}, 0, []
        from PIL import Image
        import io
        for a in data:
            # 1re photo intégrée dans la page (affichage immédiat), les suivantes dans les paquets
            if a.get('photos'):
                f0 = os.path.join(out, a['photos'][0])
                if os.path.exists(f0):
                    im = Image.open(f0).convert('RGB'); im.thumbnail((460, 460)); buf = io.BytesIO(); im.save(buf, 'WEBP', quality=58)
                    a['photos'][0] = 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()
            for ph in (a.get('photos') or [])[1:]:
                f = os.path.join(out, ph)
                if os.path.exists(f):
                    cur[ph] = 'data:image/webp;base64,' + base64.b64encode(open(f, 'rb').read()).decode(); taille += len(cur[ph])
                if taille > 3_500_000: paquets.append(cur); cur, taille = {}, 0
        if cur: paquets.append(cur)
        for i, pq in enumerate(paquets):
            n = 'photos-%d.json' % (i + 1); noms.append(n)
            json.dump(pq, open(os.path.join(out, n), 'w'))
        build('test', data, 'crm', 'TEST · SIMULATION · RIEN N\'EST ENVOYÉ AU CRM', os.path.join(out, 'index.html'), membres(extra), noms)
    else:
        sys.exit('usage : build.py test | apercu CHEMIN.json')
