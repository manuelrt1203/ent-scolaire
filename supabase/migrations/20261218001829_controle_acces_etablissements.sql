create or replace function soumettre_releve(p_releve_id uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  v_ancien public.statut_note;
begin
  if public.current_profile_role() is distinct from 'professeur' then
    raise exception 'Seul un professeur peut soumettre un relevé';
  end if;

  select statut into v_ancien from public.releves_notes r
    join public.affectations a on a.matiere_classe_id = r.matiere_classe_id
    where r.id = p_releve_id and a.professeur_id = auth.uid()
    for update of r;

  if v_ancien is null then
    raise exception 'Relevé introuvable ou non autorisé';
  end if;
  if v_ancien <> 'brouillon' then
    raise exception 'Seul un relevé en brouillon peut être soumis';
  end if;

  update public.releves_notes set statut = 'soumise', soumis_le = now(), professeur_id = auth.uid()
    where id = p_releve_id;

  insert into public.historique_releves (releve_id, ancien_statut, nouveau_statut, par)
    values (p_releve_id, v_ancien, 'soumise', auth.uid());
end;
$$;

create or replace function valider_releve(p_releve_id uuid, p_commentaire text default null) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  v_ancien public.statut_note;
begin
  if not exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and actif and role = 'direction'
  ) then
    raise exception 'Seule la direction peut valider un relevé';
  end if;

  select r.statut into v_ancien
  from public.releves_notes r
  join public.matiere_classe mc on mc.id = r.matiere_classe_id
  join public.classes c on c.id = mc.classe_id
  where r.id = p_releve_id and c.etablissement_id = public.current_etablissement_id()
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

create or replace function rejeter_releve(p_releve_id uuid, p_commentaire text) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  v_ancien public.statut_note;
begin
  if not exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and actif and role = 'direction'
  ) then
    raise exception 'Seule la direction peut rejeter un relevé';
  end if;
  if p_commentaire is null or length(trim(p_commentaire)) = 0 then
    raise exception 'Un commentaire est requis pour un rejet';
  end if;

  select r.statut into v_ancien
  from public.releves_notes r
  join public.matiere_classe mc on mc.id = r.matiere_classe_id
  join public.classes c on c.id = mc.classe_id
  where r.id = p_releve_id and c.etablissement_id = public.current_etablissement_id()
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

create or replace function publier_releve(p_releve_id uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  v_ancien public.statut_note;
begin
  if not exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and actif and role = 'direction'
  ) then
    raise exception 'Seule la direction peut publier un relevé';
  end if;

  select r.statut into v_ancien
  from public.releves_notes r
  join public.matiere_classe mc on mc.id = r.matiere_classe_id
  join public.classes c on c.id = mc.classe_id
  where r.id = p_releve_id and c.etablissement_id = public.current_etablissement_id()
  for update of r;
  if v_ancien is null then
    raise exception 'Relevé introuvable ou non autorisé';
  end if;
  if v_ancien <> 'validee' then
    raise exception 'Seul un relevé validé peut être publié';
  end if;

  update public.releves_notes set statut = 'publiee', publie_le = now() where id = p_releve_id;

  insert into public.historique_releves (releve_id, ancien_statut, nouveau_statut, par)
    values (p_releve_id, v_ancien, 'publiee', auth.uid());
end;
$$;

revoke execute on function public.valider_releve(uuid,text),
  public.rejeter_releve(uuid,text), public.publier_releve(uuid) from public, anon;
grant execute on function public.valider_releve(uuid,text),
  public.rejeter_releve(uuid,text), public.publier_releve(uuid) to authenticated;

-- L'application modifie le nom, le prénom et l'état du compte via cette table.
revoke update on public.profiles from public, anon, authenticated;
grant update (nom, prenom, actif) on public.profiles to authenticated;

drop policy profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
using (
  etablissement_id = (select public.current_etablissement_id())
  and (
    (id = (select auth.uid()) and actif)
    or (select public.current_profile_role()) = 'direction'
  )
)
with check (
  etablissement_id = (select public.current_etablissement_id())
  and (
    (id = (select auth.uid()) and actif)
    or (select public.current_profile_role()) = 'direction'
  )
);

-- Les comptes inactifs ne sont pas habilités à agir comme direction.
create or replace function public.current_profile_role()
returns public.role_utilisateur
language sql stable security definer set search_path = ''
as $$
  select role from public.profiles where id = (select auth.uid()) and actif
