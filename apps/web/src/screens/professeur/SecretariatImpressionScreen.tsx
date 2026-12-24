import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  buildBulletinsHtml, getClasses, getElevesAvecBulletinClasse, getEtablissement,
  getInscriptionsClasseAnnee, libelleClasse, useAuth, usePeriodes, type BulletinHtmlInput,
} from "@ent/shared";
import { imprimerBulletin } from "../../components/imprimerBulletin";
import { Button } from "../../components/ui/Button";
import { Card, EmptyState, PageHeader } from "../../components/ui/Card";
import { Field, Select } from "../../components/ui/Field";
import { chargerBulletin } from "../../lib/chargerBulletin";
import { useProfilPersonnel } from "../../lib/useProfilPersonnel";

export function SecretariatImpressionScreen() {
  const acces = useProfilPersonnel();
  if (acces.isPending) return <p role="status">Chargement…</p>;
  if (acces.isError) return <EmptyState message="Impossible de vérifier l’accès à l’impression." />;
  if (!acces.data?.actif || !acces.data.peut_imprimer_bulletins) {
    return <EmptyState message="La Direction peut vous donner accès à l’impression des bulletins." />;
  }
  return <ImpressionBulletins etablissementId={acces.data.etablissement_id} />;
}

function ImpressionBulletins({ etablissementId }: { etablissementId: string }) {
  const { client } = useAuth();
  const periodes = usePeriodes(client);
  const classes = useQuery({ queryKey: ["classes"], queryFn: () => getClasses(client) });
  const [periodeId, setPeriodeId] = useState("");
  const [classeId, setClasseId] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState("");
  const periode = periodes.data?.find(({ id }) => id === periodeId);
  const choixClasses = classes.data?.filter((c) => c.annee_scolaire_id === periode?.annee_scolaire_id);
  const classe = choixClasses?.find(({ id }) => id === classeId);
  const disponibles = useQuery({
    queryKey: ["impression-secretariat", periodeId, classeId],
    queryFn: async () => {
      const annee = classe!.annee_scolaire_id;
      const [inscriptions, avecBulletin] = await Promise.all([
        getInscriptionsClasseAnnee(client, classeId, annee),
        getElevesAvecBulletinClasse(client, classeId, annee, periodeId),
      ]);
      return inscriptions.filter((i) => avecBulletin.has(i.eleve_id)).sort((a, b) =>
        (a.profiles?.nom ?? "").localeCompare(b.profiles?.nom ?? "", "fr")
        || (a.profiles?.prenom ?? "").localeCompare(b.profiles?.prenom ?? "", "fr"));
    },
    enabled: Boolean(periode && classe),
  });

  async function imprimer(inscriptions: NonNullable<typeof disponibles.data>) {
    if (!periode || enCours || !inscriptions.length) return;
    setEnCours(true);
    setErreur("");
    try {
      await imprimerBulletin(async () => {
        const etablissement = await getEtablissement(client, etablissementId);
        const bulletins: BulletinHtmlInput[] = [];
        for (let debut = 0; debut < inscriptions.length; debut += 5) {
          const lot = await Promise.all(inscriptions.slice(debut, debut + 5)
            .map((inscription) => chargerBulletin(client, inscription, periode, etablissement)));
          bulletins.push(...lot.filter((bulletin) => bulletin.lignes.some(({ moyenne }) => moyenne != null)));
        }
        if (!bulletins.length) throw new Error("Aucun bulletin publié à imprimer pour cette sélection.");
        return buildBulletinsHtml(bulletins);
      });
    } catch (error) {
      setErreur(error instanceof Error ? error.message : "Impossible de préparer les bulletins.");
    } finally {
      setEnCours(false);
    }
  }

  return (
    <div className="max-w-3xl">
      <PageHeader title="Impression des bulletins" description="Imprimer les bulletins publiés par élève ou par classe." />
      <Card className="mb-4 flex flex-wrap items-end gap-4 p-4">
        <Field label="Période">
          <Select value={periodeId} disabled={enCours} onChange={(event) => {
            setPeriodeId(event.target.value);
            setClasseId("");
            setErreur("");
          }}>
            <option value="">Choisir une période</option>
            {periodes.data?.map((p) => <option key={p.id} value={p.id}>{p.nom} — {p.date_debut}</option>)}
          </Select>
        </Field>
        <Field label="Classe">
          <Select value={classeId} disabled={!periode || enCours} onChange={(event) => {
            setClasseId(event.target.value);
            setErreur("");
          }}>
            <option value="">Choisir une classe</option>
            {choixClasses?.map((c) => <option key={c.id} value={c.id}>{libelleClasse(c)}</option>)}
          </Select>
        </Field>
        <Button variant="secondary" disabled={!disponibles.data?.length || enCours}
          onClick={() => imprimer(disponibles.data ?? [])}>Imprimer la classe</Button>
      </Card>
      {(periodes.isError || classes.isError || disponibles.isError) && (
        <p role="alert" className="text-sm text-red-700">Impossible de charger les bulletins disponibles.</p>
      )}
      {erreur && <p role="alert" className="mb-3 text-sm text-red-700">{erreur}</p>}
      {enCours && <p role="status" className="mb-3 text-sm">Préparation de l’impression…</p>}
      {classe && disponibles.isPending && <p role="status" className="text-sm">Chargement des bulletins…</p>}
      {disponibles.data?.length === 0 && <EmptyState message="Aucun bulletin publié pour cette classe et cette période." />}
      {!!disponibles.data?.length && (
        <Card className="px-4">
          <ul className="divide-y divide-slate-200">
            {disponibles.data.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{i.profiles?.prenom} {i.profiles?.nom}</span>
                <Button variant="ghost" disabled={enCours} onClick={() => imprimer([i])}>Imprimer le bulletin</Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
