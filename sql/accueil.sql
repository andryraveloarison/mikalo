-- Mikalo — description du groupe (page d'accueil), modifiable depuis l'app.
-- À exécuter après sql/schema.sql. Ré-exécutable.
create table if not exists public.mikalo_groupe (
  id          boolean     primary key default true check (id),  -- une seule ligne
  description text        not null check (length(trim(description)) between 1 and 3000),
  updated_at  timestamptz not null default now()
);
alter table public.mikalo_groupe enable row level security;
drop policy if exists "mikalo_groupe_lecture" on public.mikalo_groupe;
create policy "mikalo_groupe_lecture" on public.mikalo_groupe
  for select to anon, authenticated using (true);
revoke all on public.mikalo_groupe from anon, authenticated;
grant select on public.mikalo_groupe to anon, authenticated;

create or replace function public.mikalo_enregistrer_description(p_code text, p_texte text)
returns void
language plpgsql security definer set search_path = public, extensions
as $$
begin
  if not mikalo_verifier(p_code) then raise exception 'Code du groupe incorrect'; end if;
  insert into mikalo_groupe (id, description) values (true, trim(p_texte))
  on conflict (id) do update set description = excluded.description, updated_at = now();
end;
$$;
revoke all on function public.mikalo_enregistrer_description(text, text) from public;
grant execute on function public.mikalo_enregistrer_description(text, text) to anon, authenticated;

notify pgrst, 'reload schema';