$$;

create or replace function public.annuaire_etablissement()
returns table(id uuid, nom text, prenom text, role public.role_utilisateur, email text)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.nom, p.prenom, p.role, p.email
  from public.profiles demandeur
  join public.profiles p on p.etablissement_id = demandeur.etablissement_id
                         and p.id <> demandeur.id and p.actif
  where demandeur.id = (select auth.uid()) and demandeur.actif
  order by p.nom
$$;

revoke execute on function public.annuaire_etablissement() from public, anon;
grant execute on function public.annuaire_etablissement() to authenticated;

-- Les tâches pg_cron exécutent cette fonction avec leur rôle propriétaire.
revoke execute on function public.purger_donnees_expirees()
from public, anon, authenticated, service_role;

revoke execute on function public.soumettre_releve(uuid) from public, anon;
grant execute on function public.soumettre_releve(uuid) to authenticated;

create or replace function public.invitation_par_code(p_code text)
returns table(id uuid, role public.role_utilisateur, etablissement_nom text, classe_nom text, eleve_nom text, eleve_prenom text)
language sql stable security definer set search_path = ''
as $$
  select i.id, i.role, e.nom, c.nom, p.nom, p.prenom
  from public.invitations i
  join public.etablissements e on e.id = i.etablissement_id
  left join public.classes c on c.id = i.classe_id and c.etablissement_id = i.etablissement_id
  left join public.profiles p on p.id = i.eleve_id and p.etablissement_id = i.etablissement_id
                            and p.role = 'eleve' and p.actif
  where i.code = p_code and i.actif and i.created_at > now() - interval '168 hours'
    and (i.role <> 'parent' or p.id is not null)
    and (i.classe_id is null or c.id is not null)
$$;

-- Appel réservé au serveur, après la création du compte Auth.
-- Le profil, son rattachement et la consommation du code partagent une transaction.
create function public.finaliser_invitation(
  p_code text, p_utilisateur uuid, p_nom text, p_prenom text, p_email text
)
returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  v_invitation public.invitations;
  v_annee uuid;
begin
  select * into v_invitation from public.invitations
  where code = p_code and actif and created_at > now() - interval '168 hours'
  for update;
  if not found then
    raise exception 'Code d’invitation invalide, expiré ou déjà utilisé';
  end if;

  if v_invitation.role = 'eleve' and v_invitation.classe_id is not null then
    select a.id into v_annee
    from public.annees_scolaires a
    join public.classes c on c.annee_scolaire_id = a.id and c.etablissement_id = a.etablissement_id
    where c.id = v_invitation.classe_id and a.etablissement_id = v_invitation.etablissement_id and a.est_active;
    if not found then
      raise exception 'Cette classe ne relève pas de l’année active de l’établissement';
    end if;
  end if;

  if v_invitation.role = 'parent' and not exists (
    select 1 from public.profiles
    where id = v_invitation.eleve_id and etablissement_id = v_invitation.etablissement_id
      and role = 'eleve' and actif
  ) then
    raise exception 'L’élève lié à cette invitation est indisponible';
  end if;

  insert into public.profiles (id, etablissement_id, role, nom, prenom, email)
  values (p_utilisateur, v_invitation.etablissement_id, v_invitation.role, p_nom, p_prenom, p_email);

  if v_annee is not null then
    insert into public.inscriptions (eleve_id, classe_id, annee_scolaire_id)
    values (p_utilisateur, v_invitation.classe_id, v_annee);
  end if;
  if v_invitation.role = 'parent' then
    insert into public.liens_parents_eleves (parent_id, eleve_id)
    values (p_utilisateur, v_invitation.eleve_id);
  end if;
  if v_invitation.role <> 'eleve' then
    update public.invitations set actif = false where id = v_invitation.id;
  end if;
end;
$$;

revoke execute on function public.finaliser_invitation(text,uuid,text,text,text)
from public, anon, authenticated;
grant execute on function public.finaliser_invitation(text,uuid,text,text,text) to service_role;
revoke update on public.invitations from public, anon, authenticated;

-- L’historique ne permet pas de savoir quels anciens codes individuels ont servi.
update public.invitations set actif = false
where actif and role <> 'eleve' and char_length(code) < 24;
