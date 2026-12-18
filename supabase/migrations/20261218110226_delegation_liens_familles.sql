alter table public.profiles
  add column peut_gerer_liens_familles boolean not null default false;

create function public.attribuer_gestion_liens_familles(p_profil uuid, p_autorise boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if public.current_profile_role() is distinct from 'direction' then
    raise exception 'Seule la direction peut attribuer cet accès.';
  end if;
  update public.profiles set peut_gerer_liens_familles = p_autorise
  where id = p_profil and role = 'professeur'
    and etablissement_id = public.current_etablissement_id()
    and (actif or not p_autorise);
  if not found then
    raise exception 'Ce membre du personnel est indisponible.';
  end if;
end;
$$;

create function public.etablissement_gestion_liens_familles()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select etablissement_id from public.profiles
  where id = (select auth.uid()) and actif
    and (role = 'direction' or (role = 'professeur' and peut_gerer_liens_familles))
$$;

create function public.lien_famille_de_etablissement(p_parent uuid, p_eleve uuid, p_actifs boolean)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles parent
    join public.profiles eleve on eleve.id = p_eleve and eleve.etablissement_id = parent.etablissement_id
    where parent.id = p_parent and parent.role = 'parent' and eleve.role = 'eleve'
      and parent.etablissement_id = (select public.etablissement_gestion_liens_familles())
      and (not p_actifs or (parent.actif and eleve.actif))
  )
$$;

create policy profils_familles_lecture_liens on public.profiles for select to authenticated
using (role in ('parent', 'eleve') and etablissement_id = (select public.etablissement_gestion_liens_familles()));

alter policy liens_select on public.liens_parents_eleves
using (
  parent_id = (select auth.uid())
  or eleve_id = (select auth.uid())
  or public.lien_famille_de_etablissement(parent_id, eleve_id, false)
);

alter policy liens_insert on public.liens_parents_eleves to authenticated
with check (public.lien_famille_de_etablissement(parent_id, eleve_id, true));

alter policy liens_update on public.liens_parents_eleves to authenticated
using ((select public.current_profile_role()) = 'direction' and public.lien_famille_de_etablissement(parent_id, eleve_id, false))
with check ((select public.current_profile_role()) = 'direction' and public.lien_famille_de_etablissement(parent_id, eleve_id, true));

alter policy liens_delete on public.liens_parents_eleves to authenticated
using (public.lien_famille_de_etablissement(parent_id, eleve_id, false));

revoke execute on function public.attribuer_gestion_liens_familles(uuid,boolean),
  public.etablissement_gestion_liens_familles(), public.lien_famille_de_etablissement(uuid,uuid,boolean) from public, anon;
grant execute on function public.attribuer_gestion_liens_familles(uuid,boolean),
  public.etablissement_gestion_liens_familles(), public.lien_famille_de_etablissement(uuid,uuid,boolean) to authenticated;
