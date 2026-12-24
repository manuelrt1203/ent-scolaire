import type { PresentationBulletinLycee } from "../domain/bulletinHtml";
import type { PaysCalendrier } from "../domain/calendrierLocal";
import type { EntSupabaseClient } from "../supabase/createClient";
import type { Enums, Tables, TablesInsert, TablesUpdate } from "../types/database.types";

export type Classe = Tables<"classes">;
export type Matiere = Tables<"matieres">;
export type MatiereClasse = Tables<"matiere_classe">;
export type Affectation = Tables<"affectations">;
export type Inscription = Tables<"inscriptions">;
export type LienParentEleve = Tables<"liens_parents_eleves">;
export type Role = Enums<"role_utilisateur">;

export async function getEtablissement(client: EntSupabaseClient, etablissementId: string) {
  const { data, error } = await client.from("etablissements").select("*").eq("id", etablissementId).single();
  if (error) throw error;
  return data;
}

export async function updatePresentationBulletinLycee(
  client: EntSupabaseClient,
  etablissementId: string,
  presentation: PresentationBulletinLycee,
) {
  const { data, error } = await client.from("etablissements").update(presentation)
    .eq("id", etablissementId).select().single();
  if (error) throw error;
  return data;
}

export async function updateRetentionEtablissement(
  client: EntSupabaseClient,
  etablissementId: string,
  retention: { retention_vie_scolaire_mois: number; retention_messagerie_mois: number },
) {
  const { data, error } = await client.from("etablissements").update(retention).eq("id", etablissementId).select().single();
  if (error) throw error;
  return data;
}

export async function updateCalendrierEtablissement(client: EntSupabaseClient, etablissementId: string, pays: PaysCalendrier, academie: string | null, fuseau: string | null) {
  const { data, error } = await client.from("etablissements").update({ pays_calendrier: pays, academie, fuseau_calendrier: fuseau }).eq("id", etablissementId).select().single();
  if (error) throw error;
  return data;
}

export async function getAnneesScolaires(client: EntSupabaseClient, etablissementId: string) {
  const { data, error } = await client.from("annees_scolaires").select("id, libelle")
    .eq("etablissement_id", etablissementId).order("date_debut", { ascending: false });
  if (error) throw error;
  return data;
}

