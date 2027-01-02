# Mikalo

App du groupe a cappella Mikalo : **programme** (répétitions, concerts), **chansons**,
chansons **à apprendre**, et **solfa** à écrire et à écouter voix par voix.

Stack identique à `nakaiza` : React + TypeScript + Vite, Supabase, Docker, PWA.

## 1. Base de données (projet Supabase « kilalao »)

La base est partagée avec CCF_WEB et subLive ; toutes les tables Mikalo sont préfixées `mikalo_`.

1. Supabase → SQL Editor : exécuter `sql/schema.sql` (ré-exécutable).
2. Choisir le code du groupe (6 caractères minimum) :
   `select mikalo_definir_code('votre-code');` (même commande pour le changer)

3. Exécuter `sql/sorties.sql` : audios et clips publiés (pré-rempli avec les vidéos de la page Facebook).
4. Exécuter `sql/sorties_audio.sql` : envoi des fichiers son (bucket `mikalo-audios`, protégé par le code).
5. Exécuter `sql/sorties_externes.sql` : clips que Facebook refuse d'intégrer (format « S'ouvre à part »).
6. Exécuter `sql/sorties_fichiers.sql` : envoi de vidéos (clips lus dans l'app, 50 Mo max).
7. Exécuter `sql/photos.sql` : photos modifiables depuis l'app.
8. Exécuter `sql/chansons_audio.sql` : plusieurs audios titrés par chanson.
9. Exécuter `sql/programme_types.sql` : types Réunion, Prise de son et Clip.
10. Exécuter `sql/accueil.sql` : description du groupe modifiable depuis l'accueil.
11. Exécuter `sql/photos_descriptions.sql` : une description par photo.
12. Exécuter `sql/dates_sorties.sql` : date de chaque photo, et dates des sorties déjà publiées.
13. Exécuter `sql/espace_membres.sql` : chansons et calendrier réservés aux membres.

Accueil et sorties sont publics. Chansons, calendrier et modifications demandent le code, vérifié côté Postgres.

## 2. Lancer

```bash
cp .env.example .env   # URL + clé publishable de kilalao
npm install && npm run dev      # ou : docker compose up --build
```

Production : `docker build --target prod --build-arg VITE_SUPABASE_URL=… --build-arg VITE_SUPABASE_PUBLISHABLE_KEY=… -t mikalo .`

## 3. APK Android

Chaque push sur `main` fabrique l'APK (`.github/workflows/android.yml`) et le publie :
https://github.com/andryraveloarison/mikalo/releases/latest/download/mikalo.apk

Prérequis, une seule fois : Settings → Secrets and variables → Actions, ajouter
`VITE_SUPABASE_URL` et `VITE_SUPABASE_PUBLISHABLE_KEY` (mêmes valeurs que `.env`).

## 4. Site et PWA (Vercel)

Importer le dépôt dans Vercel et ajouter les variables `VITE_SUPABASE_URL` et
`VITE_SUPABASE_PUBLISHABLE_KEY`. Chaque push sur `main` met le site à jour.
iPhone : ouvrir le site dans Safari → Partager → « Sur l'écran d'accueil ».

## Notation du solfa

Une case = un temps.

| Écriture | Sens |
|---|---|
| `d r m f s l t` | notes ; altérations `di ri fi si li` (♯), `ra ma ta` (♭) |
| `d'` `s,` | octave au-dessus, en dessous |
| `-` | tenue de la note précédente |
| `d.r` / `d.r.m` | temps coupé en 2 / en 3 |
| `d;r.m` | quarts de temps (`;` s'affiche `,`) |
| vide, `0` | silence |

Ténor et basse sonnent une octave plus bas (réglable par voix).

Au clavier : Espace, Entrée, `:` ou `|` passe au temps suivant ; ↑ ↓ change de voix ; Ctrl+Z annule.
On peut aussi coller une ligne entière (`s | m : -.f | s : d'`) ou les paroles coupées par des tirets.

## Sorties et photos

Clip = lien Facebook ou YouTube, lu dans l'app. Audio = fichier son envoyé depuis l'app, sans vidéo.
Photos : ajout, suppression et ordre depuis l'app avec le code (table `mikalo_photos`, bucket `mikalo-photos`).
Pochettes : `src/assets/sorties/<id de la vidéo Facebook>.jpg`.
`python3 scripts/importer-images.py ~/Téléchargements/mikalo-images.json` range le lot venant de Facebook.

## Code

- `src/lib/solfa.ts` : notation, mise en mesures, placement des syllabes
- `src/lib/lecteur.ts` : lecture audio (Web Audio, sans fichier son)
- `src/components/SolfaGrille.tsx` : affichage de la grille
- `src/pages/EditeurSolfaPage.tsx` : éditeur
