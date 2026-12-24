import { Link } from "react-router-dom";
import { useProfilPersonnel } from "../../lib/useProfilPersonnel";
import { useAuth, useMesAffectations } from "@ent/shared";
import { Card, EmptyState, PageHeader } from "../../components/ui/Card";

export function MesClassesScreen() {
  const { client } = useAuth();
  const acces = useProfilPersonnel();
  const affectationsQuery = useMesAffectations(client);

  return (
    <div className="max-w-2xl">
      <PageHeader title="Mes classes" description="Vos matières et classes affectées pour l'année en cours." />
      {acces.data?.actif && (acces.data.peut_gerer_inscriptions || acces.data.peut_gerer_liens_familles || acces.data.peut_gerer_remises_bulletins || acces.data.peut_examiner_releves || acces.data.peut_imprimer_bulletins) && (
        <div className="mb-4 flex flex-wrap gap-4 text-sm font-medium text-ent-accent">
          {acces.data.peut_gerer_inscriptions && (
            <Link to="/professeur/inscriptions" className="underline">Gérer les inscriptions</Link>
          )}
          {acces.data.peut_gerer_liens_familles && (
            <Link to="/professeur/liens-familles" className="underline">Gérer les liens parents-élèves</Link>
          )}
          {acces.data.peut_gerer_remises_bulletins && (
            <Link to="/professeur/remises-bulletins" className="underline">Suivre la remise des bulletins</Link>
          )}
          {acces.data.peut_examiner_releves && (
            <Link to="/professeur/releves" className="underline">Examiner les relevés</Link>
          )}
          {acces.data.peut_imprimer_bulletins && (
            <Link to="/professeur/impression-bulletins" className="underline">Imprimer les bulletins</Link>
          )}
        </div>
      )}
      <Card className="overflow-x-auto">
        {affectationsQuery.data?.length ? (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2">Matière</th>
                <th className="px-4 py-2">Classe</th>
                <th className="px-4 py-2">Coefficient</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {affectationsQuery.data.map((a: any) => (
                <tr key={a.id}>
                  <td className="px-4 py-2 text-slate-900">{a.matiere_classe?.matieres?.nom}</td>
                  <td className="px-4 py-2 text-slate-500">{a.matiere_classe?.classes?.nom}</td>
                  <td className="px-4 py-2 text-slate-500">{a.matiere_classe?.coefficient}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <EmptyState message="Aucune affectation pour le moment." />
        )}
      </Card>
    </div>
  );
}
