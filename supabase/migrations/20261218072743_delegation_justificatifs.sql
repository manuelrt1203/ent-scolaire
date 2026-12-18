alter table public.profiles
  add column peut_examiner_justificatifs boolean not null default false;

create function public.attribuer_examen_justificatifs(p_profil uuid, p_autorise boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if public.current_profile_role() is distinct from 'direction' then
    raise exception 'Seule la direction peut attribuer cet accès.';
  end if;
  update public.profiles set peut_examiner_justificatifs = p_autorise
  where id = p_profil and role = 'professeur'
    and etablissement_id = public.current_etablissement_id()
    and (actif or not p_autorise);
  if not found then
    raise exception 'Ce membre du personnel est indisponible.';
  end if;
end;
$$;

create function public.etablissement_examen_justificatifs()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select etablissement_id from public.profiles
  where id = (select auth.uid()) and actif
    and (role = 'direction' or (role = 'professeur' and peut_examiner_justificatifs))
$$;

create function public.justificatifs_a_examiner()
returns table(id uuid, date date, type text, chemin text, eleve text, classe text)
language sql stable security definer set search_path = ''
as $$
  select v.id, v.date, v.type, v.justificatif_chemin,
         concat_ws(' ', p.prenom, p.nom), c.nom
  from public.vie_scolaire_evenements v
  join public.classes c on c.id = v.classe_id
  join public.profiles p on p.id = v.eleve_id and p.etablissement_id = c.etablissement_id
  where c.etablissement_id = (select public.etablissement_examen_justificatifs())
    and v.type in ('absence', 'retard') and not v.justifie
    and v.justificatif_chemin is not null and v.justificatif_motif_refus is null
  order by v.date, v.id
  limit 100
$$;

create function public.examiner_justificatif(p_id uuid, p_chemin text, p_motif_refus text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_motif text := btrim(p_motif_refus);
begin
  if v_motif = '' or char_length(v_motif) > 1000 then
    raise exception 'Le motif du refus doit contenir entre 1 et 1 000 caractères.';
  end if;
  update public.vie_scolaire_evenements v
    set justifie = v_motif is null, justificatif_motif_refus = v_motif
  from public.classes c
  where v.classe_id = c.id and c.etablissement_id = public.etablissement_examen_justificatifs()
    and v.id = p_id and v.justificatif_chemin = p_chemin
    and v.type in ('absence', 'retard') and not v.justifie and v.justificatif_motif_refus is null;
  if not found then
    raise exception 'Le justificatif a déjà été traité ou n’est plus disponible.';
  end if;
end;
$$;

create function public.peut_lire_piece_a_examiner(p_chemin text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.vie_scolaire_evenements v
    join public.classes c on c.id = v.classe_id
    where c.etablissement_id = (select public.etablissement_examen_justificatifs())
      and v.justificatif_chemin = p_chemin and v.type in ('absence', 'retard')
      and not v.justifie and v.justificatif_motif_refus is null
  )
$$;

create policy lecture_piece_a_examiner on storage.objects
for select to authenticated
using (bucket_id = 'vie-scolaire-justificatifs' and public.peut_lire_piece_a_examiner(name));

revoke execute on function public.attribuer_examen_justificatifs(uuid,boolean),
  public.etablissement_examen_justificatifs(), public.justificatifs_a_examiner(),
  public.examiner_justificatif(uuid,text,text), public.peut_lire_piece_a_examiner(text)
from public, anon;
grant execute on function public.attribuer_examen_justificatifs(uuid,boolean),
  public.justificatifs_a_examiner(), public.examiner_justificatif(uuid,text,text),
  public.peut_lire_piece_a_examiner(text) to authenticated;
revoke execute on function public.etablissement_examen_justificatifs() from authenticated;

create index vie_scolaire_piece_en_attente
on public.vie_scolaire_evenements(justificatif_chemin)
where justificatif_chemin is not null and not justifie
  and justificatif_motif_refus is null and type in ('absence', 'retard');

create function public.notifier_examen_justificatif_delegue()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.notifications (destinataire_id, etablissement_id, type, titre, lien)
  select p.id, c.etablissement_id, 'vie_scolaire', 'Justificatif à examiner', '/professeur/vie-scolaire'
  from public.classes c
  join public.profiles p on p.etablissement_id = c.etablissement_id
  where c.id = new.classe_id and p.role = 'professeur'
    and p.actif and p.peut_examiner_justificatifs;
  return new;
end;
$$;

create trigger notifier_examen_justificatif_delegue
after update of justificatif_chemin on public.vie_scolaire_evenements
for each row
when (new.justificatif_chemin is not null and new.justificatif_chemin is distinct from old.justificatif_chemin
      and new.type in ('absence', 'retard') and not new.justifie and new.justificatif_motif_refus is null)
execute function public.notifier_examen_justificatif_delegue();

revoke execute on function public.notifier_examen_justificatif_delegue() from public, anon, authenticated;
