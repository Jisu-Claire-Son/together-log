-- 함께 기록: 초기 스키마
-- 가족·아기, 구성원, 초대, 기록. 모든 데이터는 가족 단위로 공유된다.

create extension if not exists pgcrypto;

-- 가족(= 아기 1명). 분유 기본량·밤잠 기준·자주 쓰는 약은 가족 공통 기준이다.
create table public.families (
  id              uuid primary key default gen_random_uuid(),
  baby_name       text not null check (char_length(btrim(baby_name)) between 1 and 40),
  baby_birth      date,
  feed_default_ml int  not null default 160 check (feed_default_ml between 10 and 400),
  night_start     time not null default '19:00',
  night_end       time not null default '07:00',
  med_default     text not null default '' check (char_length(med_default) <= 40),
  created_by      uuid not null references auth.users(id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table public.members (
  family_id    uuid not null references public.families(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 20),
  color        text not null default '#2F5D8C',
  joined_at    timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (family_id, user_id)
);
create index members_user_idx on public.members(user_id);

create table public.invites (
  code       text primary key,
  family_id  uuid not null references public.families(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days'
);

-- 기록. id는 오프라인에서도 만들 수 있게 폰에서 정한다(uuid).
-- 지우기는 deleted_at을 채우는 방식이라 되돌리기와 오프라인 동기화가 단순하다.
create table public.records (
  id         uuid primary key,
  family_id  uuid not null references public.families(id) on delete cascade,
  kind       text not null check (kind in ('feed','food','sleep','diaper','med','temp')),
  at         timestamptz not null,          -- 기록 시각(수면은 시작 시각)
  end_at     timestamptz,                   -- 수면 끝난 시각. null이면 진행 중
  amount_ml  int  check (amount_ml between 0 and 1000),
  left_ml    int  check (left_ml between 0 and 1000),
  temp_c     numeric(3,1) check (temp_c between 30 and 45),
  temp_site  text check (temp_site in ('ear','armpit','forehead')),
  diaper     text check (diaper in ('pee','poo','both')),
  med_name   text check (char_length(med_name) <= 40),
  memo       text check (char_length(memo) <= 500),
  created_by uuid not null references auth.users(id),
  updated_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (end_at is null or end_at >= at)
);
create index records_family_at_idx on public.records(family_id, at desc);

-- 진행 중 수면 타이머는 가족당 1개. 거의 동시에 시작하면 먼저 저장된 것만 남는다.
create unique index records_one_running_sleep
  on public.records(family_id)
  where kind = 'sleep' and end_at is null and deleted_at is null;

-- 기록자·고친 사람은 서버가 정한다(폰에서 보낸 값을 믿지 않는다).
create or replace function public.records_stamp() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    new.updated_by := auth.uid();
    new.created_at := now();
    new.updated_at := now();
  else
    new.id         := old.id;
    new.family_id  := old.family_id;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    new.updated_by := auth.uid();
    new.updated_at := now();
  end if;
  return new;
end $$;
create trigger records_stamp before insert or update on public.records
  for each row execute function public.records_stamp();

create or replace function public.families_stamp() returns trigger
language plpgsql as $$
begin
  new.id := old.id;
  new.created_by := old.created_by;
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end $$;
create trigger families_stamp before update on public.families
  for each row execute function public.families_stamp();

-- 내가 이 가족 구성원인지
create or replace function public.is_member(fid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members where family_id = fid and user_id = auth.uid());
$$;

alter table public.families enable row level security;
alter table public.members  enable row level security;
alter table public.invites  enable row level security;
alter table public.records  enable row level security;

create policy families_read   on public.families for select using (public.is_member(id));
create policy families_update on public.families for update using (public.is_member(id)) with check (public.is_member(id));

create policy members_read on public.members for select using (public.is_member(family_id));
create policy members_self on public.members for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy invites_read on public.invites for select using (public.is_member(family_id));

create policy records_read   on public.records for select using (public.is_member(family_id));
create policy records_insert on public.records for insert with check (public.is_member(family_id));
create policy records_update on public.records for update using (public.is_member(family_id)) with check (public.is_member(family_id));
-- 실제 삭제는 막고 deleted_at으로만 지운다.

-- 구성원 색은 들어온 순서대로
create or replace function public.member_color(n int) returns text
language sql immutable as $$
  select (array['#2F5D8C','#A35418','#5B4E8C','#2E7D4F','#7A3E72','#8C4A2F'])[1 + (n % 6)];
$$;

-- 가족 만들기: 가족과 첫 구성원(나)을 한 번에
create or replace function public.create_family(p_baby_name text, p_baby_birth date, p_display_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare fid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into families(baby_name, baby_birth, created_by)
    values (btrim(p_baby_name), p_baby_birth, auth.uid()) returning id into fid;
  insert into members(family_id, user_id, display_name, color)
    values (fid, auth.uid(), btrim(p_display_name), member_color(0));
  return fid;
end $$;

-- 초대 링크 만들기(7일)
create or replace function public.create_invite(p_family uuid)
returns table(code text, expires_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare c text; alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; i int;
begin
  if not is_member(p_family) then raise exception 'not a member'; end if;
  loop
    c := '';
    for i in 1..8 loop
      c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from invites where invites.code = c);
  end loop;
  return query insert into invites(code, family_id, created_by)
    values (c, p_family, auth.uid()) returning invites.code, invites.expires_at;
end $$;

-- 초대 카드 내용(로그인 전에도 볼 수 있음). 코드를 아는 사람에게만 최소 정보를 준다.
create or replace function public.invite_info(p_code text)
returns table(baby_name text, baby_birth date, inviter text, member_count int, expired boolean)
language sql stable security definer set search_path = public as $$
  select f.baby_name, f.baby_birth,
         (select m.display_name from members m where m.family_id = i.family_id and m.user_id = i.created_by),
         (select count(*)::int from members m where m.family_id = i.family_id),
         i.expires_at < now()
  from invites i join families f on f.id = i.family_id
  where i.code = upper(p_code);
$$;

-- 초대 수락
create or replace function public.accept_invite(p_code text, p_display_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare inv invites; n int;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into inv from invites where code = upper(p_code);
  if not found then raise exception 'invite not found'; end if;
  if inv.expires_at < now() then raise exception 'invite expired'; end if;
  select count(*) into n from members where family_id = inv.family_id;
  insert into members(family_id, user_id, display_name, color)
    values (inv.family_id, auth.uid(), btrim(p_display_name), member_color(n))
    on conflict (family_id, user_id) do nothing;
  return inv.family_id;
end $$;

revoke all on function public.create_family(text, date, text) from public, anon;
revoke all on function public.create_invite(uuid)            from public, anon;
revoke all on function public.accept_invite(text, text)      from public, anon;
grant execute on function public.create_family(text, date, text) to authenticated;
grant execute on function public.create_invite(uuid)            to authenticated;
grant execute on function public.accept_invite(text, text)      to authenticated;
grant execute on function public.invite_info(text)              to anon, authenticated;

-- 실시간 반영
alter publication supabase_realtime add table public.records, public.families, public.members;
