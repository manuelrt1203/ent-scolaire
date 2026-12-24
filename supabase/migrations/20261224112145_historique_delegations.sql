create table public.historique_delegations (
  id uuid primary key default gen_random_uuid(),
  etablissement_id uuid not null references public.etablissements(id) on delete cascade,
  profil_id uuid not null,
  profil_nom text not null,
  auteur_id uuid,
  auteur_nom text,
  droit text not null check (droit in (
    'justificatifs', 'planning', 'inscriptions', 'liens_familles', 'remises_bulletins'
  )),
  autorise boolean not null,
  enregistre_le timestamptz not null default now()
);

create index historique_delegations_etablissement_date
on public.historique_delegations (etablissement_id, enregistre_le desc, id desc);

alter table public.historique_delegations enable row level security;
revoke all on public.historique_delegations from public, anon, authenticated;
grant select on public.historique_delegations to authenticated;

create policy historique_delegations_lecture on public.historique_delegations
for select to authenticated
using (
  (select public.current_profile_role()) = 'direction'
  and etablissement_id = (select public.current_etablissement_id())
);

create function public.consigner_modification_delegations()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_auteur uuid := auth.uid();
  v_auteur_nom text;
begin
  select concat_ws(' ', p.prenom, p.nom) into v_auteur_nom
  from public.profiles p where p.id = v_auteur;

  insert into public.historique_delegations
    (etablissement_id, profil_id, profil_nom, auteur_id, auteur_nom, droit, autorise)
  select new.etablissement_id, new.id, concat_ws(' ', new.prenom, new.nom),
         v_auteur, v_auteur_nom, changement.droit, changement.apres
  from (values
    ('justificatifs', old.peut_examiner_justificatifs, new.peut_examiner_justificatifs),
    ('planning', old.peut_gerer_emploi_du_temps, new.peut_gerer_emploi_du_temps),
    ('inscriptions', old.peut_gerer_inscriptions, new.peut_gerer_inscriptions),
    ('liens_familles', old.peut_gerer_liens_familles, new.peut_gerer_liens_familles),
    ('remises_bulletins', old.peut_gerer_remises_bulletins, new.peut_gerer_remises_bulletins)
  ) as changement(droit, avant, apres)
  where changement.avant is distinct from changement.apres;

  return new;
end;
$$;

create trigger consigner_modification_delegations
after update of peut_examiner_justificatifs, peut_gerer_emploi_du_temps,
  peut_gerer_inscriptions, peut_gerer_liens_familles, peut_gerer_remises_bulletins on public.profiles
for each row execute function public.consigner_modification_delegations();

revoke execute on function public.consigner_modification_delegations() from public, anon, authenticated;
