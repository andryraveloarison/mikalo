-- Mikalo — types de dates : réunion, prise de son et clip en plus.
-- À exécuter après sql/schema.sql. Ré-exécutable.
alter table public.mikalo_programmes drop constraint if exists mikalo_programmes_type_check;
alter table public.mikalo_programmes add constraint mikalo_programmes_type_check
  check (type in ('repetition', 'concert', 'reunion', 'prise_son', 'clip'));
