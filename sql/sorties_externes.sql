-- Mikalo — clips que Facebook refuse d'intégrer : format « externe » (ouverts
-- dans un nouvel onglet). À exécuter après sql/sorties_audio.sql. Ré-exécutable.
alter table public.mikalo_sorties drop constraint if exists mikalo_sorties_format_check;
alter table public.mikalo_sorties add constraint mikalo_sorties_format_check
  check (format in ('paysage', 'carre', 'portrait', 'externe'));

-- « Zaho Magneky », publié par TGC Officiel
insert into public.mikalo_sorties (type, format, titre, description, lien)
values ('clip', 'externe', 'Zaho Magneky', 'Reprise de TGC',
        'https://www.facebook.com/reel/1827518415034617')
on conflict (lien) do nothing;
