import { useProfilPersonnel } from "../../lib/useProfilPersonnel";
import { EmptyState } from "../../components/ui/Card";
import { LiensParentsElevesScreen } from "../direction/LiensParentsElevesScreen";

export function SecretariatLiensFamillesScreen() {
  const acces = useProfilPersonnel();
  if (acces.isPending) return <p role="status">Chargement…</p>;
  if (acces.isError) return <EmptyState message="Impossible de vérifier l’accès aux rattachements." />;
  if (!acces.data?.actif || !acces.data.peut_gerer_liens_familles) {
    return <EmptyState message="La Direction peut vous donner accès à la gestion des rattachements." />;
  }
  return <LiensParentsElevesScreen />;
}
