-- ─────────────────────────────────────────────────────────────────────────
-- Mikalo — photos modifiables depuis l'app (ajouter, supprimer, ordonner).
-- À exécuter après sql/sorties_audio.sql (réutilise ses tickets). Ré-exécutable.
-- ─────────────────────────────────────────────────────────────────────────

create table if not exists public.mikalo_photos (
  id         uuid        primary key default gen_random_uuid(),
  nom        text        not null unique check (nom ~ '^[a-z0-9.-]+$'),
  ordre      integer     not null,
  created_at timestamptz not null default now()
);
alter table public.mikalo_photos enable row level security;
drop policy if exists "mikalo_photos_lecture" on public.mikalo_photos;
create policy "mikalo_photos_lecture" on public.mikalo_photos
  for select to anon, authenticated using (true);
grant select on public.mikalo_photos to anon, authenticated;

-- Photos livrées avec l'app (src/assets/photos). Seulement si la table est
-- vide : une photo supprimée ne revient pas si on relance le script.
insert into public.mikalo_photos (nom, ordre)
select v.nom, v.ordre from (values
  ('958700386264582.jpg', 1),
  ('1582239993910615.jpg', 2),
  ('1525239532943995.jpg', 3),
  ('1525239529610662.jpg', 4),
  ('1525239526277329.jpg', 5),
  ('1525239522943996.jpg', 6),
  ('1523926276408654.jpg', 7),
  ('1107110228090263.jpg', 8),
  ('1106270741507545.jpg', 9),
  ('104624444893331.jpg', 10),
  ('104566428232466.jpg', 11)
) as v(nom, ordre)
where not exists (select 1 from public.mikalo_photos);

-- ── Fichiers : bucket public en lecture, JPEG, 5 Mo max ──────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mikalo-photos', 'mikalo-photos', true, 5242880, array['image/jpeg'])
on conflict (id) do update set public = true,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Envoi et suppression : seulement avec un ticket délivré contre le code.
drop policy if exists "mikalo_photos_envoi" on storage.objects;
create policy "mikalo_photos_envoi" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'mikalo-photos' and public.mikalo_ticket_valide(name));
drop policy if exists "mikalo_photos_voir" on storage.objects;
create policy "mikalo_photos_voir" on storage.objects for select to anon, authenticated
  using (bucket_id = 'mikalo-photos' and public.mikalo_ticket_valide(name));
drop policy if exists "mikalo_photos_suppression" on storage.objects;
create policy "mikalo_photos_suppression" on storage.objects for delete to anon, authenticated
  using (bucket_id = 'mikalo-photos' and public.mikalo_ticket_valide(name));

-- ── Fonctions ────────────────────────────────────────────────────────────
create or replace function public.mikalo_ajouter_photo(p_code text, p_nom text)
returns void
language plpgsql security definer set search_path = public, extensions
as $$
begin
  if not mikalo_verifier(p_code) then raise exception 'Code du groupe incorrect'; end if;
  delete from mikalo_tickets where nom = p_nom;  -- ticket consommé
  if not found then raise exception 'Envoi expiré, recommence'; end if;
  insert into mikalo_photos (nom, ordre)
  values (p_nom, (select coalesce(min(ordre), 1) - 1 from mikalo_photos));
end;
$$;

-- Renvoie le nom du fichier et ouvre un ticket pour que l'app l'efface.
create or replace function public.mikalo_supprimer_photo(p_code text, p_id uuid)
returns text
language plpgsql security definer set search_path = public, extensions
as $$
declare v_nom text;
begin
  if not mikalo_verifier(p_code) then raise exception 'Code du groupe incorrect'; end if;
  delete from mikalo_photos where id = p_id returning nom into v_nom;
  if v_nom is not null then
    insert into mikalo_tickets (nom) values (v_nom)
    on conflict (nom) do update set created_at = now();
  end if;
  return v_nom;
end;
$$;

create or replace function public.mikalo_photo_en_premier(p_code text, p_id uuid)
returns void
language plpgsql security definer set search_path = public, extensions
as $$
begin
  if not mikalo_verifier(p_code) then raise exception 'Code du groupe incorrect'; end if;
  update mikalo_photos set ordre = (select min(ordre) - 1 from mikalo_photos) where id = p_id;
end;
$$;

grant execute on function public.mikalo_ajouter_photo(text, text)    to anon, authenticated;
grant execute on function public.mikalo_supprimer_photo(text, uuid)  to anon, authenticated;
grant execute on function public.mikalo_photo_en_premier(text, uuid) to anon, authenticated;

notify pgrst, 'reload schema';
