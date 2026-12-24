
\echo Préparation des comptes et des inscriptions de test
select id as direction, etablissement_id as etab from profiles where role='direction' limit 1 \gset
select id as prof from profiles where role='professeur' limit 1 \gset
select i.id as inscription, i.eleve_id as eleve, p.id as periode, mc.id as matiere
from inscriptions i join periodes p on p.annee_scolaire_id=i.annee_scolaire_id
join matiere_classe mc on mc.classe_id=i.classe_id
join liens_parents_eleves l on l.eleve_id=i.eleve_id
order by p.ordre limit 1 \gset
select parent_id as parent from liens_parents_eleves where eleve_id=:'eleve' limit 1 \gset
insert into auth.users(id) values (gen_random_uuid()) returning id as agent \gset
insert into profiles(id,etablissement_id,role,nom,prenom,email)
values (:'agent',:'etab','professeur','Pilote','Secrétariat','secretariat@example.invalid');
insert into etablissements(nom) values ('Autre établissement fictif') returning id as autre_etab \gset
insert into auth.users(id) values (gen_random_uuid()) returning id as autre_direction \gset
insert into profiles(id,etablissement_id,role,nom,prenom,email)
values (:'autre_direction',:'autre_etab','direction','Pilote','Direction','autre@example.invalid');
insert into releves_notes(matiere_classe_id,periode_id,professeur_id,statut)
values (:'matiere',:'periode',:'prof','brouillon') returning id as releve \gset
insert into notes(releve_id,eleve_id,valeur) values (:'releve',:'eleve',15);

set role authenticated;
select set_config('request.jwt.claim.sub', :'direction',false);
select attribuer_examen_releves(:'agent',true);
select attribuer_impression_bulletins(:'agent',true);
select attribuer_gestion_remises_bulletins(:'agent',true);

\echo Soumission, renvoi, validation et publication
select set_config('request.jwt.claim.sub', :'prof',false);
select soumettre_releve(:'releve');
select set_config('request.jwt.claim.sub', :'agent',false);
select rejeter_releve(:'releve','Vérifier la moyenne');
select set_config('request.jwt.claim.sub', :'prof',false);
select soumettre_releve(:'releve');
select set_config('request.jwt.claim.sub', :'agent',false);
select valider_releve(:'releve');
select 1/((count(*)=0)::int) from v_bulletin
where eleve_id=:'eleve' and periode_id=:'periode' and statut='publiee';
select set_config('test.pilote.releve', :'releve',false);
do $$
begin
  perform publier_releve(current_setting('test.pilote.releve')::uuid);
  raise exception 'La publication par délégation doit être refusée';
exception when raise_exception then
  if sqlerrm <> 'Seule la direction peut publier un relevé' then raise; end if;
end
$$;
select set_config('request.jwt.claim.sub', :'direction',false);
select publier_releve(:'releve');

\echo Bulletin familial, impression, remise et isolation
select set_config('request.jwt.claim.sub', :'parent',false);
select 1/((count(*)=1)::int) from v_bulletin
where eleve_id=:'eleve' and periode_id=:'periode' and moyenne=15 and statut='publiee';
select set_config('request.jwt.claim.sub', :'agent',false);
select 1/((count(*)=1)::int) from v_bulletin
where eleve_id=:'eleve' and periode_id=:'periode' and moyenne=15 and statut='publiee';
insert into remises_bulletins(periode_id,inscription_id,destinataire)
values (:'periode',:'inscription','tuteur');
select 1/((count(*)=1)::int) from remises_bulletins
where periode_id=:'periode' and inscription_id=:'inscription' and destinataire='tuteur';
select set_config('request.jwt.claim.sub', :'autre_direction',false);
select 1/((count(*)=0)::int) from v_bulletin where eleve_id=:'eleve';
select 1/((count(*)=0)::int) from remises_bulletins where inscription_id=:'inscription';
select set_config('request.jwt.claim.sub', :'direction',false);
select attribuer_impression_bulletins(:'agent',false);
select set_config('request.jwt.claim.sub', :'agent',false);
select 1/((count(*)=0)::int) from v_bulletin where eleve_id=:'eleve';
\echo Recette locale du circuit des bulletins réussie.
