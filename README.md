# Vigie

Les avions et les bateaux autour de toi, en direct, sur une carte. Les trains viendront ensuite.

## Lancer le projet sur ton ordinateur

Il te faut [Node.js](https://nodejs.org) version 22 ou plus.

```bash
npm install                # installe les dépendances (une seule fois)
cp .env.example .env.local # crée ton fichier de réglages
npm run dev                # lance l'application
```

Ouvre ensuite http://localhost:3000 dans ton navigateur.

Pas de connexion à adsb.lol ? Mets `ADSB_DEMO=1` dans `.env.local` pour voir des avions d'exemple.
Pour des bateaux d'exemple, mets `AIS_DEMO=1`.

## Les bateaux

Les bateaux viennent d'[Open Waters AIS](https://openwaters.io/ais/), lu **sans jeton ni compte** : rien à configurer. Sans jeton, chaque demande couvre au plus 100 degrés carrés (environ 10° × 10°). Quand la carte montre une zone plus grande, seuls les bateaux du centre s'affichent : zoome pour en voir partout.

## Les fichiers importants

| Fichier | Rôle |
| --- | --- |
| `app/page.tsx` | La page d'accueil, qui affiche la carte |
| `app/api/aircraft/route.ts` | La route serveur qui interroge adsb.lol (cache de 5 secondes) |
| `lib/avions.ts` | Le type `Avion` et la conversion des données d'adsb.lol |
| `app/api/vessels/route.ts` | La route serveur qui demande les bateaux à Open Waters (cache de 5 secondes) |
| `lib/openwaters.ts` | La lecture des réponses d'Open Waters et la limite de 100 degrés carrés |
| `lib/bateaux.ts` | Le type `Bateau`, les types de navire et la recherche par nom |
| `components/Carte.tsx` | La carte, ses deux calques et l'actualisation toutes les 5 secondes |
| `components/Filtres.tsx` | Les boutons Avions et Bateaux |
| `components/FicheAvion.tsx` | La fiche affichée au clic sur un avion |
| `components/FicheBateau.tsx` | La fiche affichée au clic sur un bateau |
| `components/Recherche.tsx` | La recherche d'un vol (indicatif) ou d'un bateau (nom ou MMSI) |
| `components/AutourDeMoi.tsx` | Le panneau « Autour de moi » : rayon et liste triée par distance |
| `lib/distance.ts` | Les calculs de distance et le cercle du mode « Autour de moi » |

## Commandes utiles

- `npm test` : lance les tests (données des avions et des bateaux, distances).
- `npm run typecheck` : vérifie les types TypeScript.
- `npm run build` : prépare la version de production.

## Sources et licences

- Avions : [adsb.lol](https://adsb.lol), licence ODbL 1.0. L'attribution doit rester visible dans l'app.
- Bateaux : [Open Waters AIS](https://openwaters.io/ais/). Lecture gratuite sans jeton pour un usage personnel ; une app payante demande un abonnement (voir les [tarifs](https://openwaters.io/ais/pricing/)). Les licences des sources d'origine s'appliquent aussi.
- Fond de carte : [OpenFreeMap](https://openfreemap.org) et © les contributeurs OpenStreetMap.
