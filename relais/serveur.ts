// Serveur relais AIS (source : Open Waters, https://openwaters.io/ais/).
//
// Pourquoi un relais ? Le flux AIS envoie les positions des bateaux en continu
// par une connexion WebSocket, et la clé ne doit pas être visible dans le
// navigateur. Ce petit serveur garde donc UNE connexion ouverte avec
// Open Waters, retient la dernière position de chaque bateau en mémoire, et
// répond aux demandes de l'application par une simple adresse web :
//
//   GET /bateaux?latMin=46&latMax=48&lonMin=-4&lonMax=-2  → les bateaux de la zone
//   GET /recherche?q=BELLE                               → bateaux par nom ou MMSI
//   GET /sante                                           → état du relais
//
// Lancer : AIS_API_KEY=ta_cle npm run relais
// (Vercel ne garde pas de connexion ouverte en permanence : ce relais doit
// tourner sur un hébergeur qui laisse un programme allumé, voir le README.)

import { createServer } from "node:http";
import { appliquerMessage, bateauxDansZone, chercherBateaux, lireZone, type Bateau, type MessageAIS } from "../lib/bateaux.ts";

const CLE = process.env.AIS_API_KEY;
const PORT = Number(process.env.PORT ?? 4000);
/**
 * Adresse du flux. Open Waters propose une adresse compatible avec l'ancien
 * format d'AISStream (/v0/stream) : les messages ont exactement la même forme.
 */
const ADRESSE_FLUX = process.env.AIS_STREAM_URL ?? "wss://ais.openwaters.io/v0/stream";
/**
 * Zone suivie : [[[latSud, lonOuest], [latNord, lonEst]]].
 * Par défaut : la France, la Manche et le nord de la Méditerranée
 * (11° × 16° = 176 degrés carrés). La version gratuite d'Open Waters
 * accepte au maximum 400 degrés carrés.
 */
const ZONE_SUIVIE = JSON.parse(process.env.AIS_ZONE ?? "[[[41, -6], [52, 10]]]");
/** Un bateau qui n'a rien envoyé depuis 30 minutes disparaît de la carte. */
const AGE_MAX_MS = 30 * 60 * 1000;
/** On ne renvoie pas plus de bateaux que ça d'un coup, pour garder l'app fluide. */
const NOMBRE_MAX = 3000;

if (!CLE) {
  console.error("Il manque la variable AIS_API_KEY (clé gratuite sur https://openwaters.io/ais/token/).");
  process.exit(1);
}

const bateaux = new Map<number, Bateau>();
let connecte = false;
let messagesRecus = 0;
let delaiReconnexion = 1000;

/** Ouvre la connexion au flux AIS et la rouvre si elle se coupe. */
function connecter() {
  const ws = new WebSocket(ADRESSE_FLUX);

  ws.addEventListener("open", () => {
    // Le flux exige l'abonnement dans les 3 secondes après l'ouverture.
    ws.send(JSON.stringify({
      APIKey: CLE,
      BoundingBoxes: ZONE_SUIVIE,
      FilterMessageTypes: ["PositionReport", "StandardClassBPositionReport", "ShipStaticData"],
    }));
    console.log("Connexion ouverte, abonnement envoyé.");
  });

  ws.addEventListener("message", async (evenement) => {
    try {
      // Les messages arrivent parfois en binaire : on les convertit en texte.
      const texte = typeof evenement.data === "string" ? evenement.data : await new Response(evenement.data).text();
      const message = JSON.parse(texte) as MessageAIS & { error?: string };
      if (message.error) {
        // Clé invalide, zone trop grande… Le flux ferme ensuite la connexion.
        console.error("Le flux AIS signale une erreur :", message.error);
      } else if (message.MessageType === "SubscriptionConfirmation") {
        // Premier message : l'abonnement est accepté.
        connecte = true;
        delaiReconnexion = 1000;
        console.log("Abonnement accepté, réception des bateaux.");
      } else if (appliquerMessage(bateaux, message)) {
        messagesRecus++;
      }
    } catch {
      // Un message illisible ne doit pas arrêter le relais.
    }
  });

  ws.addEventListener("close", () => {
    connecte = false;
    console.log(`Connexion fermée, nouvel essai dans ${delaiReconnexion / 1000} s.`);
    setTimeout(connecter, delaiReconnexion);
    // On attend de plus en plus longtemps entre deux essais (60 s au maximum).
    delaiReconnexion = Math.min(delaiReconnexion * 2, 60_000);
  });

  ws.addEventListener("error", () => console.error("Erreur de connexion au flux AIS."));
}

// Toutes les minutes : oublier les bateaux qui n'émettent plus.
setInterval(() => {
  const limite = Date.now() - AGE_MAX_MS;
  for (const [mmsi, b] of bateaux) if (b.vuLe < limite) bateaux.delete(mmsi);
}, 60_000);

const serveur = createServer((requete, reponse) => {
  const url = new URL(requete.url ?? "/", "http://relais");
  const envoyer = (statut: number, donnees: unknown) => {
    reponse.writeHead(statut, { "Content-Type": "application/json; charset=utf-8" });
    reponse.end(JSON.stringify(donnees));
  };

  if (url.pathname === "/sante") {
    return envoyer(200, { connecte, bateaux: bateaux.size, messagesRecus });
  }
  if (url.pathname === "/bateaux") {
    const zone = lireZone(url.searchParams);
    if (!zone) return envoyer(400, { erreur: "Paramètres latMin, latMax, lonMin ou lonMax invalides." });
    const liste = bateauxDansZone(bateaux.values(), zone, AGE_MAX_MS).slice(0, NOMBRE_MAX);
    return envoyer(200, { bateaux: liste });
  }
  if (url.pathname === "/recherche") {
    return envoyer(200, { bateaux: chercherBateaux(bateaux.values(), url.searchParams.get("q") ?? "") });
  }
  envoyer(404, { erreur: "Adresse inconnue." });
});

serveur.listen(PORT, () => console.log(`Relais prêt sur le port ${PORT}.`));
connecter();
