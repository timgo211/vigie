import { test } from "node:test";
import assert from "node:assert/strict";
import {
  adresseCategorieCommons, convertirCommons, convertirEntiteWikidata, estPhoto, convertirImageArticle, convertirRechercheWikidata,
  imoValide, sujetTrain, sujetsTrain, texteBrut,
} from "./photos-libres.ts";

test("numéro IMO : la clé de contrôle est vérifiée", () => {
  assert.equal(imoValide(9074729), true);
  assert.equal(imoValide(9241061), true);
  assert.equal(imoValide(9241062), false);
  assert.equal(imoValide(123), false);
  assert.equal(imoValide(Number.NaN), false);
});

test("adresse de la catégorie Commons d'un IMO", () => {
  assert.match(adresseCategorieCommons("IMO 9241061"), /gcmtitle=Category%3AIMO_9241061/);
});

test("Commons : première vraie photo, auteur sans HTML, licence", () => {
  const reponse = { query: { pages: [
    { index: 2, title: "File:B.jpg", imageinfo: [{ thumburl: "https://upload.wikimedia.org/b.jpg", descriptionurl: "https://commons.wikimedia.org/wiki/File:B.jpg", mime: "image/jpeg",
      extmetadata: { Artist: { value: "<a href=\"//x\">Jean Dupont</a>" }, LicenseShortName: { value: "CC BY-SA 4.0" } } }] },
    { index: 1, title: "File:Carte.svg", imageinfo: [{ thumburl: "https://upload.wikimedia.org/c.png", descriptionurl: "https://commons.wikimedia.org/wiki/File:Carte.svg", mime: "image/svg+xml" }] },
  ] } };
  assert.deepEqual(convertirCommons(reponse, "catégorie IMO 9241061"), {
    url: "https://upload.wikimedia.org/b.jpg", page: "https://commons.wikimedia.org/wiki/File:B.jpg",
    auteur: "Jean Dupont", licence: "CC BY-SA 4.0", sujet: "catégorie IMO 9241061",
  });
  assert.equal(convertirCommons({ query: {} }, "x"), null);
  assert.equal(convertirCommons(null, "x"), null);
});

test("texteBrut enlève balises et entités", () => {
  assert.equal(texteBrut("<span>A &amp; B</span>&nbsp; C"), "A & B C");
});

test("Wikidata : identifiant, image et catégorie", () => {
  assert.equal(convertirRechercheWikidata({ query: { search: [{ title: "Q123" }] } }), "Q123");
  assert.equal(convertirRechercheWikidata({ query: { search: [] } }), null);
  const entite = { entities: { Q123: { claims: {
    P18: [{ mainsnak: { datavalue: { value: "Navire.jpg" } } }],
    P373: [{ mainsnak: { datavalue: { value: "IMO 9241061" } } }],
  } } } };
  assert.deepEqual(convertirEntiteWikidata(entite, "Q123"), { image: "Navire.jpg", categorie: "IMO 9241061" });
  assert.deepEqual(convertirEntiteWikidata({}, "Q1"), { image: null, categorie: null });
});

test("train : le nom donne le service, sinon le genre", () => {
  assert.equal(sujetTrain("TGV INOUI 6211", "Grande vitesse")?.cle, "inoui");
  assert.equal(sujetTrain("OUIGO 7801", "Grande vitesse")?.cle, "ouigo");
  assert.equal(sujetTrain("TGV 9876", "Grande vitesse")?.cle, "tgv");
  assert.equal(sujetTrain("ICE 1557", "Grande vitesse")?.cle, "ice");
  assert.equal(sujetTrain("TER 3105", "Régional")?.cle, "ter");
  assert.equal(sujetTrain("IC 3301", "Grandes lignes", "SNCF Voyageurs")?.cle, "intercites");
  assert.equal(sujetTrain("IC 3301", "Grandes lignes", "NS")?.cle, "train-grandes-lignes");
  assert.equal(sujetTrain("S 3", "Train de banlieue")?.cle, "s-bahn");
  assert.equal(sujetTrain("9015", "Grande vitesse", "Eurostar")?.cle, "eurostar");
  assert.equal(sujetTrain("38", "Bus")?.cle, "urbain-bus");
  assert.equal(sujetTrain("Ice cream", "Inconnu"), null);
});

test("image d'un article Wikipédia", () => {
  assert.equal(convertirImageArticle({ query: { pages: [{ title: "TGV", pageimage: "TGV_Duplex.jpg" }] } }), "TGV_Duplex.jpg");
  assert.equal(convertirImageArticle({ query: { pages: [{ title: "X", missing: true }] } }), null);
});

test("train : le genre sert de secours après le service", () => {
  assert.deepEqual(sujetsTrain("TER 3105", "Régional").map((s) => s.cle), ["ter", "train-regional"]);
  assert.deepEqual(sujetsTrain("38", "Bus").map((s) => s.cle), ["urbain-bus"]);
});

test("train : un tram-train passe avant le S-Bahn, un S-Bahn a le train de banlieue en secours", () => {
  assert.deepEqual(sujetsTrain("S52", "Régional", "Albtal-Verkehrs-Gesellschaft mbH").map((s) => s.cle),
    ["stadtbahn-karlsruhe", "tram-train", "train-regional"]);
  assert.deepEqual(sujetsTrain("S1", "Régional", "DB Regio AG").map((s) => s.cle), ["s-bahn", "train-regional", "train-banlieue"]);
  assert.deepEqual(sujetsTrain("S 3", "Train de banlieue").map((s) => s.cle), ["s-bahn", "train-banlieue"]);
});

test("photo de train : pas de schéma, de carte ni de logo", () => {
  assert.equal(estPhoto("File:Heilbronn_Harmonie_Stadtbahn_2001-09-15.jpg", "image/jpeg"), true);
  assert.equal(estPhoto("File:S-Bahn-Schema.png", "image/png"), false);
  assert.equal(estPhoto("File:S-Bahn diagram.jpg", "image/jpeg"), false);
  assert.equal(estPhoto("File:Liniennetz_KVV.jpg", "image/jpeg"), false);
  assert.equal(estPhoto("File:Logo_TER.svg", "image/svg+xml"), false);
  const page = (title: string, mime: string) => ({ title, index: 1, imageinfo: [{ thumburl: "https://u/x", descriptionurl: "https://u/p", mime }] });
  const schema = { query: { pages: [page("File:Stadt City.png", "image/png")] } };
  assert.ok(convertirCommons(schema, "S-Bahn"));
  assert.equal(convertirCommons(schema, "S-Bahn", true), null);
});
