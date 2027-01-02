-- Mikalo — chansons et calendrier lisibles seulement avec le code du groupe.
-- À exécuter en dernier, une fois la nouvelle version de l'app en ligne : les
-- anciennes versions ne pourront plus lire les chansons. Ré-exécutable.
-- L'accueil et les sorties restent publics.
create or replace function public.mikalo_lire_chansons(p_code text)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
begin
  if not mikalo_verifier(p_code) then raise exception 'Code du groupe incorrect'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'titre', titre, 'auteur', auteur, 'statut', statut,
      'tonalite', tonalite, 'mesure', mesure) order by titre), '[]')
    from mikalo_chansons);
end;
$$;

create or replace function public.mikalo_lire_chanson(p_code text, p_id uuid)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
begin
  if not mikalo_verifier(p_code) then raise exception 'Code du groupe incorrect'; end if;
  return (select to_jsonb(c) from mikalo_chansons c where id = p_id);
end;
$$;

create or replace function public.mikalo_lire_programmes(p_code text)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
begin
  if not mikalo_verifier(p_code) then raise exception 'Code du groupe incorrect'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(p) || jsonb_build_object('chansons', (
      select coalesce(jsonb_agg(l.chanson_id order by l.ordre), '[]')
      from mikalo_programme_chansons l where l.programme_id = p.id)) order by p.date_prog), '[]')
    from mikalo_programmes p);
end;
$$;

revoke all on function public.mikalo_lire_chansons(text)      from public;
revoke all on function public.mikalo_lire_chanson(text, uuid) from public;
revoke all on function public.mikalo_lire_programmes(text)    from public;
grant execute on function public.mikalo_lire_chansons(text)      to anon, authenticated;
grant execute on function public.mikalo_lire_chanson(text, uuid) to anon, authenticated;
grant execute on function public.mikalo_lire_programmes(text)    to anon, authenticated;

-- Fin de la lecture publique.
drop policy if exists "mikalo_chansons_lecture"   on public.mikalo_chansons;
drop policy if exists "mikalo_programmes_lecture" on public.mikalo_programmes;
drop policy if exists "mikalo_pc_lecture"         on public.mikalo_programme_chansons;
revoke all on public.mikalo_chansons, public.mikalo_programmes,
              public.mikalo_programme_chansons from anon, authenticated;

notify pgrst, 'reload schema';
