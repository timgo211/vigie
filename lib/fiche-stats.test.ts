import { test } from "node:test";
import assert from "node:assert/strict";
import { adresseWiki, cleSujet, codeValide, completerPhoto, convertirCompagnie, convertirWiki, recherchesWiki, SUJETS_WIKI } from "./fiche-stats.ts";
import { typeDeNavire } from "./bateaux.ts";

// Réponse de l'API Wikipédia (formatversion=2), raccourcie.
const reponseWiki = {
  batchcomplete: true,
  query: {
    redirects: [{ from: "Airbus A320neo", to: "Famille Airbus A320neo" }],
    pages: [{
      pageid: 123, ns: 0, title: "Famille Airbus A320neo", fullurl: "https://fr.wikipedia.org/wiki/Famille_Airbus_A320neo",
      extract: "La famille Airbus A320neo est une gamme d'avions de ligne\n moyen-courriers développée par Airbus.",
      thumbnail: { source: "https://upload.wikimedia.org/wikipedia/commons/thumb/x/xx/A320neo.jpg/640px-A320neo.jpg", width: 640, height: 427 },
    }],
  },
};

test("convertirWiki : titre, texte, photo et lien de l'article", () => {
  const r = convertirWiki(reponseWiki);
  assert.equal(r?.titre, "Famille Airbus A320neo");
  assert.match(r!.extrait, /^La famille Airbus A320neo est une gamme/);
  assert.ok(!r!.extrait.includes("\n"));
  assert.match(r!.photo!, /^https:\/\/upload\.wikimedia\.org\//);
  assert.equal(r!.lien, "https://fr.wikipedia.org/wiki/Famille_Airbus_A320neo");
});

test("convertirWiki : article absent, page d'homonymie, texte vide ou réponse invalide = null", () => {
  assert.equal(convertirWiki({ query: { pages: [{ ns: 0, title: "Xyz", missing: true }] } }), null);
  assert.equal(convertirWiki({ query: { pages: [{ title: "Concorde", fullurl: "https://fr.wikipedia.org/wiki/Concorde", extract: "Concorde peut désigner plusieurs choses différentes.", pageprops: { disambiguation: "" } }] } }), null);
  assert.equal(convertirWiki({ query: { pages: [{ title: "A", fullurl: "https://fr.wikipedia.org/wiki/A", extract: "" }] } }), null);
  assert.equal(convertirWiki(null), null);
  assert.equal(convertirWiki({ error: { code: "x" } }), null);
  // Recherche : on prend le premier résultat (index le plus petit), photo facultative.
  const r = convertirWiki({ query: { pages: [
    { title: "Deux", index: 2, fullurl: "https://fr.wikipedia.org/wiki/Deux", extract: "Deuxième résultat de la recherche, moins bon." },
    { title: "Un", index: 1, fullurl: "https://fr.wikipedia.org/wiki/Un", extract: "Premier résultat de la recherche, le meilleur." },
  ] } });
  assert.equal(r?.titre, "Un");
  assert.equal(r?.photo, null);
});

test("adresseWiki et recherchesWiki : titre exact, puis recherche, puis anglais", () => {
  const exact = adresseWiki("fr", { titre: "Air France" });
  assert.match(exact, /^https:\/\/fr\.wikipedia\.org\/w\/api\.php\?/);
  assert.match(exact, /titles=Air%20France/);
  assert.match(exact, /formatversion=2/);
  assert.match(adresseWiki("en", { recherche: "Boeing 737-800 avion" }), /^https:\/\/en\.wikipedia\.org.*generator=search&gsrlimit=1&gsrsearch=Boeing%20737-800%20avion/);
  const essais = recherchesWiki("compagnie", "Air France");
  assert.deepEqual(essais.map((e) => e.langue), ["fr", "fr", "en"]);
  assert.deepEqual(essais[1].demande, { recherche: "Air France compagnie aérienne" });
});

test("convertirCompagnie (adsbdb) et codeValide", () => {
  assert.deepEqual(
    convertirCompagnie({ response: [{ name: "Air France", icao: "AFR", iata: "AF", country: "France", country_iso: "FR", callsign: "AIRFRANS" }] }),
    { nom: "Air France", pays: "France", iata: "AF", indicatifRadio: "AIRFRANS" },
  );
  assert.equal(convertirCompagnie({ response: "unknown airline" }), null);
  assert.equal(convertirCompagnie(null), null);
  assert.equal(codeValide("modele", "A20N"), true);
  assert.equal(codeValide("compagnie", "AFR"), true);
  assert.equal(codeValide("compagnie", "AF1"), false);
  assert.equal(codeValide("modele", "A20N/../x"), false);
  assert.equal(codeValide("autre", "AFR"), false);
});

test("completerPhoto : image de l'article anglais quand le français n'en a pas", () => {
  const fr = { titre: "Air France", extrait: "Air France est la compagnie aérienne nationale française.", photo: null, lien: "https://fr.wikipedia.org/wiki/Air_France" };
  const en = { titre: "Air France", extrait: "Air France is the flag carrier of France.", photo: "https://upload.wikimedia.org/x.png", lien: "https://en.wikipedia.org/wiki/Air_France" };
  assert.deepEqual(completerPhoto(fr, en), { ...fr, photo: en.photo, lienPhoto: en.lien });
  assert.equal(completerPhoto(fr, null), fr);
  const avecPhoto = { ...fr, photo: "https://upload.wikimedia.org/y.jpg" };
  assert.equal(completerPhoto(avecPhoto, en), avecPhoto, "on garde la photo française");
});

test("sujets : types de bateaux, genres de trains, transports urbains et satellites", () => {
  assert.equal(cleSujet("navire", "Cargo"), "navire-cargo");
  assert.equal(cleSujet("navire", "Autre"), null);
  assert.equal(cleSujet("train", "Train de nuit"), "train-nuit");
  assert.equal(cleSujet("urbain", "Tram"), "urbain-tram");
  assert.equal(cleSujet("satellite", 25544), "satellite-25544");
  assert.equal(cleSujet("satellite", 1), null);
  // Tous les types de navires affichés (sauf « Autre ») ont une fiche.
  for (let code = 1; code < 100; code++) {
    const t = typeDeNavire(code);
    if (t && t !== "Autre") assert.ok(cleSujet("navire", t), `type ${t} sans fiche`);
  }
  // Liste fermée : on ne cherche rien d'autre sur Wikipédia.
  assert.ok(codeValide("sujet", "navire-cargo"));
  assert.ok(!codeValide("sujet", "Tour Eiffel"));
  assert.ok(!codeValide("sujet", "constructor"));
  const recherches = recherchesWiki("sujet", "satellite-25544");
  assert.deepEqual(recherches[0], { langue: "fr", demande: { titre: "Station spatiale internationale" } });
  assert.deepEqual(recherches[2], { langue: "en", demande: { titre: "International Space Station" } });
  assert.deepEqual(recherchesWiki("sujet", "inconnu"), []);
  assert.ok(Object.keys(SUJETS_WIKI).every((k) => /^[a-z0-9-]+$/.test(k)), "clés en minuscules");
});

test("sujets : services de trains connus", () => {
  assert.equal(cleSujet("service", "inoui"), "service-inoui");
  assert.equal(cleSujet("service", "inconnu"), null);
  assert.ok(codeValide("sujet", "service-eurostar"));
  assert.deepEqual(recherchesWiki("sujet", "service-ice")[0], { langue: "fr", demande: { titre: "Intercity-Express" } });
});
