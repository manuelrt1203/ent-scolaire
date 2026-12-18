import { useQuery } from "@tanstack/react-query";
import { getProfile, useAuth } from "@ent/shared";
import { EmptyState } from "../../components/ui/Card";
import { EmploiDuTempsScreen } from "../direction/EmploiDuTempsScreen";

export function useAccesGestionPlanning() {
  const { client, profile } = useAuth();
  return useQuery({
    queryKey: ["acces-gestion-planning", profile?.id],
    queryFn: () => getProfile(client, profile!.id),
    enabled: Boolean(profile?.id),
    refetchInterval: 30_000,
  });
}

export function GestionEmploiDuTempsScreen() {
  const acces = useAccesGestionPlanning();
  if (acces.isPending) return <p role="status">Chargement…</p>;
  if (acces.isError) return <EmptyState message="Impossible de vérifier l’accès au planning." />;
  if (!acces.data?.actif || !acces.data.peut_gerer_emploi_du_temps) {
    return <EmptyState message="La Direction peut vous donner accès à la gestion des emplois du temps." />;
  }
  return <EmploiDuTempsScreen />;
}
