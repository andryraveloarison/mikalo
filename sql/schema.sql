-- ─────────────────────────────────────────────────────────────────────────
-- Mikalo — schéma Supabase, à exécuter dans le projet « kilalao »
-- (Supabase → SQL Editor). Idempotent : peut être ré-exécuté.
--
-- Tout est préfixé `mikalo_` : la base est partagée avec CCF_WEB et subLive,
-- aucune de leurs tables n'est touchée.
--
--   • Lecture : publique (clé publishable).
--   • Écriture : UNIQUEMENT via les RPC, qui vérifient le code du groupe.
--
-- APRÈS ce script, choisis le code du groupe (à lancer une fois, et à relancer
-- pour le changer) :
--     select mikalo_definir_code('votre-code-secret');
-- ─────────────────────────────────────────────────────────────────────────

create extension if not exists pgcrypto with schema extensions;

-- ── Tables ───────────────────────────────────────────────────────────────
create table if not exists public.mikalo_chansons (
  id          uuid        primary key default gen_random_uuid(),
  titre       text        not null check (trim(titre) <> ''),
  auteur      text        not null default '',
  statut      text        not null default 'a_apprendre'
                          check (statut in ('a_apprendre', 'en_cours', 'acquise')),
  tonalite    text        not null default 'C',      -- « Do = C »
  mesure      text        not null default '4/4',
  tempo       integer     not null default 80 check (tempo between 20 and 300),
  paroles     text        not null default '',
  notes       text        not null default '',
  lien        text        not null default '',       -- enregistrement de référence
  solfa       jsonb,                                 -- voir src/lib/solfa.ts
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.mikalo_programmes (
  id          uuid        primary key default gen_random_uuid(),
  titre       text        not null check (trim(titre) <> ''),
  type        text        not null default 'repetition'
                          check (type in ('repetition', 'concert')),
  date_prog   date        not null,
  heure       text        not null default '',
  lieu        text        not null default '',
  notes       text        not null default '',
  created_at  timestamptz not null default now()
);

create table if not exists public.mikalo_programme_chansons (
  programme_id uuid    not null references public.mikalo_programmes(id) on delete cascade,
  chanson_id   uuid    not null references public.mikalo_chansons(id)   on delete cascade,
  ordre        integer not null,
  primary key (programme_id, chanson_id)
);
create index if not exists mikalo_pc_chanson_idx on public.mikalo_programme_chansons (chanson_id);

create table if not exists public.mikalo_admin (
  id         integer primary key default 1 check (id = 1),
  code_hash  text    not null
);

-- ── RLS : lecture seule pour le client ───────────────────────────────────
alter table public.mikalo_chansons           enable row level security;
alter table public.mikalo_programmes         enable row level security;
alter table public.mikalo_programme_chansons enable row level security;
alter table public.mikalo_admin              enable row level security;  -- aucune policy

drop policy if exists "mikalo_chansons_lecture" on public.mikalo_chansons;
create policy "mikalo_chansons_lecture" on public.mikalo_chansons
  for select to anon, authenticated using (true);
drop policy if exists "mikalo_programmes_lecture" on public.mikalo_programmes;
create policy "mikalo_programmes_lecture" on public.mikalo_programmes
  for select to anon, authenticated using (true);
drop policy if exists "mikalo_pc_lecture" on public.mikalo_programme_chansons;
create policy "mikalo_pc_lecture" on public.mikalo_programme_chansons
  for select to anon, authenticated using (true);

-- Sauf si sql/espace_membres.sql a réservé la lecture aux membres.
do $$
begin
  if to_regprocedure('public.mikalo_lire_chansons(text)') is null then
    grant select on public.mikalo_chansons, public.mikalo_programmes,
                    public.mikalo_programme_chansons to anon, authenticated;
  end if;
end;
$$;
revoke all on public.mikalo_admin from anon, authenticated;

-- ── Code du groupe ───────────────────────────────────────────────────────
create or replace function public.mikalo_definir_code(p_code text)
returns void
language plpgsql security definer set search_path = public, extensions
as $$
begin
  if length(coalesce(p_code, '')) < 6 then
    raise exception 'Code trop court (6 caractères minimum)';
  end if;
  insert into mikalo_admin (id, code_hash) values (1, crypt(p_code, gen_salt('bf')))
  on conflict (id) do update set code_hash = excluded.code_hash;
end;
$$;

create or replace function public.mikalo_verifier(p_code text)
returns boolean
language sql security definer set search_path = public, extensions
as $$
  select exists (
    select 1 from mikalo_admin where code_hash = crypt(coalesce(p_code, ''), code_hash)
  );
$$;

-- ── Chansons ─────────────────────────────────────────────────────────────
-- p_id null → création. Seules les clés présentes dans p_data sont modifiées.
-- Si p_data contient `updated_at`, on refuse d'écraser une version plus récente.
create or replace function public.mikalo_enregistrer_chanson(p_code text, p_id uuid, p_data jsonb)
returns public.mikalo_chansons
language plpgsql security definer set search_path = public, extensions
as $$
declare r mikalo_chansons;
begin
  if not mikalo_verifier(p_code) then raise exception 'Code du groupe incorrect'; end if;

  if p_id is null then
    insert into mikalo_chansons (titre) values (trim(coalesce(p_data->>'titre', '')))
    returning * into r;
  else
    select * into r from mikalo_chansons where id = p_id for update;
    if not found then raise exception 'Chanson introuvable'; end if;
    if p_data ? 'updated_at' and (p_data->>'updated_at')::timestamptz <> r.updated_at then
      raise exception 'Cette chanson a été modifiée par quelqu''un d''autre entre-temps';
    end if;
  end if;

  update mikalo_chansons set
    titre      = trim(coalesce(p_data->>'titre', titre)),
    auteur     = coalesce(p_data->>'auteur', auteur),
    statut     = coalesce(p_data->>'statut', statut),
    tonalite   = coalesce(p_data->>'tonalite', tonalite),
    mesure     = coalesce(p_data->>'mesure', mesure),
    tempo      = coalesce((p_data->>'tempo')::integer, tempo),
    paroles    = coalesce(p_data->>'paroles', paroles),
    notes      = coalesce(p_data->>'notes', notes),
    lien       = coalesce(p_data->>'lien', lien),
    solfa      = case when p_data ? 'solfa' then nullif(p_data->'solfa', 'null'::jsonb) else solfa end,
    updated_at = clock_timestamp()
  where id = r.id
  returning * into r;
  return r;
end;
$$;

create or replace function public.mikalo_supprimer_chanson(p_code text, p_id uuid)
returns void
language plpgsql security definer set search_path = public, extensions
as $$
begin
  if not mikalo_verifier(p_code) then raise exception 'Code du groupe incorrect'; end if;
  delete from mikalo_chansons where id = p_id;
end;
$$;

-- ── Programmes (p_chansons = ids dans l'ordre de passage) ────────────────
create or replace function public.mikalo_enregistrer_programme(
  p_code text, p_id uuid, p_data jsonb, p_chansons uuid[])
returns uuid
language plpgsql security definer set search_path = public, extensions
as $$
declare v_id uuid := p_id;
begin
  if not mikalo_verifier(p_code) then raise exception 'Code du groupe incorrect'; end if;

  if v_id is null then
    insert into mikalo_programmes (titre, type, date_prog, heure, lieu, notes)
    values (trim(p_data->>'titre'), p_data->>'type', (p_data->>'date_prog')::date,
            coalesce(p_data->>'heure', ''), coalesce(p_data->>'lieu', ''), coalesce(p_data->>'notes', ''))
    returning id into v_id;
  else
    update mikalo_programmes set
      titre = trim(p_data->>'titre'), type = p_data->>'type',
      date_prog = (p_data->>'date_prog')::date, heure = coalesce(p_data->>'heure', ''),
      lieu = coalesce(p_data->>'lieu', ''), notes = coalesce(p_data->>'notes', '')
    where id = v_id;
    if not found then raise exception 'Programme introuvable'; end if;
  end if;

  delete from mikalo_programme_chansons where programme_id = v_id;
  insert into mikalo_programme_chansons (programme_id, chanson_id, ordre)
  select v_id, c.id, c.ordre
  from unnest(coalesce(p_chansons, '{}')) with ordinality as c(id, ordre);
  return v_id;
end;
$$;

create or replace function public.mikalo_supprimer_programme(p_code text, p_id uuid)
returns void
language plpgsql security definer set search_path = public, extensions
as $$
begin
  if not mikalo_verifier(p_code) then raise exception 'Code du groupe incorrect'; end if;
  delete from mikalo_programmes where id = p_id;
end;
$$;

-- ── Droits d'exécution ───────────────────────────────────────────────────
-- Supabase accorde par défaut EXECUTE à anon sur toute nouvelle fonction :
-- il faut le retirer explicitement pour mikalo_definir_code, sinon n'importe
-- qui pourrait changer le code du groupe.
revoke all on function public.mikalo_definir_code(text) from public, anon, authenticated;

grant execute on function public.mikalo_verifier(text)                                       to anon, authenticated;
grant execute on function public.mikalo_enregistrer_chanson(text, uuid, jsonb)               to anon, authenticated;
grant execute on function public.mikalo_supprimer_chanson(text, uuid)                        to anon, authenticated;
grant execute on function public.mikalo_enregistrer_programme(text, uuid, jsonb, uuid[])     to anon, authenticated;
grant execute on function public.mikalo_supprimer_programme(text, uuid)                      to anon, authenticated;

notify pgrst, 'reload schema';
