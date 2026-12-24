create table public.historique_changements_classe (
  id uuid primary key default gen_random_uuid(),
  etablissement_id uuid not null references public.etablissements(id) on delete cascade,
  inscription_id uuid not null references public.inscriptions(id) on delete cascade,
  classe_precedente text not null,
  nouvelle_classe text not null,
  auteur_id uuid,
  auteur_nom text,
  enregistre_le timestamptz not null default now()
);

create index historique_changements_classe_inscription_date
on public.historique_changements_classe (inscription_id, enregistre_le desc, id desc);

alter table public.historique_changements_classe enable row level security;
revoke all on public.historique_changements_classe from public, anon, authenticated;
grant select on public.historique_changements_classe to authenticated;

create policy historique_changements_classe_lecture on public.historique_changements_classe
for select to authenticated
using (
  etablissement_id = (select public.etablissement_gestion_inscriptions())
  and exists (
    select 1 from public.inscriptions i
    join public.classes c on c.id = i.classe_id
    join public.annees_scolaires a on a.id = i.annee_scolaire_id
    where i.id = historique_changements_classe.inscription_id
      and c.etablissement_id = historique_changements_classe.etablissement_id
      and a.etablissement_id = c.etablissement_id
      and (a.est_active or (select public.current_profile_role()) = 'direction')
  )
);

create function public.consigner_changement_classe()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.historique_changements_classe
    (etablissement_id, inscription_id, classe_precedente, nouvelle_classe, auteur_id, auteur_nom)
  select nouvelle.etablissement_id, new.id, precedente.nom, nouvelle.nom,
         auth.uid(), nullif(concat_ws(' ', auteur.prenom, auteur.nom), '')
  from public.classes precedente
  join public.classes nouvelle on nouvelle.id = new.classe_id
  left join public.profiles auteur on auteur.id = auth.uid()
  where precedente.id = old.classe_id
    and precedente.etablissement_id = nouvelle.etablissement_id;
  return new;
end;
$$;

create trigger consigner_changement_classe
after update of classe_id on public.inscriptions
for each row when (old.classe_id is distinct from new.classe_id)
execute function public.consigner_changement_classe();

revoke execute on function public.consigner_changement_classe() from public, anon, authenticated;
