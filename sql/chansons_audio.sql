-- Mikalo — plusieurs audios par chanson, chacun avec un titre (Complet,
-- Soprano, Basse…), à écouter avec les paroles ou le solfa.
-- À exécuter après sql/sorties_audio.sql : même bucket, même protection.
-- Ré-exécutable.

-- audios = [{ "titre": "Soprano", "fichier": "<nom dans le bucket>.mp3" }, …]
alter table public.mikalo_chansons add column if not exists audios jsonb not null default '[]';

-- Reprise d'une première version de ce script (un seul audio par chanson).
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'mikalo_chansons' and column_name = 'audio') then
    execute $q$update public.mikalo_chansons
      set audios = jsonb_build_array(jsonb_build_object('titre', 'Complet', 'fichier', audio))
      where audio is not null and audios = '[]'$q$;
    alter table public.mikalo_chansons drop column audio;
  end if;
end;
$$;

create or replace function public.mikalo_audios_valides(p jsonb)
returns boolean
language sql immutable
as $$
  select case when jsonb_typeof(p) <> 'array' then false else not exists (
    select 1 from jsonb_array_elements(p) a
    where coalesce(trim(a->>'titre'), '') = '' or coalesce(a->>'fichier', '') !~ '^[a-z0-9.-]+$'
  ) end;
$$;
alter table public.mikalo_chansons drop constraint if exists mikalo_chansons_audios_check;
alter table public.mikalo_chansons add constraint mikalo_chansons_audios_check
  check (public.mikalo_audios_valides(audios));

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
    audios     = coalesce(p_data->'audios', audios),
    updated_at = clock_timestamp()
  where id = r.id
  returning * into r;
  return r;
end;
$$;

notify pgrst, 'reload schema';
