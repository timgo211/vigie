# Vigie sur la montre (Wear OS)

Une appli toute simple pour montre **Wear OS 3 ou plus récent** (Samsung Galaxy Watch 4, 5, 6, 7, Ultra, Pixel Watch…).
Elle montre ce qui passe autour de toi (25 km) : nombre d'avions, de bateaux et de trains, puis les 5 avions les plus proches
(nom, type, distance, altitude). Mise à jour chaque minute tant que l'écran est allumé, rien en arrière-plan (batterie).

Les montres Samsung sous Tizen (Galaxy Watch 3 et plus anciennes) ne sont **pas** compatibles.

## 1. Télécharger l'appli

Sur ton téléphone : GitHub → dépôt `vigie` → **Releases** → « Appli montre Vigie » → télécharge `vigie-montre.apk`.

## 2. Préparer la montre (une seule fois)

1. Montre et téléphone sur **le même Wi-Fi**.
2. Sur la montre : **Paramètres → À propos de la montre → Informations sur le logiciel** → touche **Version du logiciel** 5 fois
   (« Mode développeur activé »).
3. **Paramètres → Options de développement** : active **Débogage ADB** puis **Débogage sans fil** (ou « Déboguer via Wi-Fi »).
4. Dans **Débogage sans fil**, touche **Associer un nouvel appareil** : la montre affiche une adresse (ex. `192.168.1.42:37541`)
   et un **code à 6 chiffres**. Laisse cet écran ouvert.

## 3. Installer depuis le téléphone (sans ordinateur)

1. Installe depuis le Play Store une appli d'installation pour montre, par exemple **« Bugjaeger »** ou **« Wear Installer 2 »**.
2. Dans cette appli, choisis l'**association par code** (pairing), entre l'adresse et le code affichés par la montre.
3. Une fois connecté, choisis **Installer un APK** et sélectionne `vigie-montre.apk` (dossier Téléchargements).
4. L'appli **Vigie** apparaît dans la liste des applis de la montre. Au premier lancement, accepte la **localisation**.

## 3 bis. Ou depuis un ordinateur

```
adb pair 192.168.1.42:37541      # adresse et code de « Associer un nouvel appareil »
adb connect 192.168.1.42:XXXXX   # adresse affichée en haut de « Débogage sans fil »
adb install vigie-montre.apk
```

## Bon à savoir

- Pour une nouvelle version : réinstalle le nouvel APK par-dessus (mêmes étapes, l'association est gardée).
- La position vient de la montre ou du téléphone relié. Si elle reste « inconnue », ouvre une fois Google Maps sur la montre.
- Le serveur gratuit peut dormir : la première mise à jour peut prendre jusqu'à une minute.
- Tu peux couper le **Débogage ADB** après l'installation (conseillé, ça économise la batterie).
