alter table public.profiles
  add column peut_gerer_inscriptions boolean not null default false;

create function public.attribuer_gestion_inscriptions(p_profil uuid, p_autorise boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if public.current_profile_role() is distinct from 'direction' then
    raise exception 'Seule la direction peut attribuer cet accès.';
  end if;
  update public.profiles set peut_gerer_inscriptions = p_autorise
  where id = p_profil and role = 'professeur'
    and etablissement_id = public.current_etablissement_id()
    and (actif or not p_autorise);
  if not found then
    raise exception 'Ce membre du personnel est indisponible.';
  end if;
end;
$$;

create function public.etablissement_gestion_inscriptions()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select etablissement_id from public.profiles
  where id = (select auth.uid()) and actif
    and (role = 'direction' or (role = 'professeur' and peut_gerer_inscriptions))
$$;

create policy classes_lecture_inscriptions on public.classes for select to authenticated
using (etablissement_id = (select public.etablissement_gestion_inscriptions()));

create policy profils_eleves_lecture_inscriptions on public.profiles for select to authenticated
using (role = 'eleve' and etablissement_id = (select public.etablissement_gestion_inscriptions()));

alter policy inscriptions_select on public.inscriptions
using (
  eleve_id = (select auth.uid())
  or public.classe_etablissement_id(classe_id) = (select public.etablissement_gestion_inscriptions())
  or exists (select 1 from public.liens_parents_eleves l where l.eleve_id = inscriptions.eleve_id and l.parent_id = (select auth.uid()))
  or public.professeur_a_acces_classe(classe_id)
);

create function public.peut_inscrire_eleve(p_eleve uuid, p_classe uuid, p_annee uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.classes c
    join public.annees_scolaires a on a.id = c.annee_scolaire_id and a.etablissement_id = c.etablissement_id
    join public.profiles p on p.id = p_eleve and p.etablissement_id = c.etablissement_id
    where c.id = p_classe and a.id = p_annee and a.est_active and p.role = 'eleve' and p.actif
      and c.etablissement_id = (select public.etablissement_gestion_inscriptions())
  )
$$;

create policy inscriptions_insert_delegation on public.inscriptions for insert to authenticated
with check (public.peut_inscrire_eleve(eleve_id, classe_id, annee_scolaire_id));

create function public.changer_classe_inscription(p_inscription uuid, p_classe uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.inscriptions i
  set classe_id = p_classe
  where i.id = p_inscription
    and public.classe_etablissement_id(i.classe_id) = public.etablissement_gestion_inscriptions()
    and public.peut_inscrire_eleve(i.eleve_id, p_classe, i.annee_scolaire_id);
  if not found then
    raise exception 'Ce changement exige un élève actif et une classe de la même année active dans votre établissement.';
  end if;
end;
$$;

revoke execute on function public.attribuer_gestion_inscriptions(uuid,boolean),
  public.etablissement_gestion_inscriptions(), public.peut_inscrire_eleve(uuid,uuid,uuid),
  public.changer_classe_inscription(uuid,uuid) from public, anon;
grant execute on function public.attribuer_gestion_inscriptions(uuid,boolean),
  public.etablissement_gestion_inscriptions(), public.peut_inscrire_eleve(uuid,uuid,uuid),
  public.changer_classe_inscription(uuid,uuid) to authenticated;
