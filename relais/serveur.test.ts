// Test du relais de bout en bout, avec un faux flux AIS local (même format qu'Open Waters).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { WebSocketServer } from "ws";

test("le relais s'abonne, reçoit une position et la renvoie", async () => {
  // 1. Un faux flux qui vérifie l'abonnement, le confirme, puis envoie un bateau.
  const faux = new WebSocketServer({ port: 0 });
  await once(faux, "listening");
  const portFaux = (faux.address() as { port: number }).port;
  let abonnement: { APIKey?: string; BoundingBoxes?: unknown } = {};
  faux.on("connection", (socket) => {
    socket.on("message", (donnees) => {
      abonnement = JSON.parse(String(donnees));
      socket.send(JSON.stringify({ Message: { CompressionEnabled: true }, MessageType: "SubscriptionConfirmation" }));
      socket.send(JSON.stringify({
        MessageType: "PositionReport",
        MetaData: { MMSI: 227000001, ShipName: "BELLE ILE" },
        Message: { PositionReport: { Latitude: 47.3, Longitude: -3.1, Sog: 12, Cog: 80, TrueHeading: 82 } },
      }));
    });
  });

  // 2. Lancer le vrai relais, branché sur le faux flux.
  const portRelais = 4000 + Math.floor(Math.random() * 1000);
  const relais = spawn(process.execPath, ["--experimental-strip-types", "relais/serveur.ts"], {
    env: { ...process.env, AIS_API_KEY: "cle-test", AIS_STREAM_URL: `ws://localhost:${portFaux}`, PORT: String(portRelais) },
    stdio: "ignore",
  });

  try {
    // 3. Attendre que le bateau soit disponible (au plus 5 secondes).
    let bateaux: { mmsi: number; nom: string }[] = [];
    for (let essai = 0; essai < 50 && bateaux.length === 0; essai++) {
      await new Promise((r) => setTimeout(r, 100));
      try {
        const reponse = await fetch(`http://localhost:${portRelais}/bateaux?latMin=46&latMax=48&lonMin=-4&lonMax=-2`);
        bateaux = (await reponse.json()).bateaux;
      } catch {
        // Le relais n'est pas encore prêt.
      }
    }
    assert.equal(abonnement.APIKey, "cle-test");
    assert.ok(Array.isArray(abonnement.BoundingBoxes));
    assert.equal(bateaux.length, 1);
    assert.equal(bateaux[0].nom, "BELLE ILE");

    // Le relais se dit connecté après la confirmation d'abonnement.
    const sante = await (await fetch(`http://localhost:${portRelais}/sante`)).json();
    assert.equal(sante.connecte, true);
    assert.equal(sante.bateaux, 1);

    // La recherche par nom trouve le bateau.
    const recherche = await (await fetch(`http://localhost:${portRelais}/recherche?q=belle`)).json();
    assert.equal(recherche.bateaux[0].mmsi, 227000001);

    // Une zone invalide est refusée proprement.
    const invalide = await fetch(`http://localhost:${portRelais}/bateaux?latMin=abc`);
    assert.equal(invalide.status, 400);
  } finally {
    relais.kill();
    faux.close();
  }
});
