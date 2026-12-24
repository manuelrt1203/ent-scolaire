import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getHistoriqueDelegations, useAuth, useEtablissementCalendrier } from "@ent/shared";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";

const TAILLE_PAGE = 20;
const DROITS: Record<string, string> = {
  examen_releves: "Examen des relevés",
  impression_bulletins: "Impression des bulletins",
  justificatifs: "Examen des justificatifs",
  planning: "Gestion du planning",
  inscriptions: "Gestion des inscriptions",
  liens_familles: "Liens parents-élèves",
  remises_bulletins: "Remise des bulletins",
};

export function HistoriqueDelegations() {
  const { client, profile } = useAuth();
  const { fuseau } = useEtablissementCalendrier(client, profile);
  const [page, setPage] = useState(0);
  const historique = useQuery({
    queryKey: ["historique-delegations", profile?.id, page],
    queryFn: () => getHistoriqueDelegations(client, page, TAILLE_PAGE),
  });
  const date = new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "short", timeStyle: "short", timeZone: fuseau?.identifiant,
  });
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-lg font-semibold">Historique des délégations</h2>
      <Card className="overflow-x-auto">
        {historique.isPending && <p className="p-4 text-sm" role="status">Chargement…</p>}
        {historique.isError && <p className="p-4 text-sm text-red-700" role="alert">Impossible de charger l’historique.</p>}
        {historique.data?.lignes.length === 0 && <p className="p-4 text-sm">Aucun changement de délégation enregistré.</p>}
        {!!historique.data?.lignes.length && (
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th scope="col" className="p-3">Date</th>
                <th scope="col" className="p-3">Compte</th>
                <th scope="col" className="p-3">Droit</th>
                <th scope="col" className="p-3">Action</th>
                <th scope="col" className="p-3">Auteur</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {historique.data.lignes.map((ligne) => (
                <tr key={ligne.id}>
                  <td className="p-3">{date.format(new Date(ligne.enregistre_le))}</td>
                  <td className="p-3">{ligne.profil_nom}</td>
                  <td className="p-3">{DROITS[ligne.droit] ?? ligne.droit}</td>
                  <td className="p-3">{ligne.autorise ? "Accordé" : "Retiré"}</td>
                  <td className="p-3">{ligne.auteur_nom ?? "Compte système"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      {(page > 0 || (historique.data?.total ?? 0) > TAILLE_PAGE) && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Précédent</Button>
          <span className="text-sm">Page {page + 1}</span>
          <Button variant="secondary" disabled={(page + 1) * TAILLE_PAGE >= (historique.data?.total ?? 0)}
            onClick={() => setPage(page + 1)}>Suivant</Button>
        </div>
      )}
    </section>
  );
}
