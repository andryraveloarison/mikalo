-- ─────────────────────────────────────────────────────────────────────────
-- Mikalo — audios des sorties : vrais fichiers son, sans vidéo.
-- À exécuter APRÈS sql/schema.sql et sql/sorties.sql. Ré-exécutable.
--
-- Envoi de fichiers : sans Supabase Auth, un bucket ouvert laisserait n'importe
-- qui y déposer des fichiers. Ici il faut un « ticket » (nom de fichier à usage
-- unique, valable 15 min) que seule la RPC protégée par le code délivre.
-- ─────────────────────────────────────────────────────────────────────────

-- ── Colonne audio ; le lien devient facultatif si un fichier est présent ──
alter table public.mikalo_sorties add column if not exists audio text;
alter table public.mikalo_sorties alter column lien drop not null;
alter table public.mikalo_sorties drop constraint if exists mikalo_sorties_source_check;
alter table public.mikalo_sorties add constraint mikalo_sorties_source_check
  check (lien is not null or audio is not null);
alter table public.mikalo_sorties drop constraint if exists mikalo_sorties_audio_check;
alter table public.mikalo_sorties add constraint mikalo_sorties_audio_check
  check (audio ~ '^[a-z0-9.-]+$');  -- nom du fichier dans le bucket

-- ── Corrections : Tantano et White Christmas sont des clips ──────────────
update public.mikalo_sorties set type = 'clip'
where type = 'audio' and audio is null
  and (lien like '%/videos/4071124013198722' or lien like '%/videos/656250795534769');

-- ── Bucket public en lecture, audio uniquement, 30 Mo max ────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mikalo-audios', 'mikalo-audios', true, 31457280, array['audio/*'])
on conflict (id) do update set public = true,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.mikalo_tickets (
  nom        text        primary key,
  created_at timestamptz not null default now()
);
alter table public.mikalo_tickets enable row level security;  -- aucune policy
revoke all on public.mikalo_tickets from anon, authenticated;

create or replace function public.mikalo_ticket_audio(p_code text, p_ext text)
returns text
language plpgsql security definer set search_path = public, extensions
as $$
declare v_nom text;
begin
  if not mikalo_verifier(p_code) then raise exception 'Code du groupe incorrect'; end if;
  if p_ext !~ '^[a-z0-9]{2,5}$' then raise exception 'Extension de fichier non reconnue'; end if;
  delete from mikalo_tickets where created_at < now() - interval '15 minutes';
  v_nom := gen_random_uuid() || '.' || p_ext;
  insert into mikalo_tickets (nom) values (v_nom);
  return v_nom;
end;
$$;

create or replace function public.mikalo_ticket_valide(p_nom text)
returns boolean
language sql security definer set search_path = public
as $$
  select exists (select 1 from mikalo_tickets
                 where nom = p_nom and created_at > now() - interval '15 minutes');
$$;

drop policy if exists "mikalo_audios_envoi" on storage.objects;
create policy "mikalo_audios_envoi" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'mikalo-audios' and public.mikalo_ticket_valide(name));

-- ── Enregistrement, avec le fichier audio ────────────────────────────────
create or replace function public.mikalo_enregistrer_sortie(p_code text, p_id uuid, p_data jsonb)
returns void
language plpgsql security definer set search_path = public, extensions
as $$
declare v_lien text := nullif(trim(p_data->>'lien'), '');
begin
  if not mikalo_verifier(p_code) then raise exception 'Code du groupe incorrect'; end if;
  if exists (select 1 from mikalo_sorties where lien = v_lien and id is distinct from p_id) then
    raise exception 'Ce lien est déjà dans les sorties';
  end if;
  if p_id is null then
    insert into mikalo_sorties (type, format, titre, description, lien, audio, date_sortie)
    values (p_data->>'type', coalesce(p_data->>'format', 'paysage'), trim(p_data->>'titre'),
            coalesce(p_data->>'description', ''), v_lien, nullif(p_data->>'audio', ''),
            nullif(p_data->>'date_sortie', '')::date);
  else
    update mikalo_sorties set
      type = p_data->>'type', format = coalesce(p_data->>'format', format), titre = trim(p_data->>'titre'),
      description = coalesce(p_data->>'description', ''), lien = v_lien,
      audio = nullif(p_data->>'audio', ''), date_sortie = nullif(p_data->>'date_sortie', '')::date
    where id = p_id;
    if not found then raise exception 'Sortie introuvable'; end if;
  end if;
end;
$$;

grant execute on function public.mikalo_ticket_audio(text, text) to anon, authenticated;
grant execute on function public.mikalo_ticket_valide(text)      to anon, authenticated;

notify pgrst, 'reload schema';
