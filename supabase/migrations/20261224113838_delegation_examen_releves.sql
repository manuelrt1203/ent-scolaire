alter table public.profiles add column peut_examiner_releves boolean not null default false;

create function public.attribuer_examen_releves(p_profil uuid, p_autorise boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if public.current_profile_role() is distinct from 'direction' then
    raise exception 'Seule la direction peut attribuer cet accès.';
  end if;
  update public.profiles set peut_examiner_releves = p_autorise
  where id = p_profil and role = 'professeur'
    and etablissement_id = public.current_etablissement_id()
    and (actif or not p_autorise);
  if not found then raise exception 'Ce membre du personnel est indisponible.'; end if;
end;
$$;

create function public.etablissement_examen_releves()
returns uuid language sql stable security definer set search_path = ''
as $$
  select etablissement_id from public.profiles
  where id = (select auth.uid()) and actif
    and (role = 'direction' or (role = 'professeur' and peut_examiner_releves))
$$;

create function public.peut_lire_releve_a_examiner(p_releve uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.releves_notes r
    join public.matiere_classe mc on mc.id = r.matiere_classe_id
    join public.classes c on c.id = mc.classe_id
    where r.id = p_releve and r.statut in ('soumise', 'validee')
      and c.etablissement_id = (select public.etablissement_examen_releves())
  )
$$;

create function public.peut_lire_eleve_releve_a_examiner(p_eleve uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.notes n
    join public.releves_notes r on r.id = n.releve_id
    join public.matiere_classe mc on mc.id = r.matiere_classe_id
    join public.classes c on c.id = mc.classe_id
    where n.eleve_id = p_eleve and r.statut in ('soumise', 'validee')
      and c.etablissement_id = (select public.etablissement_examen_releves())
  )
$$;

create policy releves_lecture_examen on public.releves_notes for select to authenticated
using (public.peut_lire_releve_a_examiner(id));
create policy notes_lecture_examen on public.notes for select to authenticated
using (public.peut_lire_releve_a_examiner(releve_id));
create policy classes_lecture_examen on public.classes for select to authenticated
using (etablissement_id = (select public.etablissement_examen_releves()));
create policy profils_eleves_lecture_examen on public.profiles for select to authenticated
using (role = 'eleve' and etablissement_id = (select public.etablissement_examen_releves())
       and public.peut_lire_eleve_releve_a_examiner(id));

revoke execute on function public.attribuer_examen_releves(uuid,boolean), public.etablissement_examen_releves(),
  public.peut_lire_releve_a_examiner(uuid), public.peut_lire_eleve_releve_a_examiner(uuid) from public, anon;
grant execute on function public.attribuer_examen_releves(uuid,boolean), public.etablissement_examen_releves(),
  public.peut_lire_releve_a_examiner(uuid), public.peut_lire_eleve_releve_a_examiner(uuid) to authenticated;

alter table public.historique_delegations drop constraint historique_delegations_droit_check;
alter table public.historique_delegations add constraint historique_delegations_droit_check
check (droit in ('justificatifs', 'planning', 'inscriptions', 'liens_familles', 'remises_bulletins', 'examen_releves'));

create or replace function public.valider_releve(p_releve_id uuid, p_commentaire text default null) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  v_ancien public.statut_note;
begin
  if public.etablissement_examen_releves() is null then
    raise exception 'Vous ne disposez pas de l’accès à l’examen des relevés.';
  end if;

  select r.statut into v_ancien
  from public.releves_notes r
  join public.matiere_classe mc on mc.id = r.matiere_classe_id
  join public.classes c on c.id = mc.classe_id
  where r.id = p_releve_id and c.etablissement_id = public.etablissement_examen_releves()
  for update of r;
  if v_ancien is null then
    raise exception 'Relevé introuvable ou non autorisé';
  end if;
  if v_ancien <> 'soumise' then
    raise exception 'Seul un relevé soumis peut être validé';
  end if;

  update public.releves_notes
    set statut = 'validee', valide_le = now(), valide_par = auth.uid(), commentaire_direction = p_commentaire
    where id = p_releve_id;

  insert into public.historique_releves (releve_id, ancien_statut, nouveau_statut, par, commentaire)
    values (p_releve_id, v_ancien, 'validee', auth.uid(), p_commentaire);
end;
$$;

create or replace function public.rejeter_releve(p_releve_id uuid, p_commentaire text) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  v_ancien public.statut_note;
begin
  if public.etablissement_examen_releves() is null then
    raise exception 'Vous ne disposez pas de l’accès à l’examen des relevés.';
  end if;
  if p_commentaire is null or length(trim(p_commentaire)) = 0 then
    raise exception 'Un commentaire est requis pour un rejet';
  end if;

  select r.statut into v_ancien
  from public.releves_notes r
  join public.matiere_classe mc on mc.id = r.matiere_classe_id
  join public.classes c on c.id = mc.classe_id
  where r.id = p_releve_id and c.etablissement_id = public.etablissement_examen_releves()
  for update of r;
  if v_ancien is null then
    raise exception 'Relevé introuvable ou non autorisé';
  end if;
  if v_ancien not in ('soumise', 'validee') then
    raise exception 'Seul un relevé soumis ou validé peut être rejeté';
  end if;

  update public.releves_notes
    set statut = 'brouillon', commentaire_direction = p_commentaire,
        valide_le = null, valide_par = null, publie_le = null
    where id = p_releve_id;

  insert into public.historique_releves (releve_id, ancien_statut, nouveau_statut, par, commentaire)
    values (p_releve_id, v_ancien, 'brouillon', auth.uid(), p_commentaire);
end;
$$;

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
    ('examen_releves', old.peut_examiner_releves, new.peut_examiner_releves)
  ) as changement(droit, avant, apres)
  where changement.avant is distinct from changement.apres;

  return new;
end;
$$;

create or replace trigger consigner_modification_delegations
after update of peut_examiner_justificatifs, peut_gerer_emploi_du_temps,
  peut_gerer_inscriptions, peut_gerer_liens_familles, peut_gerer_remises_bulletins, peut_examiner_releves on public.profiles
for each row execute function public.consigner_modification_delegations();

revoke execute on function public.consigner_modification_delegations() from public, anon, authenticated;
