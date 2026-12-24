
reset role;
\echo Préparation de deux classes de Terminale et de deux familles fictives
select id as annee from annees_scolaires where etablissement_id=:'etab' and est_active \gset
select classe_id as classe_a, matiere_id as discipline from matiere_classe where id=:'matiere' \gset
insert into classes(etablissement_id,annee_scolaire_id,nom,niveau,cycle)
values (:'etab',:'annee','Terminale B','Terminale','lycee') returning id as classe_b \gset
insert into matiere_classe(classe_id,matiere_id,annee_scolaire_id,coefficient)
values (:'classe_b',:'discipline',:'annee',4) returning id as matiere_b \gset
insert into affectations(professeur_id,matiere_classe_id) values (:'prof',:'matiere_b');
insert into auth.users(id) values (gen_random_uuid()) returning id as eleve_b \gset
insert into auth.users(id) values (gen_random_uuid()) returning id as parent_b \gset
insert into profiles(id,etablissement_id,role,nom,prenom,email) values
(:'eleve_b',:'etab','eleve','Pilote','Élève B','eleve-b@example.invalid'),
(:'parent_b',:'etab','parent','Pilote','Parent B','parent-b@example.invalid');
insert into inscriptions(eleve_id,classe_id,annee_scolaire_id) values (:'eleve_b',:'classe_b',:'annee');
insert into liens_parents_eleves(parent_id,eleve_id) values (:'parent_b',:'eleve_b');
insert into creneaux(matiere_classe_id,professeur_id,jour_semaine,heure_debut,heure_fin,salle)
values (:'matiere',:'prof',2,'08:00','09:00','A1') returning id as creneau_a \gset
insert into creneaux(matiere_classe_id,professeur_id,jour_semaine,heure_debut,heure_fin,salle)
values (:'matiere_b',:'prof',2,'11:00','12:00','B1') returning id as creneau_b \gset
select jsonb_agg(jsonb_build_object('eleve_id',eleve_id,'statut',case when eleve_id=:'eleve' then 'absence' else 'present' end)) as presences
from inscriptions where classe_id=:'classe_a' and annee_scolaire_id=:'annee' \gset

\echo Déplacement ponctuel et vérification de la classe destinataire
set role authenticated;
select set_config('request.jwt.claim.sub', :'direction',false);
select attribuer_gestion_emploi_du_temps(:'agent',true);
select set_config('request.jwt.claim.sub', :'agent',false);
select planifier_exception_creneau(:'creneau_a','2025-09-02','modifier','10:00','11:00','A2');
select set_config('request.jwt.claim.sub', :'parent',false);
select 1/((count(*)=1)::int) from exceptions_creneaux
where creneau_id=:'creneau_a' and date='2025-09-02' and heure_debut='10:00' and salle='A2';
select 1/((count(*)=1)::int) from creneaux where id=:'creneau_a' and heure_debut='08:00' and salle='A1';
select 1/((count(*)=0)::int) from exceptions_creneaux where creneau_id=:'creneau_a' and date='2025-09-09';
select 1/((count(*)=1)::int) from notifications where destinataire_id=:'parent' and titre='Horaire ponctuel modifié';
select set_config('request.jwt.claim.sub', :'parent_b',false);
select 1/((count(*)=0)::int) from exceptions_creneaux where creneau_id=:'creneau_a';
select 1/((count(*)=0)::int) from notifications where destinataire_id=:'parent_b' and titre='Horaire ponctuel modifié';
select 1/((count(*)=1)::int) from creneaux where id=:'creneau_b' and heure_debut='11:00';

\echo Appel après déplacement et traitement du justificatif
select set_config('request.jwt.claim.sub', :'prof',false);
select enregistrer_appel_seance(:'creneau_a','2025-09-02',0,:'presences');
select id as absence from vie_scolaire_evenements
where creneau_id=:'creneau_a' and eleve_id=:'eleve' and date='2025-09-02' and type='absence' \gset
reset role;
select :'absence'||'/photo.jpg' as photo, :'absence'||'/piece.pdf' as pdf \gset
insert into storage.objects(id,bucket_id,name,owner_id) values
(gen_random_uuid(),'vie-scolaire-justificatifs',:'photo',:'parent'),
(gen_random_uuid(),'vie-scolaire-justificatifs',:'pdf',:'parent');
set role authenticated;
select set_config('request.jwt.claim.sub', :'parent',false);
select ajouter_justificatif_absence(:'absence', :'photo');
select 1/((count(*)=1)::int) from vie_scolaire_evenements
where id=:'absence' and not justifie and justificatif_chemin=:'photo' and justificatif_motif_refus is null;
select set_config('request.jwt.claim.sub', :'direction',false);
select attribuer_examen_justificatifs(:'agent',true);
select set_config('request.jwt.claim.sub', :'agent',false);
select examiner_justificatif(:'absence', :'photo', 'Photo illisible');
select set_config('request.jwt.claim.sub', :'parent',false);
select 1/((count(*)=1)::int) from notifications where destinataire_id=:'parent' and titre='Justificatif refusé';
select ajouter_justificatif_absence(:'absence', :'pdf');
select set_config('request.jwt.claim.sub', :'agent',false);
select examiner_justificatif(:'absence', :'pdf', null);
select set_config('request.jwt.claim.sub', :'parent',false);
select 1/((count(*)=1)::int) from vie_scolaire_evenements where id=:'absence' and justifie and justificatif_chemin=:'pdf';
select 1/((count(*)=1)::int) from notifications where destinataire_id=:'parent' and titre='Justificatif validé';
select set_config('request.jwt.claim.sub', :'parent_b',false);
select 1/((count(*)=0)::int) from vie_scolaire_evenements where id=:'absence';
\echo Recette locale du planning, de l’appel et des justificatifs réussie.
