import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  annulerRemiseBulletin, enregistrerRemiseBulletin, getClasses, getListeRemisesSecretariat,
  libelleClasse, useAuth, useEtablissementCalendrier, usePeriodes,
} from "@ent/shared";
import { useProfilPersonnel } from "../../lib/useProfilPersonnel";
import { Button } from "../../components/ui/Button";
import { Card, EmptyState, PageHeader } from "../../components/ui/Card";
import { Field, Select } from "../../components/ui/Field";

export function SecretariatRemisesScreen() {
  const acces = useProfilPersonnel();
  if (acces.isPending) return <p role="status">Chargement…</p>;
  if (acces.isError) return <EmptyState message="Impossible de vérifier l’accès aux remises." />;
  if (!acces.data?.actif || !acces.data.peut_gerer_remises_bulletins) {
    return <EmptyState message="La Direction peut vous donner accès au suivi des remises." />;
  }
  return <RemisesBulletins />;
}

function RemisesBulletins() {
  const { client, profile } = useAuth();
  const { fuseau } = useEtablissementCalendrier(client, profile);
  const queryClient = useQueryClient();
  const [periodeId, setPeriodeId] = useState("");
  const [classeId, setClasseId] = useState("");
  const periodes = usePeriodes(client);
  const classes = useQuery({ queryKey: ["classes"], queryFn: () => getClasses(client) });
  const periode = periodes.data?.find(({ id }) => id === periodeId);
  const classesPeriode = classes.data?.filter((classe) => classe.annee_scolaire_id === periode?.annee_scolaire_id);
  const classe = classesPeriode?.find(({ id }) => id === classeId);
  const liste = useQuery({
    queryKey: ["liste-remises-secretariat", periodeId, classeId],
    queryFn: () => getListeRemisesSecretariat(client, periodeId, classeId),
    enabled: Boolean(periode && classe),
  });
  const modifier = useMutation({
    mutationFn: ({ inscription, destinataire }: { inscription: string; destinataire: "eleve" | "tuteur" | null }) =>
      destinataire ? enregistrerRemiseBulletin(client, periodeId, inscription, destinataire)
        : annulerRemiseBulletin(client, periodeId, inscription),
    onSettled: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: ["remises-bulletins", periodeId] }),
      queryClient.invalidateQueries({ queryKey: ["liste-remises-secretariat", periodeId, classeId] }),
    ]),
  });
  const formatDate = new Intl.DateTimeFormat("fr-FR", { timeZone: fuseau?.identifiant, dateStyle: "short" });

  return (
    <div className="max-w-3xl">
      <PageHeader title="Remise des bulletins" description="Enregistrer la remise d’un bulletin publié à l’élève ou à son tuteur." />
      <Card className="mb-4 flex flex-wrap gap-4 p-4">
        <Field label="Période">
          <Select value={periodeId} disabled={modifier.isPending} onChange={(event) => {
            setPeriodeId(event.target.value);
            setClasseId("");
            modifier.reset();
          }}>
            <option value="">Choisir une période</option>
            {periodes.data?.map((p) => <option key={p.id} value={p.id}>{p.nom} — {p.date_debut}</option>)}
          </Select>
        </Field>
        <Field label="Classe">
          <Select value={classeId} disabled={!periode || modifier.isPending} onChange={(event) => {
            setClasseId(event.target.value);
            modifier.reset();
          }}>
            <option value="">Choisir une classe</option>
            {classesPeriode?.map((c) => <option key={c.id} value={c.id}>{libelleClasse(c)}</option>)}
          </Select>
        </Field>
      </Card>
      {(periodes.isError || classes.isError || liste.isError) && (
        <p role="alert" className="text-sm text-red-700">Impossible de charger le suivi des remises.</p>
      )}
      {modifier.isError && <p role="alert" className="mb-3 text-sm text-red-700">{modifier.error.message}</p>}
      {periode && classe && !liste.isError && (
        <Card className="divide-y divide-slate-200 px-4">
          {liste.isPending && <p role="status" className="py-4 text-sm">Chargement…</p>}
          {liste.data?.length === 0 && <p className="py-4 text-sm">Aucun élève inscrit dans cette classe.</p>}
          {liste.data?.map(({ inscription_id: inscription, nom, prenom, bulletin_disponible, destinataire, remis_le }) => {
            return (
              <div key={inscription} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-medium">{prenom} {nom}</p>
                  <p className="text-sm text-slate-600">
                    {remis_le ? `Remis ${destinataire === "eleve" ? "à l’élève" : "au tuteur"} le ${formatDate.format(new Date(remis_le))}`
                      : bulletin_disponible ? "À remettre" : "Bulletin en attente de publication"}
                  </p>
                </div>
                {remis_le ? (
                  <Button variant="ghost" disabled={modifier.isPending} onClick={() => modifier.mutate({ inscription, destinataire: null })}>Annuler la remise</Button>
                ) : bulletin_disponible && (
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" disabled={modifier.isPending} onClick={() => modifier.mutate({ inscription, destinataire: "eleve" })}>Remis à l’élève</Button>
                    <Button variant="secondary" disabled={modifier.isPending} onClick={() => modifier.mutate({ inscription, destinataire: "tuteur" })}>Remis au tuteur</Button>
                  </div>
                )}
              </div>
            );
          })}
        </Card>
      )}
    </div>
  );
}
