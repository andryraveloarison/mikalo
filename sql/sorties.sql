-- ─────────────────────────────────────────────────────────────────────────
-- Mikalo — sorties du groupe (audios et clips publiés).
-- À exécuter APRÈS sql/schema.sql, dans le projet « kilalao ». Ré-exécutable.
-- ─────────────────────────────────────────────────────────────────────────

create table if not exists public.mikalo_sorties (
  id          uuid        primary key default gen_random_uuid(),
  type        text        not null check (type in ('audio', 'clip')),
  titre       text        not null check (trim(titre) <> ''),
  description text        not null default '',
  lien        text        not null unique check (lien ~* '^https?://'),
  format      text        not null default 'paysage' check (format in ('paysage', 'carre', 'portrait')),
  date_sortie date,
  created_at  timestamptz not null default now()
);

alter table public.mikalo_sorties enable row level security;
drop policy if exists "mikalo_sorties_lecture" on public.mikalo_sorties;
create policy "mikalo_sorties_lecture" on public.mikalo_sorties
  for select to anon, authenticated using (true);
grant select on public.mikalo_sorties to anon, authenticated;

create or replace function public.mikalo_enregistrer_sortie(p_code text, p_id uuid, p_data jsonb)
returns void
language plpgsql security definer set search_path = public, extensions
as $$
begin
  if not mikalo_verifier(p_code) then raise exception 'Code du groupe incorrect'; end if;
  if exists (select 1 from mikalo_sorties where lien = trim(p_data->>'lien') and id is distinct from p_id) then
    raise exception 'Ce lien est déjà dans les sorties';
  end if;
  if p_id is null then
    insert into mikalo_sorties (type, format, titre, description, lien, date_sortie)
    values (p_data->>'type', coalesce(p_data->>'format', 'paysage'), trim(p_data->>'titre'), coalesce(p_data->>'description', ''),
            trim(p_data->>'lien'), nullif(p_data->>'date_sortie', '')::date);
  else
    update mikalo_sorties set
      type = p_data->>'type', format = coalesce(p_data->>'format', format), titre = trim(p_data->>'titre'),
      description = coalesce(p_data->>'description', ''), lien = trim(p_data->>'lien'),
      date_sortie = nullif(p_data->>'date_sortie', '')::date
    where id = p_id;
    if not found then raise exception 'Sortie introuvable'; end if;
  end if;
end;
$$;

create or replace function public.mikalo_supprimer_sortie(p_code text, p_id uuid)
returns void
language plpgsql security definer set search_path = public, extensions
as $$
begin
  if not mikalo_verifier(p_code) then raise exception 'Code du groupe incorrect'; end if;
  delete from mikalo_sorties where id = p_id;
end;
$$;

grant execute on function public.mikalo_enregistrer_sortie(text, uuid, jsonb) to anon, authenticated;
grant execute on function public.mikalo_supprimer_sortie(text, uuid)          to anon, authenticated;

-- ── Vidéos relevées sur la page Facebook Mikalo ──────────────────────────
-- N'est inséré que si la table est vide (une suppression n'est jamais annulée).
-- Du plus récent au plus ancien ; dates exactes à compléter dans l'app.
insert into public.mikalo_sorties (type, format, titre, description, lien, created_at)
select v.type, v.format, v.titre, v.description, 'https://www.facebook.com/100063738895070/videos/' || v.video,
       now() - v.rang * interval '1 second'
from (values
  (1, 'audio', 'portrait', 'Mirary Chrismasy Sambatra', '',                        '3084232455092483'),
  (2, 'clip',  'paysage',  'Tantano',                   'Antsa an''i Kristy',       '4071124013198722'),
  (3, 'audio', 'portrait', 'Ndao hihira',               'Reprise de Bessa',        '1035036592049042'),
  (4, 'clip',  'carre',    'Santa''s coming for us',    '',                        '1641252993935707'),
  (5, 'audio', 'paysage',  'S''il suffisait d''aimer',  'Reprise de Céline Dion',  '833494432043681'),
  (6, 'clip',  'paysage',  'White Christmas',           'Reprise',                 '656250795534769'),
  (7, 'clip',  'paysage',  'Noël en Chœur',             '',                        '1266513070380678')
) as v(rang, type, format, titre, description, video)
where not exists (select 1 from public.mikalo_sorties);

notify pgrst, 'reload schema';
