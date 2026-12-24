import { useQuery } from "@tanstack/react-query";
import { getHistoriqueChangementsClasse, useAuth, useEtablissementCalendrier } from "@ent/shared";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";

export function HistoriqueChangementsClasse({ inscriptionId, eleve, fermer }: {
  inscriptionId: string;
  eleve: string;
  fermer: () => void;
}) {
  const { client, profile } = useAuth();
  const { fuseau } = useEtablissementCalendrier(client, profile);
  const historique = useQuery({
    queryKey: ["historique-changements-classe", inscriptionId],
    queryFn: () => getHistoriqueChangementsClasse(client, inscriptionId),
  });
  const date = new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "short", timeStyle: "short", timeZone: fuseau?.identifiant,
  });
  return (
    <Card className="mb-4 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Changements de classe · {eleve}</h2>
        <Button variant="ghost" onClick={fermer}>Fermer l’historique</Button>
      </div>
      {historique.isPending && <p role="status" className="text-sm">Chargement…</p>}
      {historique.isError && <p role="alert" className="text-sm text-red-700">Impossible de charger l’historique.</p>}
      {historique.data?.length === 0 && <p className="text-sm text-slate-600">Aucun changement de classe enregistré.</p>}
      <ul className="divide-y divide-slate-100 text-sm">
        {historique.data?.map((ligne) => (
          <li key={ligne.id} className="py-2">
            <p>{ligne.classe_precedente} → {ligne.nouvelle_classe}</p>
            <p className="text-slate-600">{date.format(new Date(ligne.enregistre_le))} · {ligne.auteur_nom ?? "Compte système"}</p>
          </li>
        ))}
      </ul>
    </Card>
  );
}
