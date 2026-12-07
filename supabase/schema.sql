-- SistersFit database schema
-- Run this once in Supabase → SQL Editor → New query → paste → Run.
-- Safe to re-run: it drops and recreates functions/policies, and only creates tables that don't exist.

create extension if not exists pgcrypto;

-- ───────────────────────── Tables ─────────────────────────

-- A group is one challenge (e.g. "SistersFit Challenge"). Members see each other's data.
create table if not exists public.groups (
  id          uuid primary key default gen_random_uuid(),
  name        text not null default 'SistersFit Challenge',
  invite_code text not null unique default upper(substr(md5(random()::text), 1, 6)),
  start_date  date not null default current_date,
  end_date    date not null default (current_date + 30),
  created_by  uuid references auth.users on delete set null,
  created_at  timestamptz not null default now(),
  constraint groups_dates check (end_date >= start_date and end_date - start_date <= 365)
);

-- One row per user (Profiles & Goals sheet).
create table if not exists public.profiles (
  id              uuid primary key references auth.users on delete cascade,
  email           text,
  name            text,
  group_id        uuid references public.groups on delete set null,
  age             int check (age between 10 and 100),
  sex             text check (sex in ('F', 'M')) default 'F',
  height_cm       numeric check (height_cm between 100 and 250),
  goal_type       text not null default 'Weight loss' check (goal_type in ('Weight loss', 'Maintain', 'Weight gain')),
  target_weight   numeric,
  weekly_goal     numeric check (weekly_goal between 0 and 2),
  activity_factor numeric not null default 1.55 check (activity_factor in (1.2, 1.375, 1.55, 1.725)),
  water_goal      numeric not null default 2.3,
  starting_weight numeric,
  avatar_color    text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- Daily Log sheet: one row per meal item, water drink or exercise.
create table if not exists public.log_entries (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles on delete cascade default auth.uid(),
  date          date not null,
  log_type      text not null check (log_type in ('Meal', 'Water', 'Exercise')),
  meal_activity text,
  details       text,
  quantity      numeric,
  calories      numeric,
  protein       numeric,
  carbs         numeric,
  fat           numeric,
  total_sugar   numeric,
  added_sugar   numeric,
  water_l       numeric,
  duration_min  numeric,
  burn_kcal     numeric,
  confirmed     boolean not null default true,
  notes         text,
  created_at    timestamptz not null default now()
);
create index if not exists log_entries_user_date on public.log_entries (user_id, date);

-- Weekly Progress sheet: one check-in per user per week (week starts Monday).
create table if not exists public.weekly_checkins (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles on delete cascade default auth.uid(),
  week_start date not null,
  weight     numeric,
  neck       numeric,
  chest      numeric,
  waist      numeric,
  abdomen    numeric,
  hips       numeric,
  arm        numeric,
  thigh      numeric,
  calf       numeric,
  completed  boolean not null default true,
  notes      text,
  created_at timestamptz not null default now(),
  unique (user_id, week_start)
);

-- Challenge Rules daily checklist: one row per user per day.
create table if not exists public.habit_logs (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references public.profiles on delete cascade default auth.uid(),
  date      date not null,
  meals     boolean not null default false,  -- 2 pts
  hydration boolean not null default false,  -- 1 pt
  workout   boolean not null default false,  -- 2 pts
  no_sugar  boolean not null default false,  -- 2 pts
  checkin   boolean not null default false,  -- 1 pt
  unique (user_id, date)
);

-- Weekly Profile Updates sheet: a frozen snapshot of the profile each week.
create table if not exists public.profile_snapshots (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles on delete cascade default auth.uid(),
  week_start      date not null,
  age             int,
  sex             text,
  height_cm       numeric,
  current_weight  numeric,
  goal_type       text,
  target_weight   numeric,
  weekly_goal     numeric,
  activity_factor numeric,
  bmr             numeric,
  tdee            numeric,
  calorie_target  numeric,
  protein_target  numeric,
  water_goal      numeric,
  notes           text,
  updated_at      timestamptz not null default now(),
  unique (user_id, week_start)
);

-- ───────────────────────── Helpers ─────────────────────────

create or replace function public.my_group_id()
returns uuid language sql stable security definer set search_path = public as $$
  select group_id from public.profiles where id = auth.uid()
$$;

-- True when uid is me, or a member of my group.
create or replace function public.can_see(uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select uid = auth.uid() or exists (
    select 1 from public.profiles p
    where p.id = uid and p.group_id is not null and p.group_id = public.my_group_id()
  )
$$;

-- Create a profile row automatically when someone signs up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, name)
  values (new.id, new.email, split_part(new.email, '@', 1))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ───────────────────────── Group RPCs ─────────────────────────

create or replace function public.create_group(p_name text, p_start date, p_end date)
returns public.groups language plpgsql security definer set search_path = public as $$
declare g public.groups;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  insert into public.groups (name, start_date, end_date, created_by)
  values (coalesce(nullif(trim(p_name), ''), 'SistersFit Challenge'), p_start, p_end, auth.uid())
  returning * into g;
  update public.profiles set group_id = g.id where id = auth.uid();
  return g;
end $$;

create or replace function public.join_group(p_code text)
returns public.groups language plpgsql security definer set search_path = public as $$
declare g public.groups;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into g from public.groups where invite_code = upper(trim(p_code));
  if g.id is null then raise exception 'No group found with that code'; end if;
  update public.profiles set group_id = g.id where id = auth.uid();
  return g;
end $$;

create or replace function public.leave_group()
returns void language sql security definer set search_path = public as $$
  update public.profiles set group_id = null where id = auth.uid()
$$;

grant execute on function public.create_group(text, date, date) to authenticated;
grant execute on function public.join_group(text) to authenticated;
grant execute on function public.leave_group() to authenticated;

-- ───────────────────────── Row Level Security ─────────────────────────

alter table public.groups            enable row level security;
alter table public.profiles          enable row level security;
alter table public.log_entries       enable row level security;
alter table public.weekly_checkins   enable row level security;
alter table public.habit_logs        enable row level security;
alter table public.profile_snapshots enable row level security;

-- groups: members can see and edit their group (name/dates). Creating goes through create_group().
drop policy if exists groups_select on public.groups;
create policy groups_select on public.groups for select to authenticated
  using (id = public.my_group_id());
drop policy if exists groups_update on public.groups;
create policy groups_update on public.groups for update to authenticated
  using (id = public.my_group_id()) with check (id = public.my_group_id());
revoke insert, delete on public.groups from authenticated, anon;
revoke update on public.groups from authenticated, anon;
grant update (name, start_date, end_date) on public.groups to authenticated;

-- profiles: see yourself + group mates; edit only yourself, and never group_id directly.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (public.can_see(id));
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
revoke insert, delete on public.profiles from authenticated, anon;
revoke update on public.profiles from authenticated, anon;
grant update (name, age, sex, height_cm, goal_type, target_weight, weekly_goal,
              activity_factor, water_goal, starting_weight, avatar_color)
  on public.profiles to authenticated;

-- Per-user tables: everyone in the group can read; only the owner can write.
do $$
declare t text;
begin
  foreach t in array array['log_entries', 'weekly_checkins', 'habit_logs', 'profile_snapshots'] loop
    execute format('drop policy if exists %1$s_select on public.%1$s', t);
    execute format('create policy %1$s_select on public.%1$s for select to authenticated using (public.can_see(user_id))', t);
    execute format('drop policy if exists %1$s_insert on public.%1$s', t);
    execute format('create policy %1$s_insert on public.%1$s for insert to authenticated with check (user_id = auth.uid())', t);
    execute format('drop policy if exists %1$s_update on public.%1$s', t);
    execute format('create policy %1$s_update on public.%1$s for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format('drop policy if exists %1$s_delete on public.%1$s', t);
    execute format('create policy %1$s_delete on public.%1$s for delete to authenticated using (user_id = auth.uid())', t);
  end loop;
end $$;
