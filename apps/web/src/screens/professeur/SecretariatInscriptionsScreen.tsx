import { useAccesInscriptions } from "../../lib/useAccesInscriptions";
import { EmptyState } from "../../components/ui/Card";
import { InscriptionsScreen } from "../direction/InscriptionsScreen";

export function SecretariatInscriptionsScreen() {
  const acces = useAccesInscriptions();
  if (acces.isPending) return <p role="status">Chargement…</p>;
  if (acces.isError) return <EmptyState message="Impossible de vérifier l’accès aux inscriptions." />;
  if (!acces.data?.actif || !acces.data.peut_gerer_inscriptions) {
    return <EmptyState message="La Direction peut vous donner accès à la gestion des inscriptions." />;
  }
  return <InscriptionsScreen secretariat />;
}
