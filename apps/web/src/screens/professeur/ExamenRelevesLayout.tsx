import { Outlet } from "react-router-dom";
import { useProfilPersonnel } from "../../lib/useProfilPersonnel";
import { EmptyState } from "../../components/ui/Card";

export function ExamenRelevesLayout() {
  const acces = useProfilPersonnel();
  if (acces.isPending) return <p role="status">Chargement…</p>;
  if (acces.isError) return <EmptyState message="Impossible de vérifier l’accès aux relevés." />;
  if (!acces.data?.actif || !acces.data.peut_examiner_releves) {
    return <EmptyState message="La Direction peut vous donner accès à l’examen des relevés." />;
  }
  return <Outlet />;
}
