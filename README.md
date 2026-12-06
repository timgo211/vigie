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
Pour des bateaux d'exemple sans relais, mets `AIS_DEMO=1`.

## Les bateaux : le serveur relais

Les bateaux viennent d'[Open Waters AIS](https://openwaters.io/ais/). Le flux envoie les positions en continu et la clé ne doit pas être visible dans le navigateur. Un petit serveur, le **relais** (dossier `relais/`), garde donc une connexion ouverte et retient la dernière position de chaque bateau.

1. Crée une clé personnelle gratuite sur https://openwaters.io/ais/token/.
2. Lance le relais dans un deuxième terminal :
   ```bash
   AIS_API_KEY=ta_cle npm run relais
   ```
3. Dans `.env.local`, mets `RELAIS_URL=http://localhost:4000` et `AIS_DEMO=0`.

Par défaut, le relais suit la France, la Manche et le nord de la Méditerranée. Pour une autre zone, règle `AIS_ZONE` (par exemple `[[[41,-6],[52,10]]]`, soit latitude 41 à 52 et longitude -6 à 10). La clé gratuite accepte au maximum 400 degrés carrés. L'adresse http://localhost:4000/sante montre s'il est connecté.

En production, Vercel ne garde pas de programme allumé en permanence : le relais doit tourner sur un hébergeur qui le permet (un petit serveur ou un service comme Render ou Railway).

## Les fichiers importants

| Fichier | Rôle |
| --- | --- |
| `app/page.tsx` | La page d'accueil, qui affiche la carte |
| `app/api/aircraft/route.ts` | La route serveur qui interroge adsb.lol (cache de 5 secondes) |
| `lib/avions.ts` | Le type `Avion` et la conversion des données d'adsb.lol |
| `app/api/vessels/route.ts` | La route serveur qui demande les bateaux au relais |
| `lib/bateaux.ts` | Le type `Bateau` et la lecture des messages AIS |
| `relais/serveur.ts` | Le serveur relais AIS (Open Waters) |
| `components/Carte.tsx` | La carte, ses deux calques et l'actualisation toutes les 5 secondes |
| `components/Filtres.tsx` | Les boutons Avions et Bateaux |
| `components/FicheAvion.tsx` | La fiche affichée au clic sur un avion |
| `components/FicheBateau.tsx` | La fiche affichée au clic sur un bateau |
| `components/Recherche.tsx` | La recherche d'un vol (indicatif) ou d'un bateau (nom ou MMSI) |
| `components/AutourDeMoi.tsx` | Le panneau « Autour de moi » : rayon et liste triée par distance |
| `lib/distance.ts` | Les calculs de distance et le cercle du mode « Autour de moi » |

## Commandes utiles

- `npm test` : lance les tests (données des avions et des bateaux, relais).
- `npm run typecheck` : vérifie les types TypeScript.
- `npm run build` : prépare la version de production.

## Sources et licences

- Avions : [adsb.lol](https://adsb.lol), licence ODbL 1.0. L'attribution doit rester visible dans l'app.
- Bateaux : [Open Waters AIS](https://openwaters.io/ais/). Gratuit pour un usage personnel ; une app payante demande un abonnement (voir les [tarifs](https://openwaters.io/ais/pricing/)) ou un récepteur AIS qui contribue au réseau. Les licences des sources d'origine s'appliquent aussi.
- Fond de carte : [OpenFreeMap](https://openfreemap.org) et © les contributeurs OpenStreetMap.
