import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { updatePresentationBulletinLycee, useAuth, type Tables } from "@ent/shared";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Field, Input } from "../../components/ui/Field";

const VISA_PAR_DEFAUT = "Visa de la direction";

export function PresentationBulletinLycee({ etablissement }: { etablissement: Tables<"etablissements"> }) {
  const { client } = useAuth();
  const queryClient = useQueryClient();
  const [titre, setTitre] = useState(etablissement.bulletin_lycee_titre ?? "");
  const [visa, setVisa] = useState(etablissement.bulletin_lycee_visa ?? VISA_PAR_DEFAUT);
  const [afficherEvaluations, setAfficherEvaluations] = useState(etablissement.bulletin_lycee_afficher_evaluations ?? true);

  const enregistrer = useMutation({
    mutationFn: () => updatePresentationBulletinLycee(client, etablissement.id, {
      bulletin_lycee_titre: titre.trim() || null,
      bulletin_lycee_visa: visa.trim() === VISA_PAR_DEFAUT ? null : visa.trim(),
      bulletin_lycee_afficher_evaluations: afficherEvaluations,
    }),
    onSuccess: (donnees) => {
      queryClient.setQueryData(["etablissement", etablissement.id], donnees);
      setTitre(donnees.bulletin_lycee_titre ?? "");
      setVisa(donnees.bulletin_lycee_visa ?? VISA_PAR_DEFAUT);
    },
  });

  return (
    <section className="mb-8">
      <h2 className="mb-2 text-sm font-semibold text-slate-900">Bulletin du lycée</h2>
      <Card className="p-4">
        <form className="space-y-4" onSubmit={(event) => {
          event.preventDefault();
          if (!enregistrer.isPending) enregistrer.mutate();
        }}>
          <fieldset className="space-y-4" disabled={enregistrer.isPending}>
            <Field label="Titre du bulletin">
              <Input value={titre} onChange={(event) => setTitre(event.target.value)} maxLength={100} placeholder="Bulletin scolaire — Lycée" />
            </Field>
            <Field label="Libellé de signature">
              <Input value={visa} onChange={(event) => setVisa(event.target.value)} maxLength={100} />
              <span className="text-xs text-slate-500">Laissez vide pour masquer cette rubrique.</span>
            </Field>
            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input className="mt-1" type="checkbox" checked={afficherEvaluations} onChange={(event) => setAfficherEvaluations(event.target.checked)} />
              Afficher le détail des devoirs et de la composition
            </label>
          </fieldset>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={enregistrer.isPending}>Enregistrer le modèle</Button>
            {enregistrer.isSuccess && <span role="status" className="text-xs text-emerald-700">Modèle enregistré.</span>}
            {enregistrer.isError && <span role="alert" className="text-xs text-red-700">Impossible d’enregistrer le modèle. Réessayez.</span>}
          </div>
        </form>
      </Card>
    </section>
  );
}
