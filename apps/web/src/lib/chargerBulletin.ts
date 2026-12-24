import { getBulletin, getDetailsBulletin, getDecisionConseilPubliee,
  type BulletinHtmlInput, type EntSupabaseClient, type getEtablissement, type getInscriptions,
} from "@ent/shared";

export async function chargerBulletin(
  client: EntSupabaseClient,
  inscription: Awaited<ReturnType<typeof getInscriptions>>[number],
  periode: { id: string; nom: string },
  etablissement: Awaited<ReturnType<typeof getEtablissement>> | null,
  inclureDecision = true,
): Promise<BulletinHtmlInput> {
  const [lignes, details, decisionConseil] = await Promise.all([
    getBulletin(client, inscription.eleve_id, periode.id),
    getDetailsBulletin(client, inscription.eleve_id, periode.id),
    inclureDecision ? getDecisionConseilPubliee(client, inscription.eleve_id, periode.id) : null,
  ]);
  const detailsClasse = details.filter((note) =>
    note.releves_notes?.matiere_classe?.classes?.id === inscription.classe_id
  );
  const matieres = new Set(detailsClasse.map((note) => note.releves_notes?.matiere_classe_id));
  return {
    etablissementNom: etablissement?.nom ?? "",
    presentationLycee: etablissement,
    eleveNom: inscription.profiles?.nom ?? "",
    elevePrenom: inscription.profiles?.prenom ?? "",
    periodeNom: periode.nom,
    lignes: lignes.filter((ligne) => ligne.matiere_classe_id != null && matieres.has(ligne.matiere_classe_id)),
    details: detailsClasse,
    decisionConseil,
  };
}
