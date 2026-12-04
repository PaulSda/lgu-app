#!/usr/bin/env python3
"""Construit « Le Swipe Ultime » (Tinder des adresses) à partir de adresses/src/app.html.

  python3 adresses/build.py test                     -> adresses/test/index.html  (GitHub Pages, simulation, données de démo)
  python3 adresses/build.py apercu CHEMIN.json       -> build/swipe-apercu.html   (fichier privé, simulation, échantillon CRM)

Mode « simulation » : comptes, swipes et statut « Accepté » restent dans le navigateur. Rien n'est écrit dans Supabase.
Les données du CRM ne sont JAMAIS mises dans le dépôt (il est public via GitHub Pages).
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


def demo():
    rows = list(csv.DictReader(open(os.path.join(ROOT, 'source', 'data', 'plaques.csv'), encoding='utf-8')))
    return [{'id': 'demo-%d' % i, 'nom': r['nom'], 'categorie': r['categorie'], 'ville': r['ville'],
             'adresse': ' '.join(x for x in (r['adresse'], r['quartier']) if x), 'prix': r['prix'], 'statut': 'en_review'}
            for i, r in enumerate(rows) if r['nom']]


def crm(path):
    keep = ('id', 'nom', 'categorie', 'ville', 'adresse', 'prix', 'note', 'avis', 'instagram', 'photo')
    return [dict({k: r.get(k) for k in keep}, statut='en_review') for r in json.load(open(path, encoding='utf-8'))]


def build(env, data, source, label, out):
    html = open(os.path.join(HERE, 'src', 'app.html'), encoding='utf-8').read()
    envjs = 'window.SWIPE_ENV=' + json.dumps({'env': env, 'mode': 'simulation', 'source': source, 'label': label}, ensure_ascii=False) + ';'
    datajs = 'window.SWIPE_DATA=' + json.dumps(data, ensure_ascii=False).replace('</', '<\\/') + ';'
    for tag, val in (('/*%%FONTS%%*/', fonts_css()), ('/*%%ENV%%*/', envjs), ('/*%%DATA%%*/', datajs)):
        assert html.count(tag) == 1, tag
        html = html.replace(tag, val)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, 'w', encoding='utf-8').write(html)
    print(env, '->', os.path.relpath(out, ROOT), '(%d adresses, %s)' % (len(data), source))


if __name__ == '__main__':
    what = sys.argv[1] if len(sys.argv) > 1 else 'test'
    if what == 'test':
        build('test', demo(), 'demo', 'TEST · SIMULATION · DÉMO', os.path.join(HERE, 'test', 'index.html'))
    elif what == 'apercu':
        build('test', crm(sys.argv[2]), 'crm', 'TEST · SIMULATION · RIEN N\'EST ENVOYÉ AU CRM', os.path.join(ROOT, 'build', 'swipe-apercu.html'))
    else:
        sys.exit('usage : build.py test | apercu CHEMIN.json')
