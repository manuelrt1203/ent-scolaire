import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { examinerJustificatif, getJustificatifSignedUrl, uploaderJustificatifAbsence } from "../packages/shared/src/api/vieScolaire.ts";

const url = new URL(process.env.ENT_TEST_SUPABASE_URL ?? "http://127.0.0.1:54321");
if (url.protocol !== "http:" || !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
  throw new Error("Cette recette utilise uniquement une instance Supabase locale.");
}
const { ENT_TEST_SUPABASE_ANON_KEY: cle, ENT_TEST_SUPABASE_SERVICE_KEY: service } = process.env;
if (!cle || !service) throw new Error("Renseignez les clés anon et service_role du Supabase local.");

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const bucket = "vie-scolaire-justificatifs";
const admin = createClient(url.origin, service, options);

async function verifier(operation, requete) {
  const { data, error } = await requete;
  if (error) throw new Error(`${operation} — ${error.message}`);
  return data;
}

async function connecter(email) {
  const client = createClient(url.origin, cle, options);
  const { user } = await verifier(`Connexion ${email}`, client.auth.signInWithPassword({
    email, password: process.env.ENT_TEST_SUPABASE_PASSWORD ?? "Test1234!",
  }));
  return { client, id: user.id };
}

async function lireOctets(client, chemin, fichier) {
  const lien = await getJustificatifSignedUrl(client, chemin);
  const reponse = await fetch(lien);
  assert.ok(reponse.ok, "Le lien signé doit ouvrir la pièce");
  assert.match(reponse.headers.get("content-type") ?? "", new RegExp(`^${fichier.type}`));
  assert.ok(Buffer.from(await reponse.arrayBuffer()).equals(Buffer.from(await fichier.arrayBuffer())),
    "Le téléchargement doit restituer les octets du fichier déposé");
}

function pdfFictif() {
  const contenu = "0 0 100 100 re S\n";
  const objets = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R >>",
    `<< /Length ${contenu.length} >>\nstream\n${contenu}endstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const positions = objets.map((objet, index) => {
    const position = pdf.length;
    pdf += `${index + 1} 0 obj\n${objet}\nendobj\n`;
    return position;
  });
  const xref = pdf.length;
  pdf += `xref\n0 5\n0000000000 65535 f \n${positions.map((position) => String(position).padStart(10, "0") + " 00000 n \n").join("")}`;
  return pdf + `trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
}

const [direction, prof, parent, autreEleve, eleve] = await Promise.all([
  "direction@ecole-test.fr", "prof@ecole-test.fr", "parent@ecole-test.fr",
  "eleve2@ecole-test.fr", "eleve1@ecole-test.fr",
].map(connecter));

const inscription = await verifier("Inscription fictive", prof.client.from("inscriptions")
  .select("classe_id").eq("eleve_id", eleve.id).single());
const evenement = await verifier("Création de l’absence fictive", prof.client.from("vie_scolaire_evenements")
  .insert({
    classe_id: inscription.classe_id, eleve_id: eleve.id, type: "absence",
    date: new Date().toISOString().slice(0, 10), signale_par: prof.id,
  }).select("id").single());
const lireEtat = () => verifier("Lecture de l’absence", parent.client.from("vie_scolaire_evenements")
  .select("justificatif_chemin, justificatif_motif_refus, justifie").eq("id", evenement.id).single());

try {
  const png = new File([
    Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNwaDgAAAKEAYEml6crAAAAAElFTkSuQmCC", "base64"),
  ], "photo.png", { type: "image/png" });
  await uploaderJustificatifAbsence(parent.client, evenement.id, png);
  const photo = await lireEtat();
  assert.ok(photo.justificatif_chemin?.endsWith(".png"));
  assert.equal(photo.justifie, false);
  assert.equal(photo.justificatif_motif_refus, null);
  await lireOctets(direction.client, photo.justificatif_chemin, png);
  const refusUrl = await autreEleve.client.storage.from(bucket).createSignedUrl(photo.justificatif_chemin, 60);
  assert.ok(refusUrl.error, "Un autre élève ne peut pas obtenir de lien signé");
  await examinerJustificatif(direction.client, {
    id: evenement.id, chemin: photo.justificatif_chemin, motifRefus: "Pièce illisible",
  });
  assert.equal((await lireEtat()).justificatif_motif_refus, "Pièce illisible");

  const pdf = new File([pdfFictif()], "justificatif.pdf", { type: "application/pdf" });
  await uploaderJustificatifAbsence(parent.client, evenement.id, pdf);
  const remplacement = await lireEtat();
  assert.ok(remplacement.justificatif_chemin?.endsWith(".pdf"));
  assert.equal(remplacement.justificatif_motif_refus, null);
  await lireOctets(direction.client, remplacement.justificatif_chemin, pdf);
  await examinerJustificatif(direction.client, {
    id: evenement.id, chemin: remplacement.justificatif_chemin, motifRefus: null,
  });
  assert.equal((await lireEtat()).justifie, true);
  console.log("Storage local : photo, lien signé, refus, PDF de remplacement, validation et isolation vérifiés.");
} finally {
  const objets = await verifier("Liste des pièces de la recette", admin.storage.from(bucket).list(evenement.id));
  const chemins = objets.map(({ name }) => `${evenement.id}/${name}`);
  if (chemins.length) await verifier("Suppression des pièces de la recette", admin.storage.from(bucket).remove(chemins));
  await verifier("Suppression de l’absence fictive", admin.from("vie_scolaire_evenements").delete().eq("id", evenement.id));
}
