// Mode Spotter : le carnet d'observations (avion, bateau, train… vus de ses yeux),
// avec photo, note, date et lieu. Tout reste sur le téléphone (IndexedDB) :
// rien n'est envoyé sur Internet.

export type Observation = {
  id: string;
  date: number;
  genre: "avion" | "bateau" | "train" | "autre";
  /** Identifiant de l'objet (hex, MMSI…), si on l'a choisi sur la carte. */
  objet: string | null;
  libelle: string;
  /** Détails connus au moment de l'observation (type, compagnie, destination…). */
  details: string;
  latitude: number | null;
  longitude: number | null;
  note: string;
  /** Photo réduite (JPEG), ou null. */
  photo: Blob | null;
};

const BASE = "vigie-spotter";
const TABLE = "observations";

function ouvrir(): Promise<IDBDatabase> {
  return new Promise((ok, ko) => {
    const r = indexedDB.open(BASE, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(TABLE, { keyPath: "id" });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
}

async function transaction<T>(mode: IDBTransactionMode, faire: (t: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const base = await ouvrir();
  return new Promise((ok, ko) => {
    const r = faire(base.transaction(TABLE, mode).objectStore(TABLE));
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
}

export async function lireObservations(): Promise<Observation[]> {
  const liste = await transaction<Observation[]>("readonly", (t) => t.getAll() as IDBRequest<Observation[]>);
  return liste.sort((a, b) => b.date - a.date);
}

export async function enregistrerObservation(o: Observation): Promise<void> {
  await transaction("readwrite", (t) => t.put(o));
}

export async function effacerObservation(id: string): Promise<void> {
  await transaction("readwrite", (t) => t.delete(id));
}

/** Réduit une photo (1 280 px au plus, JPEG) pour ne pas remplir le téléphone. */
export async function reduirePhoto(fichier: File, cote = 1280): Promise<Blob> {
  const image = await createImageBitmap(fichier);
  const f = Math.min(1, cote / Math.max(image.width, image.height));
  const toile = document.createElement("canvas");
  toile.width = Math.round(image.width * f);
  toile.height = Math.round(image.height * f);
  toile.getContext("2d")!.drawImage(image, 0, 0, toile.width, toile.height);
  return new Promise((ok, ko) => toile.toBlob((b) => (b ? ok(b) : ko(new Error("photo"))), "image/jpeg", 0.82));
}

export function nouvelId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
