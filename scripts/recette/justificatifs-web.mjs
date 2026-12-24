import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const navigateur = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium", args: ["--no-sandbox"] });
try {
  const pageModele = await navigateur.newPage();
  await pageModele.setContent("<h1>Justificatif fictif</h1>");
  const pdf = await pageModele.pdf();
  const png = await pageModele.screenshot();
  await pageModele.close();

  const absence = { id: "absence-test", eleve_id: "eleve", classe_id: "classe", creneau: null, type: "absence", date: "2025-09-02", justifie: false, justificatif_chemin: null, justificatif_motif_refus: null, profiles: { nom: "Fictif", prenom: "Élève" } };
  const fichiers = new Map();
  const lectures = new Map();
  let dernierDepot;
  const enTetes = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };

  async function ouvrirEspace(role) {
    const page = await navigateur.newPage();
    page.setDefaultTimeout(10_000);
    const profil = { id: role, role, actif: true, etablissement_id: "ecole", prenom: "Test", nom: "Pilote" };
    await page.addInitScript((user) => {
      localStorage.setItem("sb-pilote-auth-token", JSON.stringify({
        access_token: "mock", refresh_token: "mock", expires_at: Date.now() / 1000 + 3600, user,
      }));
    }, profil);
    await page.context().route("**/*", (route) => {
      const origine = new URL(route.request().url()).origin;
      return origine === "http://127.0.0.1:5176" ? route.continue() : route.abort();
    });
    await page.context().route("https://pilote.test/**", async (route) => {
      const requete = route.request();
      const { pathname } = new URL(requete.url());
      const nom = pathname.split("/").at(-1);
      const corps = () => requete.postDataJSON();
      let json = [];
      if (requete.method() === "OPTIONS") return route.fulfill({ status: 204, headers: enTetes });
      if (nom === "profiles" || nom === "user") json = profil;
      if (nom === "liens_parents_eleves") json = [{ eleve_id: "eleve", eleve: { id: "eleve", prenom: "Élève", nom: "Fictif" } }];
      if (nom === "classes") json = [{ id: "classe", nom: "Terminale A", niveau: "Terminale", cycle: "lycee", annee_scolaire_id: "annee" }];
      if (nom === "vie_scolaire_evenements") json = [absence];
      if (pathname.startsWith("/storage/v1/object/vie-scolaire-justificatifs/")) {
        const chemin = pathname.split("/vie-scolaire-justificatifs/")[1];
        const estPdf = chemin.endsWith(".pdf");
        const bytes = estPdf ? pdf : png;
        assert.ok(requete.postDataBuffer().includes(bytes), "Le corps de l’envoi doit contenir le fichier original");
        fichiers.set(chemin, { bytes, mime: estPdf ? "application/pdf" : "image/png" });
        dernierDepot = chemin;
        json = { Key: chemin };
      }
      if (nom === "ajouter_justificatif_absence") {
        assert.equal(corps().p_vie_scolaire_id, absence.id);
        assert.equal(corps().p_chemin, dernierDepot);
        Object.assign(absence, { justificatif_chemin: dernierDepot, justificatif_motif_refus: null, justifie: false });
        json = null;
      }
      if (nom === "examiner_justificatif") {
        assert.equal(corps().p_id, absence.id);
        assert.equal(corps().p_chemin, absence.justificatif_chemin);
        Object.assign(absence, { justifie: !corps().p_motif_refus, justificatif_motif_refus: corps().p_motif_refus });
        json = null;
      }
      if (pathname.startsWith("/storage/v1/object/sign/")) {
        const chemin = pathname.split("/vie-scolaire-justificatifs/")[1];
        assert.ok(fichiers.has(chemin));
        json = { signedURL: "/object/demo-lecture/" + chemin };
      }
      if (pathname.startsWith("/storage/v1/object/demo-lecture/")) {
        const chemin = pathname.split("/demo-lecture/")[1];
        const fichier = fichiers.get(chemin);
        assert.ok(fichier);
        lectures.set(chemin, fichier.mime);
        return route.fulfill({ body: fichier.bytes, contentType: fichier.mime, headers: enTetes });
      }
      return route.fulfill({ json, headers: { ...enTetes, "content-range": "0-0/1" } });
    });
    return page;
  }

  const parent = await ouvrirEspace("parent");
  const direction = await ouvrirEspace("direction");
  await parent.goto("http://127.0.0.1:5176/parent/vie-scolaire");
  await direction.goto("http://127.0.0.1:5176/direction/vie-scolaire?classe=classe");
  async function deposer(bouton, nom, mimeType, buffer) {
    const choix = parent.waitForEvent("filechooser");
    await parent.getByRole("button", { name: bouton, exact: true }).click();
    await (await choix).setFiles({ name: nom, mimeType, buffer });
    await parent.getByText("Justificatif envoyé · en attente de validation", { exact: true }).waitFor();
  }
  async function lire(mime) {
    await direction.reload();
    const reponse = direction.context().waitForEvent("response", { predicate: (r) => r.url().includes("/demo-lecture/") });
    await direction.getByRole("button", { name: "Justificatif", exact: true }).click();
    const recu = await reponse;
    assert.equal(recu.headers()["content-type"], mime);
    if (mime === "image/png") assert.ok((await recu.body()).equals(fichiers.get(dernierDepot).bytes));
    assert.equal(lectures.get(dernierDepot), mime);
  }
  await deposer("Ajouter un justificatif", "photo.png", "image/png", png);
  await lire("image/png");
  await direction.getByText("Refuser le justificatif", { exact: true }).click();
  await direction.getByLabel("Motif du refus").fill("Pièce illisible");
  await direction.getByRole("button", { name: "Confirmer le refus" }).click();
  await direction.getByText("Pièce illisible").waitFor();
  await parent.reload();
  await parent.getByText("Pièce illisible").waitFor();
  await deposer("Ajouter un nouveau justificatif", "certificat.pdf", "application/pdf", pdf);
  await lire("application/pdf");
  await direction.getByRole("button", { name: "Valider le justificatif" }).click();
  await direction.getByText("Justifié", { exact: true }).waitFor();
  await parent.reload();
  await parent.getByText("Justifié", { exact: true }).waitFor();
  console.log("Web : dépôt PNG, consultation, refus, remplacement PDF, consultation et validation vérifiés.");
} finally {
  await navigateur.close();
}
