# Recette d’un lycée pilote

Utiliser un établissement de test et des comptes fictifs. Relever pour chaque étape la date, le résultat et les écarts constatés.

| Étape | Vérification |
| --- | --- |
| Préparer l’établissement | Choisir le Congo-Brazzaville, créer une année active, deux classes de même niveau et une période. Faire confirmer le modèle de bulletin, les matières, les coefficients et les règles de calcul par le lycée pilote. |
| Inscrire et rattacher | Inscrire un élève par classe et rattacher un parent à chacun. Vérifier que chaque famille voit uniquement les données de son enfant. |
| Modifier le planning | Déplacer une séance pour une seule classe. Vérifier l’horaire chez le professeur et la famille concernée, puis contrôler la semaine suivante. |
| Faire l’appel et traiter une pièce | Signaler une absence. Déposer une photo puis, après refus motivé, un PDF de remplacement. Vérifier la notification et la validation. |
| Traiter les notes | Soumettre un relevé, le renvoyer avec un motif, le soumettre à nouveau puis le valider. Vérifier que la publication exige un compte Direction et que la famille ne voit le résultat qu’après publication. |
| Imprimer et remettre | Imprimer un bulletin depuis le secrétariat habilité, enregistrer sa remise au tuteur et vérifier le compteur de la classe. |
| Retirer un droit | Retirer le droit d’impression et vérifier que l’accès disparaît après actualisation et que le serveur refuse la lecture déléguée. Vérifier l’historique dans Personnel et accès. |

La commande `bash scripts/test-pilote-local.sh` rejoue les circuits PostgreSQL des bulletins, du planning, de l’appel et des justificatifs dans un conteneur Docker temporaire. Elle applique les migrations et utilise les données de test du dépôt. Les pièces sont représentées par des objets fictifs dans ce test. La recette web et la vérification sur téléphone se font dans les applications.

## Vérifier les justificatifs dans le navigateur

Avec Chromium installé, démarrer le site avec une API fictive, puis lancer la recette dans un second terminal.

```bash
VITE_SUPABASE_URL=https://pilote.test VITE_SUPABASE_ANON_KEY=cle-locale \
  npm run dev --workspace=apps/web -- --host 127.0.0.1 --port 5176
node scripts/recette/justificatifs-web.mjs
```

La recette génère un PNG et un PDF de test. Elle vérifie les fichiers envoyés, l’ouverture des liens et les changements d’état côté parent et direction. Les échanges Supabase sont simulés. Pour tester le stockage réel et le sélecteur de fichiers Android, utiliser un établissement de test sur le téléphone. La variable `CHROMIUM_PATH` permet d’indiquer un autre emplacement de Chromium.

## Vérifier Supabase Storage localement

Démarrer Supabase en local avec `npx supabase start`. Renseigner `ENT_TEST_SUPABASE_ANON_KEY` et `ENT_TEST_SUPABASE_SERVICE_KEY` avec les clés du projet local, puis lancer `npx tsx scripts/test-justificatif-absence.mjs`. Le script utilise par défaut `http://127.0.0.1:54321` et les comptes de test de `supabase/seed.sql`.

La recette vérifie les octets téléchargés à partir des liens signés et le refus d’accès pour un autre élève. Elle utilise la clé de service locale pour nettoyer les fichiers et l’absence qu’elle crée.
