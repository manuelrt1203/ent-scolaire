alter table public.etablissements
  add column bulletin_lycee_titre text
    check (char_length(btrim(bulletin_lycee_titre)) between 1 and 100),
  add column bulletin_lycee_visa text
    check (char_length(bulletin_lycee_visa) <= 100),
  add column bulletin_lycee_afficher_evaluations boolean not null default true;
