alter table public.profiles add column peut_imprimer_bulletins boolean not null default false;

create function public.attribuer_impression_bulletins(p_profil uuid, p_autorise boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if public.current_profile_role() is distinct from 'direction' then
    raise exception 'Seule la direction peut attribuer cet accès.';
  end if;
  update public.profiles set peut_imprimer_bulletins = p_autorise
  where id = p_profil and role = 'professeur'
    and etablissement_id = public.current_etablissement_id()
    and (actif or not p_autorise);
  if not found then raise exception 'Ce membre du personnel est indisponible.'; end if;
end;
$$;

create function public.etablissement_impression_bulletins()
returns uuid language sql stable security definer set search_path = ''
as $$
  select etablissement_id from public.profiles
  where id = (select auth.uid()) and actif
    and (role = 'direction' or (role = 'professeur' and peut_imprimer_bulletins))
$$;

create function public.peut_lire_releve_pour_impression(p_releve uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.releves_notes r
    join public.matiere_classe mc on mc.id = r.matiere_classe_id
    join public.classes c on c.id = mc.classe_id and c.annee_scolaire_id = mc.annee_scolaire_id
    join public.periodes p on p.id = r.periode_id and p.annee_scolaire_id = c.annee_scolaire_id
    where r.id = p_releve and r.statut = 'publiee'
      and c.etablissement_id = (select public.etablissement_impression_bulletins())
  )
$$;

create policy classes_lecture_impression on public.classes for select to authenticated
using (etablissement_id = (select public.etablissement_impression_bulletins()));
create policy inscriptions_lecture_impression on public.inscriptions for select to authenticated
using (public.classe_etablissement_id(classe_id) = (select public.etablissement_impression_bulletins()));
create policy profils_eleves_lecture_impression on public.profiles for select to authenticated
using (role = 'eleve' and etablissement_id = (select public.etablissement_impression_bulletins()));
create policy releves_lecture_impression on public.releves_notes for select to authenticated
using (statut = 'publiee' and public.peut_lire_releve_pour_impression(id));
create policy notes_lecture_impression on public.notes for select to authenticated
using (public.peut_lire_releve_pour_impression(releve_id)
  and public.profile_etablissement_id(eleve_id) = (select public.etablissement_impression_bulletins()));
create policy decisions_lecture_impression on public.decisions_conseil_classe for select to authenticated
using (publiee and exists (
  select 1 from public.inscriptions i
  join public.classes c on c.id = i.classe_id and c.annee_scolaire_id = i.annee_scolaire_id
  join public.periodes p on p.id = decisions_conseil_classe.periode_id and p.annee_scolaire_id = i.annee_scolaire_id
  where i.id = decisions_conseil_classe.inscription_id
    and c.etablissement_id = (select public.etablissement_impression_bulletins())
));

revoke execute on function public.attribuer_impression_bulletins(uuid,boolean),
  public.etablissement_impression_bulletins(), public.peut_lire_releve_pour_impression(uuid) from public, anon;
grant execute on function public.attribuer_impression_bulletins(uuid,boolean),
  public.etablissement_impression_bulletins(), public.peut_lire_releve_pour_impression(uuid) to authenticated;

alter table public.historique_delegations drop constraint historique_delegations_droit_check;
alter table public.historique_delegations add constraint historique_delegations_droit_check
check (droit in ('justificatifs', 'planning', 'inscriptions', 'liens_familles', 'remises_bulletins', 'examen_releves', 'impression_bulletins'));

create or replace function public.consigner_modification_delegations()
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
    ('remises_bulletins', old.peut_gerer_remises_bulletins, new.peut_gerer_remises_bulletins),
    ('examen_releves', old.peut_examiner_releves, new.peut_examiner_releves),
    ('impression_bulletins', old.peut_imprimer_bulletins, new.peut_imprimer_bulletins)
  ) as changement(droit, avant, apres)
  where changement.avant is distinct from changement.apres;

  return new;
end;
$$;

create or replace trigger consigner_modification_delegations
after update of peut_examiner_justificatifs, peut_gerer_emploi_du_temps,
  peut_gerer_inscriptions, peut_gerer_liens_familles, peut_gerer_remises_bulletins, peut_examiner_releves, peut_imprimer_bulletins on public.profiles
for each row execute function public.consigner_modification_delegations();

revoke execute on function public.consigner_modification_delegations() from public, anon, authenticated;
