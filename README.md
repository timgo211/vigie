# Vigie

Les avions autour de toi, en direct, sur une carte. Les bateaux et les trains viendront ensuite.

## Lancer le projet sur ton ordinateur

Il te faut [Node.js](https://nodejs.org) version 22 ou plus.

```bash
npm install                # installe les dépendances (une seule fois)
cp .env.example .env.local # crée ton fichier de réglages
npm run dev                # lance l'application
```

Ouvre ensuite http://localhost:3000 dans ton navigateur.

Pas de connexion à adsb.lol ? Mets `ADSB_DEMO=1` dans `.env.local` pour voir des avions d'exemple.

## Les fichiers importants

| Fichier | Rôle |
| --- | --- |
| `app/page.tsx` | La page d'accueil, qui affiche la carte |
| `app/api/aircraft/route.ts` | La route serveur qui interroge adsb.lol (cache de 5 secondes) |
| `lib/avions.ts` | Le type `Avion` et la conversion des données d'adsb.lol |
| `components/CarteAvions.tsx` | La carte et l'actualisation toutes les 5 secondes |
| `components/FicheAvion.tsx` | La fiche affichée au clic sur un avion |
| `components/RechercheVol.tsx` | La recherche par indicatif de vol |

## Commandes utiles

- `npm test` : lance les tests de conversion des données.
- `npm run typecheck` : vérifie les types TypeScript.
- `npm run build` : prépare la version de production.

## Sources et licences

- Avions : [adsb.lol](https://adsb.lol), licence ODbL 1.0. L'attribution doit rester visible dans l'app.
- Fond de carte : [OpenFreeMap](https://openfreemap.org) et © les contributeurs OpenStreetMap.
