-- Mikalo — une date par photo, et dates des sorties déjà publiées.
-- À exécuter après sql/photos_descriptions.sql. Ré-exécutable : ne remplace
-- jamais une date déjà saisie.
alter table public.mikalo_photos add column if not exists date_photo date;

create or replace function public.mikalo_modifier_photo(p_code text, p_id uuid, p_date date, p_texte text)
returns void
language plpgsql security definer set search_path = public, extensions
as $$
begin
  if not mikalo_verifier(p_code) then raise exception 'Code du groupe incorrect'; end if;
  update mikalo_photos set date_photo = p_date, description = trim(coalesce(p_texte, '')) where id = p_id;
  if not found then raise exception 'Photo introuvable'; end if;
end;
$$;
revoke all on function public.mikalo_modifier_photo(text, uuid, date, text) from public;
grant execute on function public.mikalo_modifier_photo(text, uuid, date, text) to anon, authenticated;

-- Dates de publication relevées sur la page Facebook (heure de Madagascar).
update public.mikalo_sorties s set date_sortie = v.jour
from (values
  ('656250795534769',  date '2021-12-24'),  -- White Christmas
  ('833494432043681',  date '2024-07-26'),  -- S'il suffisait d'aimer
  ('1641252993935707', date '2024-12-25'),  -- Santa's coming for us
  ('1035036592049042', date '2025-11-08'),  -- Ndao hihira
  ('4071124013198722', date '2025-11-14'),  -- Tantano
  ('3084232455092483', date '2025-12-25'),  -- Midera anio ry mino
  ('1827518415034617', date '2026-12-01')   -- Zaho magneky
) as v(video, jour)
where s.date_sortie is null and s.lien like '%/' || v.video;

update public.mikalo_photos p set date_photo = v.jour
from (values
  ('104566428232466.jpg',  date '2020-12-25'),
  ('958700386264582.jpg',  date '2024-06-14'),
  ('1106270741507545.jpg', date '2024-12-24')
) as v(nom, jour)
where p.date_photo is null and p.nom = v.nom;

notify pgrst, 'reload schema';
