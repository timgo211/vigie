import { test } from "node:test";
import assert from "node:assert/strict";
import { lireReponseJSON, MESSAGE_SERVEUR_INDISPONIBLE } from "./charger.ts";

test("lireReponseJSON : page HTML (redéploiement) → message clair, pas « Unexpected token '<' »", async () => {
  const html = new Response("<!DOCTYPE html><html><body>Service unavailable</body></html>", { status: 502, headers: { "Content-Type": "text/html" } });
  await assert.rejects(lireReponseJSON(html), { message: MESSAGE_SERVEUR_INDISPONIBLE });
  const htmlOk = new Response("<!DOCTYPE html><html></html>", { status: 200 });
  await assert.rejects(lireReponseJSON(htmlOk), { message: MESSAGE_SERVEUR_INDISPONIBLE });
});

test("lireReponseJSON : JSON correct, ou erreur du serveur reprise telle quelle", async () => {
  assert.deepEqual(await lireReponseJSON(new Response('{"avions":[]}')), { avions: [] });
  await assert.rejects(lireReponseJSON(new Response('{"erreur":"Source en panne."}', { status: 502 })), { message: "Source en panne." });
  await assert.rejects(lireReponseJSON(new Response("{}", { status: 500 })), { message: "Erreur de chargement." });
});
