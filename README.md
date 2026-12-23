# Vigie

Les avions, les bateaux et les trains autour de toi, en direct, sur une carte.

En ligne : **https://vigie-nqs0.onrender.com** (hébergé gratuitement sur Render, mis à jour à chaque fusion sur `main` ; voir `render.yaml`).

## Lancer le projet sur ton ordinateur

Il te faut [Node.js](https://nodejs.org) version 22 ou plus.

```bash
npm install                # installe les dépendances (une seule fois)
cp .env.example .env.local # crée ton fichier de réglages
npm run dev                # lance l'application
```

Ouvre ensuite http://localhost:3000 dans ton navigateur.

Pas de connexion à adsb.lol ? Mets `ADSB_DEMO=1` dans `.env.local` pour voir des avions d'exemple.
Pour des bateaux d'exemple, mets `AIS_DEMO=1` ; pour des trains d'exemple, `TRAINS_DEMO=1`.

## Les bateaux

Les bateaux viennent d'[Open Waters AIS](https://openwaters.io/ais/), lu **sans jeton ni compte** : rien à configurer. Sans jeton, chaque demande couvre au plus 100 degrés carrés (environ 10° × 10°). Quand la carte montre une zone plus grande, seuls les bateaux du centre s'affichent : zoome pour en voir partout.

## Les trains

Le bouton **Trains** affiche les gares (à partir d'un zoom de ville). Un clic sur une gare montre les départs de l'heure qui vient, avec les retards, les suppressions et les alertes. Les données viennent des flux ouverts de la SNCF, sans clé : la liste des gares (GTFS) et le temps réel (GTFS-RT, mis à jour toutes les 2 minutes). La SNCF garantit le temps réel pour les TGV et Intercités ; les TER sont souvent présents mais pas toujours. Il n'y a pas de position GPS des trains.

## La fiche d'un avion

Un clic sur un avion montre son trajet sur la carte : **trait plein** pour le chemin parcouru depuis que l'avion est apparu sur ta carte, **pointillés** jusqu'à l'aéroport d'arrivée. La fiche donne la compagnie, le départ et l'arrivée, l'avancement du vol, une heure d'arrivée estimée, le modèle exact, le propriétaire et une photo.

D'où viennent ces infos (gratuites) : [adsbdb.com](https://www.adsbdb.com) pour la compagnie, les aéroports et le modèle ; [airport-data.com](https://www.airport-data.com) pour les photos .

Limites, à connaître :
- Le **trait plein commence quand l'avion apparaît sur ta carte** : le trajet complet depuis le décollage n'est pas disponible gratuitement pour une appli.
- Les **pointillés ne sont pas le vrai plan de vol** : c'est la route la plus courte jusqu'à l'arrivée. Les plans de vol déposés ne sont pas publics gratuitement.
- L'**heure d'arrivée est une estimation** (distance restante ÷ vitesse). Les horaires prévus, retards, portes et terminaux viennent de services payants (FlightAware, Flightradar24…), donc absents.
- Départ et arrivée sont devinés d'après le numéro de vol : parfois inconnus ou faux (vols privés, militaires, changements de dernière minute).

## Les alertes « autour de moi »

Dans le panneau **Autour de moi**, le bouton **🔔 M'alerter** prévient quand un avion ou un bateau entre dans ton rayon : un bandeau dans l'appli, une vibration et une notification du téléphone (si tu l'autorises). Ce qui est déjà dans le rayon quand tu allumes les alertes ne déclenche rien, et chaque avion ou bateau ne prévient qu'une fois par visite.

L'étoile ☆ dans la fiche d'un avion ou d'un bateau en fait un **favori** : il a son alerte à lui, et la case « Favoris seulement » coupe les autres. Favoris et réglages restent sur ton appareil (rien n'est envoyé sur internet).

### Appli fermée

Une fois les alertes allumées, le bouton **📍 Me prévenir ici, même appli fermée** enregistre ta position du moment comme lieu surveillé (ta maison, par exemple). Appli fermée, le téléphone ne donne pas sa position : c'est donc ce lieu fixe que le serveur vérifie, **toutes les 5 minutes**, pour t'envoyer une notification quand un avion ou un bateau entre dans le rayon. Un même avion ne prévient qu'une fois, sauf s'il revient après plus de 30 minutes d'absence.

Comment ça marche : une tâche planifiée Netlify (`netlify/functions/veille.mts`) lit les lieux surveillés dans Netlify Blobs (stockage gratuit intégré) et envoie les notifications « push ». Le rythme de 5 minutes garde Vigie dans le palier gratuit de Netlify (300 crédits par mois).

Réglages à mettre dans Netlify (Project configuration → Environment variables) : `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (créées avec `npx web-push generate-vapid-keys`) et `VAPID_SUJET` (l'adresse du site). Sans elles, le bouton affiche « pas encore configuré ».

## Installer Vigie sur ton téléphone

Vigie s'installe comme une appli, avec son icône sur l'écran d'accueil et sans barre du navigateur :

- **Android (Chrome)** : touche le bouton **📲 Installer** sous la recherche (ou menu ⋮ → « Installer l'application »).
- **iPhone (Safari)** : bouton Partager → « Sur l'écran d'accueil ». Sur iPhone, les notifications des alertes ne marchent que dans l'appli installée (iOS 16.4 ou plus récent).

Sans réseau, l'appli affiche une page « Pas de réseau » avec un bouton Réessayer.

## Les fichiers importants

| Fichier | Rôle |
| --- | --- |
| `app/page.tsx` | La page d'accueil, qui affiche la carte |
| `app/api/aircraft/route.ts` + `lib/sources-avions.ts` | Les avions : adsb.fi d'abord (1 demande/s, usage perso), adsb.lol (500 demandes/jour sans clé), airplanes.live puis OpenSky en secours, cache de 8 s partagé entre zones voisines, pause automatique après un « trop de demandes » |
| `lib/avions-direct.ts` | Les avions demandés directement par le téléphone (dans l'appli Android, via CapacitorHttp), avec le serveur en repli |
| `lib/avions.ts` | Le type `Avion` et la conversion des données d'adsb.lol |
| `app/api/vessels/route.ts` | La route serveur qui demande les bateaux à Open Waters (cache de 5 secondes) |
| `lib/openwaters.ts` | La lecture des réponses d'Open Waters et la limite de 100 degrés carrés |
| `lib/bateaux.ts` | Le type `Bateau`, les types de navire et la recherche par nom |
| `components/Carte.tsx` | La carte, ses deux calques et l'actualisation toutes les 5 secondes |
| `components/Filtres.tsx` | Les boutons Avions, Bateaux, Trains et Autour de moi |
| `components/FicheAvion.tsx` | La fiche affichée au clic sur un avion |
| `components/FicheBateau.tsx` | La fiche affichée au clic sur un bateau |
| `components/FicheGare.tsx` | La fiche d'une gare : départs, retards, alertes |
| `app/api/trains/route.ts` | La route serveur des gares et des départs |
| `lib/trains.ts` | La lecture des données SNCF (gares, départs, alertes) |
| `lib/sources-trains.ts` | Le téléchargement des données SNCF, avec cache |
| `components/Recherche.tsx` | La recherche d'un vol (indicatif) ou d'un bateau (nom ou MMSI) |
| `components/AutourDeMoi.tsx` | Le panneau « Autour de moi » : rayon et liste triée par distance |
| `lib/distance.ts` | Les calculs de distance et le cercle du mode « Autour de moi » |
| `lib/alertes.ts` | Repérer ce qui entre dans le rayon et rédiger les alertes |
| `lib/notifications.ts` | Demander la permission et afficher les notifications |
| `public/sw.js` | Le service worker : page hors ligne et notifications sur téléphone |
| `app/manifest.ts` | Le manifeste qui rend l'appli installable (nom, icône, couleurs) |
| `components/Installer.tsx` | Le bouton « Installer » (Chrome) |
| `public/hors-ligne.html` | La page affichée sans réseau |
| `app/api/vol/route.ts` | Détails d'un avion (adsbdb) |
| `lib/vol.ts` | Lecture des détails, trajet fait (positions vues), route la plus courte, temps restant |
| `lib/veille.ts` | Les alertes appli fermée : ce qui entre dans le rayon du lieu surveillé |
| `lib/verifier-veilles.ts` | Un tour de vérification de tous les lieux surveillés |
| `netlify/functions/veille.mts` | La tâche planifiée Netlify (toutes les 5 minutes) |
| `netlify/functions/inscription-veille.mts` + `lib/inscription-veille.ts` | Allumer ou arrêter la veille d'un téléphone (fonction Netlify à part : Netlify Blobs bloquait dans Next.js) |
| `lib/memoire-appareil.ts` | Retenir favoris et réglages sur l'appareil |

## Commandes utiles

- `npm test` : lance les tests (avions, bateaux, trains, distances).
- `npm run typecheck` : vérifie les types TypeScript.
- `npm run build` : prépare la version de production.

## Sources et licences

- Avions : [adsb.lol](https://adsb.lol), licence ODbL 1.0. L'attribution doit rester visible dans l'app.
- Bateaux : [Open Waters AIS](https://openwaters.io/ais/). Lecture gratuite sans jeton pour un usage personnel ; une app payante demande un abonnement (voir les [tarifs](https://openwaters.io/ais/pricing/)). Les licences des sources d'origine s'appliquent aussi.
- Trains : [SNCF, Horaires SNCF](https://www.data.gouv.fr/datasets/horaires-sncf), licence ODbL.
- Fond de carte : [OpenFreeMap](https://openfreemap.org) et © les contributeurs OpenStreetMap.

## Appli Android

Vigie existe aussi en vraie appli Android (avec [Capacitor](https://capacitorjs.com)).
L'appli affiche le site en ligne : une mise à jour du site arrive dans l'appli sans réinstaller.

- **Installer** : sur le téléphone, ouvrir GitHub → dépôt `vigie` → *Releases* → *Appli Android Vigie* → `vigie.apk`.
- **Alertes appli fermée** : le bouton 📍 suit la position du téléphone partout. Une notification « Vigie surveille autour de toi » reste affichée tant que c'est actif. Au plus une vérification par minute (`/api/autour`).
- **Reconstruire l'APK** : automatique quand `android/`, `capacitor.config.ts` ou les modules changent ; sinon GitHub → Actions → « Appli Android » → *Run workflow*.
- `android/app/debug.keystore` est une clé « debug » publique (mot de passe `android`), pour que chaque nouvelle version s'installe par-dessus l'ancienne. Pour le Play Store, il faudra une vraie clé secrète.

## Trains en mouvement (monde entier)

Les trains (grande vitesse, grandes lignes, régionaux, banlieue) viennent de [Transitous](https://transitous.org),
qui rassemble les horaires ouverts du monde entier et les retards en direct quand ils existent.
Ce ne sont pas des positions GPS : la position est **estimée** le long du tracé selon l'heure (`lib/trains-monde.ts`).
Conditions de Transitous : projet open source et non commercial, `User-Agent` avec un contact, lien vers
[leurs sources](https://transitous.org/sources/) (dans l'attribution de la carte). Au plus un appel par minute et par zone (`/api/trains-monde`).

## Aéroports et ports

Les listes sont des fichiers fixes dans `public/donnees/` (chargés par la carte à partir du zoom 6) :

- `aeroports.json` : OurAirports (domaine public), grands et moyens aéroports, plus les petits avec vols réguliers, avec leurs pistes ;
- `ports.json` : UN/LOCODE des Nations unies (licence ODC-PDDL), lieux dont la fonction est « port »,
  sans ceux qui ne sont pas au bord de l'eau (domaines viticoles, villages, coordonnées fausses), d'après la couche
  « water » d'[Overture Maps](https://overturemaps.org) (données OpenStreetMap, ODbL) : voir `scripts/ports-eau.py`.

Pour les mettre à jour, télécharger `airports.csv`, `runways.csv` (github.com/davidmegginson/ourairports-data) et `code-list.csv` (github.com/datasets/un-locode) dans un dossier, puis :

```
node scripts/donnees-lieux.mjs <dossier>
python3 scripts/ports-eau.py    # retire les ports loin de l'eau (pip install pyarrow fsspec aiohttp requests shapely numpy)
```

## Météo, 3D, statistiques, mode ciel, widget

- **Météo** : radar de pluie [RainViewer](https://www.rainviewer.com) (usage personnel, lien obligatoire) et vent au sol [Open-Meteo](https://open-meteo.com) (CC BY 4.0), appelés directement par le téléphone.
- **Vue 3D** : relief Terrain Tiles (AWS Open Data, Mapzen) ; l'avion est placé à sa vraie hauteur au-dessus du terrain.
- **Statistiques** : gardées sur le téléphone (`vigie-stats`), avions, bateaux et trains passés à moins de 25 km.
- **Mode « ce que je vois »** (`components/ModeCiel.tsx`, calculs dans `lib/ciel.ts`) : boussole et inclinaison du téléphone, image de l'appareil photo arrière si elle est autorisée.
- **Widget Android** (`android/.../VigieWidget.java`) : toutes les 30 minutes, ou en touchant ↻, il demande `/api/resume` avec la dernière position connue du téléphone.

## Vue 3D, vue cockpit et webcams

- **Vue 3D** (bouton 🏔 dans la fiche d'un avion, bateau ou train) : carte inclinée, montagnes (relief AWS Terrain Tiles, exagéré ×1,5), ombrage du relief et bâtiments en 3D (à partir du zoom 13). L'avion est dessiné à sa vraie altitude.
- **Vue cockpit** (bouton 🧑‍✈️) : la caméra se place « à bord », à l'altitude et dans la direction de l'objet, et le suit. C'est une simulation à partir de la position, pas une vraie vidéo.
- **Webcams en direct** dans les fiches aéroport, port et gare, via [Windy Webcams](https://api.windy.com/webcams) (clé gratuite). Créer la clé sur https://api.windy.com/keys (produit « Webcams API »), puis l'ajouter dans Netlify (Project configuration → Environment variables) sous le nom `WINDY_WEBCAMS_KEY`. Sans clé, la partie webcams reste cachée. La clé est en place sur le site Netlify depuis le 06/12/2026 (si les webcams disparaissent, vérifier qu'elle est toujours valide sur api.windy.com/keys). Chaque image renvoie vers sa page Windy (obligatoire).

## Maquettes 3D, cockpit satellite, historique, transports urbains

- **Maquettes 3D** (lib/maquettes.ts) : avion de ligne, petit avion, hélicoptère, train, cargo, voilier, petit bateau, dessinés en formes extrudées (pas de fichier 3D). Agrandies quand on est loin pour rester visibles.
- **Cockpit** (components/Cockpit.tsx) : fond satellite EOxCloudless 2025 (EOX, CC BY-NC-SA 4.0, usage non commercial) et cadre dessiné selon le type : Airbus (mini-manches), Boeing (volants), autre avion de ligne, petit avion, hélicoptère, cabine de train, passerelle de navire. Les écrans montrent les vraies valeurs. Illustration générique, pas le vrai cockpit.
- **Bouton 2D / 3D** (en bas à droite) : relief, bâtiments colorés selon la hauteur, forêts en volume.
- **Onglet Historique** dans les fiches : escales et trajets d'un bateau sur 30 jours (Open Waters, /api/historique-bateau) ; trajets vus dans Vigie (carnet gardé sur le téléphone, lib/carnet.ts, pour l'appareil ouvert et les favoris). Pas d'historique de vols gratuit sans compte (OpenSky demande une inscription).
- **Bus, tram, métro** (filtre à part, à partir du zoom 11) via Transitous. Ils ne déclenchent jamais d'alerte et ne comptent pas dans les statistiques.
- **Frise des arrêts** dans la fiche d'un train ou d'un bus : arrêts passés, position, prochain arrêt et suivants.
