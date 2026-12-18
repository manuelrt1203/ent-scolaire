import { Button } from "./ui/Button";
import { Input } from "./ui/Field";

export function ActionsJustificatif({ enCours, examiner }: {
  enCours: boolean;
  examiner: (motifRefus: string | null) => void;
}) {
  return (
    <div className="mt-2 flex flex-col items-end gap-2">
      <Button variant="success" disabled={enCours} onClick={() => examiner(null)}>
        Valider le justificatif
      </Button>
      <details className="text-left">
        <summary className="cursor-pointer text-sm font-medium text-red-700">Refuser le justificatif</summary>
        <form className="mt-2 space-y-2" onSubmit={(event) => {
          event.preventDefault();
          const motif = String(new FormData(event.currentTarget).get("motif") ?? "").trim();
          if (motif && !enCours) examiner(motif);
        }}>
          <Input name="motif" aria-label="Motif du refus" placeholder="Motif du refus" maxLength={1000} required />
          <Button type="submit" variant="danger-outline" disabled={enCours}>Confirmer le refus</Button>
        </form>
      </details>
    </div>
  );
}
