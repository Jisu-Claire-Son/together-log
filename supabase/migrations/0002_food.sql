-- 0002: 이유식·유아식 양과 재료, 유아식 종류, 가족이 추가한 재료
-- Supabase SQL Editor에서 0001 다음에 한 번 실행한다. 여러 번 실행해도 괜찮다.

-- 유아식(meal) 종류 추가
alter table public.records drop constraint if exists records_kind_check;
alter table public.records add constraint records_kind_check
  check (kind in ('feed','food','meal','sleep','diaper','med','temp'));

-- 먹은 양(g)과 재료
alter table public.records add column if not exists amount_g int;
alter table public.records add column if not exists ingredients text[];
alter table public.records drop constraint if exists records_amount_g_check;
alter table public.records add constraint records_amount_g_check check (amount_g between 0 and 2000);
alter table public.records drop constraint if exists records_ingredients_check;
alter table public.records add constraint records_ingredients_check
  check (ingredients is null or cardinality(ingredients) <= 30);

-- 가족이 직접 추가한 재료(가족 모두 같이 씀)
alter table public.families add column if not exists ingredients text[] not null default '{}';
alter table public.families drop constraint if exists families_ingredients_check;
alter table public.families add constraint families_ingredients_check
  check (cardinality(ingredients) <= 60);
