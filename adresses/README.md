# Le Swipe Ultime (Tinder des adresses) — appli interne LGU

Appli séparée de l'appli LGU (dossier `adresses/`, ne touche ni `source/` ni les scripts de l'appli LGU).

| Environnement | Lien | Données |
|---|---|---|
| **Test** | https://paulsda.github.io/lgu-app/adresses/test/ | démo (plaques.csv), **simulation** |
| Aperçu privé | artifact claude.ai « Le Swipe Ultime (aperçu CRM) » | échantillon de fiches « En review » lu dans le CRM, **simulation** |
| Prod | pas encore (attend le branchement Supabase + le « go » de Paul) | — |

## Mode simulation (actuel)
Comptes, swipes, matchs et statut « Accepté » sont stockés **dans le navigateur**. **Rien n'est écrit dans Supabase.**
Membres simulés (Nora, Roch, Manon…) pour montrer les matchs. Les données du CRM ne vont **jamais** dans ce dépôt (public).

## Fichiers
- `src/app.html` : toute l'appli (écrans, gestes, tuto, match + capture, récap, listes). Couche `DB` = simulation.
- `build.py` : `python3 adresses/build.py test` → `adresses/test/index.html` ; `build.py apercu fichier.json` → `build/swipe-apercu.html`.
- `check.js` : `node adresses/check.js <fichier.html> [dossier-captures]` → parcours complet sur iPhone 15 + Titan 2.

## Règles produit
- Droite = validé (je connais / je valide / je veux tester) → statut CRM `acceptee` ; gauche = refusé ; bas = pas d'avis.
- Pile = fiches `en_review` + celles acceptées **via l'appli** (sinon un 2e membre ne pourrait jamais matcher).
- Retour arrière / retrait / changement d'avis : si plus personne n'a validé, la fiche reprend son statut d'avant.
- Match = au moins 2 membres ont validé la même adresse.

## Pour passer en réel (plus tard, après accord de Paul)
Projet Supabase unique `jdznnevruflqchwoocck` = **la prod du CRM** (pas de projet test).
À créer : tables `swipe_profils`, `swipe_votes` (RLS : chacun écrit ses votes, lit ceux des autres) ; fonctions
`security definer` pour lire les fiches `en_review` (aujourd'hui la lecture de `restaurants` est réservée aux admins via `is_admin`)
et pour passer en `acceptee` / remettre le statut d'avant ; inscription limitée aux e-mails de l'équipe
(sinon tout inscrit devient « authenticated » sur le CRM). À faire d'abord sur une branche Supabase ou un projet de test.
