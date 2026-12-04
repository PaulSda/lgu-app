# Le Swipe Ultime (Tinder des adresses) — appli interne LGU

Appli séparée de l'appli LGU (dossier `adresses/`, ne touche ni `source/` ni les scripts de l'appli LGU).

| Environnement | Lien | Données |
|---|---|---|
| **Test** | https://paulsda.github.io/lgu-app/adresses/test/ | 288 fiches « En review » du CRM avec photos (`data/fiches-en-review.json`, en clair : validé par Paul le 04/12), **simulation** |
| Aperçu privé | artifact claude.ai « Le Swipe Ultime (aperçu CRM) » | 100 fiches « En review » du CRM avec leurs photos (paquets photos-N.json), **simulation** |
| Prod | pas encore (attend le branchement Supabase + le « go » de Paul) | — |

## Mode simulation (actuel)
Comptes, swipes, matchs et statut « Accepté » sont stockés **dans le navigateur**. **Rien n'est écrit dans Supabase.**
Swipes des autres membres simulés pour montrer les matchs. Les fiches « En review » sont en clair dans le dépôt (public) : choix validé par Paul le 04/12/2026.
Photos : servies par le stockage du CRM en version allégée (`/storage/v1/render/image/public/…?width=640`).
Rafraîchir les fiches : export lecture seule du CRM → `data/fiches-en-review.json` → `python3 adresses/build.py test adresses/data/fiches-en-review.json`.

## Fichiers
- `src/app.html` : toute l'appli (écrans, gestes, tuto, match + capture, récap, listes). Couche `DB` = simulation.
- `build.py` : `python3 adresses/build.py test` → `adresses/test/index.html` ; `build.py apercu fichier.json` → `build/swipe-apercu.html`.
- `check.js` : `node adresses/check.js <fichier.html> [dossier-captures]` → parcours complet sur iPhone 15 + Titan 2.

## Règles produit
- Droite = validé, puis choix « ✅ Je connais, je valide » ou « 👀 Je veux tester » ; gauche = refusé ; bas = pas d'avis.
- Un « validé » reste **en attente** : la fiche ne passe en `acceptee` qu'à la **confirmation** (récap « J'arrête »).
  Retour arrière / retrait avant confirmation = aucun effet sur le CRM. Validations non confirmées reproposées à la connexion suivante.
- Comptes = comptes du CRM (profils_admin) + membres de la bande de l'appli LGU ; photos de l'appli LGU (ph_/tm_), photo CRM d'Andy (aperçu privé seulement). Photo ajoutable par chacun.
- Photos des lieux = `restaurants.photos_lieu` (déjà récupérées de Google par le CRM) ; carrousel au toucher ; lien Google Maps.
- Pile = fiches `en_review` + celles acceptées **via l'appli** (sinon un 2e membre ne pourrait jamais matcher).
- Retour arrière / retrait / changement d'avis : si plus personne n'a validé, la fiche reprend son statut d'avant.
- Match = au moins 2 membres ont validé la même adresse.

## Pour passer en réel (plus tard, après accord de Paul)
Projet Supabase unique `jdznnevruflqchwoocck` = **la prod du CRM** (pas de projet test).
À créer : tables `swipe_profils`, `swipe_votes` (RLS : chacun écrit ses votes, lit ceux des autres) ; fonctions
`security definer` pour lire les fiches `en_review` (aujourd'hui la lecture de `restaurants` est réservée aux admins via `is_admin`)
et pour passer en `acceptee` / remettre le statut d'avant ; inscription limitée aux e-mails de l'équipe
(sinon tout inscrit devient « authenticated » sur le CRM). À faire d'abord sur une branche Supabase ou un projet de test.
