alter table public.profiles
  add column peut_gerer_remises_bulletins boolean not null default false;

create function public.attribuer_gestion_remises_bulletins(p_profil uuid, p_autorise boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if public.current_profile_role() is distinct from 'direction' then
    raise exception 'Seule la direction peut attribuer cet accès.';
  end if;
  update public.profiles set peut_gerer_remises_bulletins = p_autorise
  where id = p_profil and role = 'professeur'
    and etablissement_id = public.current_etablissement_id()
    and (actif or not p_autorise);
  if not found then raise exception 'Ce membre du personnel est indisponible.'; end if;
end;
$$;

create function public.etablissement_gestion_remises()
returns uuid language sql stable security definer set search_path = ''
as $$
  select etablissement_id from public.profiles
  where id = (select auth.uid()) and actif
    and (role = 'direction' or (role = 'professeur' and peut_gerer_remises_bulletins))
$$;

create function public.bulletin_publie_pour_remise(p_inscription uuid, p_periode uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.inscriptions i
    join public.classes c on c.id = i.classe_id and c.annee_scolaire_id = i.annee_scolaire_id
    join public.periodes p on p.annee_scolaire_id = i.annee_scolaire_id
    join public.matiere_classe mc on mc.classe_id = c.id and mc.annee_scolaire_id = i.annee_scolaire_id
    join public.releves_notes r on r.matiere_classe_id = mc.id and r.periode_id = p.id
    join public.notes n on n.releve_id = r.id and n.eleve_id = i.eleve_id
    where i.id = p_inscription and p.id = p_periode
      and c.etablissement_id = (select public.etablissement_gestion_remises())
      and r.statut = 'publiee' and n.valeur is not null
  )
$$;

create function public.liste_remises_secretariat(p_periode uuid, p_classe uuid)
returns table(inscription_id uuid, nom text, prenom text, bulletin_disponible boolean, destinataire text, remis_le timestamptz)
language sql stable security definer set search_path = ''
as $$
  select i.id, e.nom, e.prenom, public.bulletin_publie_pour_remise(i.id, p_periode), r.destinataire, r.remis_le
  from public.inscriptions i
  join public.classes c on c.id = i.classe_id and c.annee_scolaire_id = i.annee_scolaire_id
  join public.periodes p on p.annee_scolaire_id = i.annee_scolaire_id
  join public.profiles e on e.id = i.eleve_id and e.etablissement_id = c.etablissement_id
  left join public.remises_bulletins r on r.inscription_id = i.id and r.periode_id = p.id
  where p.id = p_periode and c.id = p_classe
    and c.etablissement_id = (select public.etablissement_gestion_remises())
  order by e.nom, e.prenom, i.id
$$;

create policy classes_lecture_remises on public.classes for select to authenticated
using (etablissement_id = (select public.etablissement_gestion_remises()));

create function public.remise_dans_etablissement(p_inscription uuid, p_periode uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.inscriptions i
    join public.classes c on c.id = i.classe_id and c.annee_scolaire_id = i.annee_scolaire_id
    join public.periodes p on p.annee_scolaire_id = i.annee_scolaire_id
    where i.id = p_inscription and p.id = p_periode
      and c.etablissement_id = (select public.etablissement_gestion_remises())
  )
$$;

alter policy remises_bulletins_direction on public.remises_bulletins
using (public.remise_dans_etablissement(inscription_id, periode_id))
with check (public.bulletin_publie_pour_remise(inscription_id, periode_id));

revoke execute on function public.attribuer_gestion_remises_bulletins(uuid,boolean),
  public.etablissement_gestion_remises(), public.bulletin_publie_pour_remise(uuid,uuid),
  public.liste_remises_secretariat(uuid,uuid), public.remise_dans_etablissement(uuid,uuid) from public, anon;
grant execute on function public.attribuer_gestion_remises_bulletins(uuid,boolean),
  public.etablissement_gestion_remises(), public.bulletin_publie_pour_remise(uuid,uuid),
  public.liste_remises_secretariat(uuid,uuid), public.remise_dans_etablissement(uuid,uuid) to authenticated;
