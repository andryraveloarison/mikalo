-- Mikalo — une description par photo. À exécuter après sql/photos.sql. Ré-exécutable.
alter table public.mikalo_photos add column if not exists description text not null default '';
alter table public.mikalo_photos drop constraint if exists mikalo_photos_description_check;
alter table public.mikalo_photos add constraint mikalo_photos_description_check
  check (length(description) <= 500);

create or replace function public.mikalo_decrire_photo(p_code text, p_id uuid, p_texte text)
returns void
language plpgsql security definer set search_path = public, extensions
as $$
begin
  if not mikalo_verifier(p_code) then raise exception 'Code du groupe incorrect'; end if;
  update mikalo_photos set description = trim(coalesce(p_texte, '')) where id = p_id;
  if not found then raise exception 'Photo introuvable'; end if;
end;
$$;
revoke all on function public.mikalo_decrire_photo(text, uuid, text) from public;
grant execute on function public.mikalo_decrire_photo(text, uuid, text) to anon, authenticated;

notify pgrst, 'reload schema';
