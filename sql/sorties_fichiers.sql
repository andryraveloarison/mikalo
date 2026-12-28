-- Mikalo — autorise aussi les fichiers vidéo (clips lus dans l'app, ou audio
-- tiré d'une vidéo), 50 Mo max. À exécuter après sql/sorties_audio.sql.
-- L'envoi reste protégé par le code du groupe (tickets). Ré-exécutable.
update storage.buckets
set file_size_limit = 52428800, allowed_mime_types = array['audio/*', 'video/*']
where id = 'mikalo-audios';
