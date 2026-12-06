// Économie de batterie dans l'appli Android.
//
// Le module de position en arrière-plan (@capacitor-community/background-geolocation)
// demande le GPS PRÉCIS TOUTES LES SECONDES, sans réglage pour changer ça. Or
// Vigie ne vérifie les alentours qu'une fois par minute, et une position à
// quelques centaines de mètres près suffit pour un rayon de plusieurs km.
//
// Ce script, lancé par le workflow « Appli Android » juste après `npm ci`,
// modifie le code Java du module avant la construction de l'APK :
// - une position toutes les 30 s au lieu de chaque seconde ;
// - précision « équilibrée » (Wi-Fi, antennes) au lieu du GPS permanent.
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const fichier = "node_modules/@capacitor-community/background-geolocation/android/src/main/java/com/equimaps/capacitor_background_geolocation/BackgroundGeolocationService.java";
if (!existsSync(fichier)) {
  console.log("gps-econome : module absent, rien à faire.");
  process.exit(0);
}
const avant = readFileSync(fichier, "utf8");
const remplacements = [
  ["locationRequest.setMaxWaitTime(1000);", "locationRequest.setMaxWaitTime(60000);"],
  ["locationRequest.setInterval(1000);", "locationRequest.setInterval(30000); locationRequest.setFastestInterval(15000);"],
  ["LocationRequest.PRIORITY_HIGH_ACCURACY", "LocationRequest.PRIORITY_BALANCED_POWER_ACCURACY"],
];
let apres = avant;
for (const [ancien, nouveau] of remplacements) {
  if (apres.includes(nouveau)) continue; // déjà fait
  if (!apres.includes(ancien)) {
    console.error(`gps-econome : « ${ancien} » introuvable (le module a changé ?).`);
    process.exit(1);
  }
  apres = apres.replace(ancien, nouveau);
}
writeFileSync(fichier, apres);
console.log("gps-econome : position toutes les 30 s, précision équilibrée.");
