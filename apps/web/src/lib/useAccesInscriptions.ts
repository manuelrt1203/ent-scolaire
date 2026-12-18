import { useQuery } from "@tanstack/react-query";
import { getProfile, useAuth } from "@ent/shared";

export function useAccesInscriptions() {
  const { client, profile } = useAuth();
  return useQuery({
    queryKey: ["acces-secretariat-inscriptions", profile?.id],
    queryFn: () => getProfile(client, profile!.id),
    enabled: Boolean(profile?.id),
    refetchInterval: 30_000,
  });
}
