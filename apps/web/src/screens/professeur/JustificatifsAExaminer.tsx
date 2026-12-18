import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getJustificatifsAExaminer, getJustificatifSignedUrl, useAuth, useExaminerJustificatif } from "@ent/shared";
import { ActionsJustificatif } from "../../components/ActionsJustificatif";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";

export function JustificatifsAExaminer({ profilId }: { profilId: string }) {
  const { client } = useAuth();
  const [erreurLecture, setErreurLecture] = useState("");
  const liste = useQuery({
    queryKey: ["justificatifs-a-examiner", profilId],
    queryFn: () => getJustificatifsAExaminer(client),
    refetchInterval: 30_000,
  });
  const examen = useExaminerJustificatif(client);

  async function ouvrir(chemin: string) {
    setErreurLecture("");
    try {
      const url = await getJustificatifSignedUrl(client, chemin);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch {
      setErreurLecture("Impossible d’ouvrir le justificatif.");
    }
  }

  return (
    <Card className="mb-6 p-4">
      <h2 className="text-lg font-semibold">Justificatifs à examiner</h2>
      {(liste.isError || examen.isError || erreurLecture) && (
        <p role="alert" className="my-2 text-sm text-red-700">
          {erreurLecture || examen.error?.message || "Impossible de charger les justificatifs."}
        </p>
      )}
      {liste.isPending && <p role="status" className="mt-2 text-sm">Chargement…</p>}
      {liste.data?.length === 0 && <p className="mt-2 text-sm text-slate-600">Aucun justificatif en attente.</p>}
      <ul className="divide-y divide-slate-200">
        {liste.data?.map(({ id, date, type, chemin, eleve, classe }) => (
          <li key={id} className="flex flex-wrap items-start justify-between gap-4 py-4">
            <div>
              <p className="font-medium">{eleve} · {classe}</p>
              <p className="text-sm text-slate-600 capitalize">
                {type} · {new Date(date).toLocaleDateString("fr-FR", { timeZone: "UTC" })}
              </p>
              <Button variant="ghost" onClick={() => ouvrir(chemin)}>Ouvrir le justificatif</Button>
            </div>
            <ActionsJustificatif enCours={examen.isPending}
              examiner={(motifRefus) => examen.mutate({ id, chemin, motifRefus })} />
          </li>
        ))}
      </ul>
    </Card>
  );
}