export async function getAnneeScolaireActive(client: EntSupabaseClient, etablissementId: string) {
  const { data, error } = await client
    .from("annees_scolaires")
    .select("*")
    .eq("etablissement_id", etablissementId)
    .eq("est_active", true)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function getClasses(client: EntSupabaseClient) {
  const { data, error } = await client.from("classes").select("*").order("nom");
  if (error) throw error;
  return data;
}

export async function createClasse(client: EntSupabaseClient, classe: TablesInsert<"classes">) {
  const { data, error } = await client.from("classes").insert(classe).select().single();
  if (error) throw error;
  return data;
}

export async function updateClasse(client: EntSupabaseClient, id: string, classe: TablesUpdate<"classes">) {
  const { data, error } = await client.from("classes").update(classe).eq("id", id).select().single();
  if (error) throw error;
  return data;
}

export async function deleteClasse(client: EntSupabaseClient, id: string) {
  const { error } = await client.from("classes").delete().eq("id", id);
  if (error) throw error;
}

export async function getMatieres(client: EntSupabaseClient) {
  const { data, error } = await client.from("matieres").select("*").order("nom");
  if (error) throw error;
  return data;
}

export async function createMatiere(client: EntSupabaseClient, matiere: TablesInsert<"matieres">) {
  const { data, error } = await client.from("matieres").insert(matiere).select().single();
  if (error) throw error;
  return data;
}

export async function updateMatiere(client: EntSupabaseClient, id: string, matiere: TablesUpdate<"matieres">) {
  const { data, error } = await client.from("matieres").update(matiere).eq("id", id).select().single();
  if (error) throw error;
  return data;
}

export async function deleteMatiere(client: EntSupabaseClient, id: string) {
  const { error } = await client.from("matieres").delete().eq("id", id);
  if (error) throw error;
}

export async function getMatiereClasses(client: EntSupabaseClient, classeId?: string) {
  let query = client
    .from("matiere_classe")
    .select("*, matieres(nom, code), classes(nom, niveau, serie)")
    .order("id");
  if (classeId) query = query.eq("classe_id", classeId);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export async function createMatiereClasse(
  client: EntSupabaseClient,
  matiereClasse: TablesInsert<"matiere_classe">,
) {
  const { data, error } = await client.from("matiere_classe").insert(matiereClasse).select().single();
  if (error) throw error;
  return data;
}

export async function ajouterMatieresClasse(
  client: EntSupabaseClient,
  matieres: TablesInsert<"matiere_classe">[],
) {
  if (!matieres.length) return 0;
  const { data, error } = await client.from("matiere_classe")
    .upsert(matieres, {
      onConflict: "classe_id,matiere_id,annee_scolaire_id",
      ignoreDuplicates: true,
    }).select("id");
  if (error) throw error;
  return data.length;
}

export async function updateMatiereClasse(
  client: EntSupabaseClient,
  id: string,
  matiereClasse: TablesUpdate<"matiere_classe">,
) {
  const { data, error } = await client.from("matiere_classe").update(matiereClasse).eq("id", id).select().single();
  if (error) throw error;
  return data;
}

export async function deleteMatiereClasse(client: EntSupabaseClient, id: string) {
  const { error } = await client.from("matiere_classe").delete().eq("id", id);
  if (error) throw error;
}

export async function getAffectations(client: EntSupabaseClient) {
  const { data, error } = await client
    .from("affectations")
    .select("*, profiles(nom, prenom), matiere_classe(*, matieres(nom), classes(nom, niveau, serie))");
  if (error) throw error;
  return data;
}

export async function createAffectation(client: EntSupabaseClient, professeurId: string, matiereClasseId: string) {
  const { data, error } = await client
    .from("affectations")
    .insert({ professeur_id: professeurId, matiere_classe_id: matiereClasseId })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteAffectation(client: EntSupabaseClient, id: string) {
  const { error } = await client.from("affectations").delete().eq("id", id);
  if (error) throw error;
}

export async function getInscriptions(client: EntSupabaseClient, classeId?: string, anneeId?: string) {
  let query = client.from("inscriptions").select("*, profiles(nom, prenom, email)");
  if (classeId) query = query.eq("classe_id", classeId);
  if (anneeId) query = query.eq("annee_scolaire_id", anneeId);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export async function getInscriptionsClasseAnnee(client: EntSupabaseClient, classeId: string, anneeId: string) {
  const taillePage = 100;
  const inscriptions: Awaited<ReturnType<typeof getInscriptions>> = [];
  for (let debut = 0; ; debut += taillePage) {
    const { data, error } = await client.from("inscriptions").select("*, profiles(nom, prenom, email)")
      .eq("classe_id", classeId).eq("annee_scolaire_id", anneeId)
      .order("id").range(debut, debut + taillePage - 1);
    if (error) throw error;
    inscriptions.push(...data);
    if (data.length < taillePage) return inscriptions;
  }
}

export async function createInscription(client: EntSupabaseClient, inscription: TablesInsert<"inscriptions">) {
  const { data, error } = await client.from("inscriptions").insert(inscription).select().single();
  if (error) throw error;
  return data;
}

export async function updateInscription(client: EntSupabaseClient, id: string, inscription: TablesUpdate<"inscriptions">) {
  const { data, error } = await client.from("inscriptions").update(inscription).eq("id", id).select().single();
  if (error) throw error;
  return data;
}

export async function getHistoriqueChangementsClasse(client: EntSupabaseClient, inscriptionId: string) {
  const { data, error } = await client.from("historique_changements_classe")
    .select("id, classe_precedente, nouvelle_classe, auteur_nom, enregistre_le")
    .eq("inscription_id", inscriptionId)
    .order("enregistre_le", { ascending: false }).order("id", { ascending: false });
  if (error) throw error;
  return data;
}

export async function changerClasseInscription(client: EntSupabaseClient, inscriptionId: string, classeId: string) {
  const { error } = await client.rpc("changer_classe_inscription", { p_inscription: inscriptionId, p_classe: classeId });
  if (error) throw new Error(error.message);
}

export async function attribuerGestionInscriptions(client: EntSupabaseClient, profilId: string, autorise: boolean) {
  const { error } = await client.rpc("attribuer_gestion_inscriptions", { p_profil: profilId, p_autorise: autorise });
  if (error) throw new Error(error.message);
}

export async function deleteInscription(client: EntSupabaseClient, id: string) {
  const { error } = await client.from("inscriptions").delete().eq("id", id);
  if (error) throw error;
}

export async function getHistoriqueDelegations(client: EntSupabaseClient, page: number, taillePage: number) {
  const debut = page * taillePage;
  const { data, error, count } = await client.from("historique_delegations")
    .select("*", { count: "exact" })
    .order("enregistre_le", { ascending: false }).order("id", { ascending: false })
    .range(debut, debut + taillePage - 1);
  if (error) throw error;
  return { lignes: data, total: count ?? 0 };
}

export async function getUtilisateurs(client: EntSupabaseClient, role?: Role) {
  let query = client.from("profiles").select("*").order("nom");
  if (role) query = query.eq("role", role);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

/** Édition limitée à nom/prénom/actif — jamais email ou role, qui touchent
 * à auth.users et à des invariants d'accès trop risqués pour un simple
 * formulaire d'édition. */
export async function updateProfile(
  client: EntSupabaseClient,
  id: string,
  profile: Pick<TablesUpdate<"profiles">, "nom" | "prenom" | "actif">,
) {
  const { data, error } = await client.from("profiles").update(profile).eq("id", id).select().single();
  if (error) throw error;
  return data;
}

export async function createLienParentEleve(client: EntSupabaseClient, parentId: string, eleveId: string) {
  const { data, error } = await client
    .from("liens_parents_eleves")
    .insert({ parent_id: parentId, eleve_id: eleveId })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function getLiensParentsEleves(client: EntSupabaseClient) {
  const { data, error } = await client
    .from("liens_parents_eleves")
    .select("*, parent:profiles!liens_parents_eleves_parent_id_fkey(nom, prenom), eleve:profiles!liens_parents_eleves_eleve_id_fkey(nom, prenom)");
  if (error) throw error;
  return data;
}

export async function deleteLienParentEleve(client: EntSupabaseClient, id: string) {
  const { error } = await client.from("liens_parents_eleves").delete().eq("id", id).select("id").single();
  if (error) throw error;
}

export async function attribuerGestionLiensFamilles(client: EntSupabaseClient, profilId: string, autorise: boolean) {
  const { error } = await client.rpc("attribuer_gestion_liens_familles", { p_profil: profilId, p_autorise: autorise });
  if (error) throw new Error(error.message);
}

/** Classe actuelle d'un élève (RLS inscriptions_select : l'élève lui-même, son
 * parent, un professeur de la classe, ou la direction). Utilisé côté mobile
 * pour résoudre la classe d'un élève/enfant avant de filtrer emploi du temps
 * et cahier de textes. */
export async function getClasseEleve(client: EntSupabaseClient, eleveId: string, anneeId?: string) {
  let query = client.from("inscriptions").select("classe_id, classes(id, nom, niveau, serie)").eq("eleve_id", eleveId);
  if (anneeId) query = query.eq("annee_scolaire_id", anneeId);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data;
}

/** Enfants du parent connecté (RLS liens_select : parent_id = auth.uid()). */
export async function getMesEnfants(client: EntSupabaseClient) {
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return [];

  const { data, error } = await client
    .from("liens_parents_eleves")
    .select("eleve_id, eleve:profiles!eleve_id(id, nom, prenom)")
    .eq("parent_id", user.id);
  if (error) throw error;
  return data;
}

export interface InviteUserInput {
  email: string;
  role: Role;
  nom: string;
  prenom: string;
}

/** Provisionne un compte via l'edge function admin-create-user (clé service-role
 * côté serveur uniquement). Échoue si l'appelant n'a pas le rôle direction. */
export async function inviteUser(client: EntSupabaseClient, input: InviteUserInput) {
  const { data, error } = await client.functions.invoke("admin-create-user", { body: input });
  if (error) throw error;
  return data;
}

export async function getElevesPourImport(client: EntSupabaseClient, etablissementId: string, anneeId: string) {
  const taillePage = 100;
  const eleves: Pick<Tables<"profiles">, "id" | "email" | "actif">[] = [];
  for (let debut = 0; ; debut += taillePage) {
    const { data, error } = await client.from("profiles").select("id, email, actif")
      .eq("etablissement_id", etablissementId).eq("role", "eleve")
      .order("id").range(debut, debut + taillePage - 1);
    if (error) throw error;
    eleves.push(...data);
    if (data.length < taillePage) break;
  }

  const inscrits = new Set<string>();
  for (let debut = 0; ; debut += taillePage) {
    const { data, error } = await client.from("inscriptions").select("eleve_id")
      .eq("annee_scolaire_id", anneeId)
      .order("eleve_id").range(debut, debut + taillePage - 1);
    if (error) throw error;
    for (const { eleve_id } of data) inscrits.add(eleve_id);
    if (data.length < taillePage) break;
  }
  return { eleves, inscrits };
}

export async function importerInscriptions(client: EntSupabaseClient, classeId: string, anneeId: string, eleveIds: string[]) {
  if (!eleveIds.length) return 0;
  const { data, error } = await client.from("inscriptions")
    .upsert(eleveIds.map((eleve_id) => ({ eleve_id, classe_id: classeId, annee_scolaire_id: anneeId })), {
      onConflict: "eleve_id,annee_scolaire_id",
      ignoreDuplicates: true,
    }).select("eleve_id");
  if (error) throw error;
  return data.length;
}
