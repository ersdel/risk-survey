create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  display_name text check (char_length(btrim(display_name)) between 1 and 120),
  created_at timestamptz not null default now(),
  created_at_ulaanbaatar timestamp generated always as (created_at at time zone 'Asia/Ulaanbaatar') stored
);

create table public.soums (
  id text primary key check (id ~ '^[0-9]{5}$'),
  aimag text not null,
  name text not null,
  created_at timestamptz not null default now(),
  created_at_ulaanbaatar timestamp generated always as (created_at at time zone 'Asia/Ulaanbaatar') stored
);

create table public.methodologies (
  id text primary key,
  name text not null,
  description text not null,
  created_at timestamptz not null default now(),
  created_at_ulaanbaatar timestamp generated always as (created_at at time zone 'Asia/Ulaanbaatar') stored
);

insert into public.methodologies (id, name, description) values (
  'excel-v1', 'Гамшгийн эрсдэлийн ерөнхий судалгаа',
  'Хавсралт А, Б, В, Г. Оноо = жин × зэрэглэл. Бөглөөгүй нүдийг 0 гэж үзнэ. Эрсдэл = 0.33 × (Аюул + Өртөнгө + Эмзэг байдал − Чадавх).'
);

create table public.reference_data (
  id uuid primary key default gen_random_uuid(),
  soum_id text references public.soums (id) on delete restrict,
  methodology_id text references public.methodologies (id) on delete restrict,
  indicator text not null,
  year smallint check (year between 1900 and 2100),
  value numeric,
  unit text,
  source_name text not null,
  source_url text check (source_url ~ '^https?://'),
  created_at timestamptz not null default now(),
  created_at_ulaanbaatar timestamp generated always as (created_at at time zone 'Asia/Ulaanbaatar') stored
);

alter table public.assessments
  add column profile_id uuid references public.profiles (id) on delete restrict,
  add column soum_id text references public.soums (id) on delete restrict,
  add column methodology_id text not null default 'excel-v1' references public.methodologies (id) on delete restrict,
  add column created_at_ulaanbaatar timestamp generated always as (created_at at time zone 'Asia/Ulaanbaatar') stored;

-- Preserve anonymous public attribution until an official chooses a public name.
insert into public.profiles (user_id)
select distinct owner_id from public.assessments;

update public.assessments as assessment
set profile_id = profile.id
from public.profiles as profile
where profile.user_id = assessment.owner_id;

alter table public.assessments alter column profile_id set not null;
create index assessments_profile_idx on public.assessments (profile_id);
create index assessments_soum_idx on public.assessments (soum_id);

create table public.assessment_answers (
  assessment_id uuid not null references public.assessments (id) on delete cascade,
  sheet_id text not null,
  indicator_id text not null,
  hazard_id text not null,
  rating smallint not null check (rating between 1 and 3),
  created_at timestamptz not null,
  created_at_ulaanbaatar timestamp generated always as (created_at at time zone 'Asia/Ulaanbaatar') stored,
  primary key (assessment_id, sheet_id, indicator_id, hazard_id)
);

create function risk_survey_private.expand_ratings(inputs jsonb)
returns table (sheet_id text, indicator_id text, hazard_id text, rating smallint)
language sql immutable strict
set search_path = ''
as $$
  select sheet.key, indicator.key, hazard.key, hazard.value::numeric::smallint
  from jsonb_each(inputs) as sheet
  cross join lateral jsonb_each(sheet.value) as indicator
  cross join lateral jsonb_each_text(indicator.value) as hazard;
$$;

insert into public.assessment_answers (assessment_id, sheet_id, indicator_id, hazard_id, rating, created_at)
select assessment.id, answer.sheet_id, answer.indicator_id, answer.hazard_id, answer.rating, assessment.created_at
from public.assessments as assessment
cross join lateral risk_survey_private.expand_ratings(assessment.inputs) as answer;

create function risk_survey_private.assign_assessment_profile()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (new.owner_id) on conflict (user_id) do nothing;
  select id into new.profile_id from public.profiles where user_id = new.owner_id;
  return new;
end;
$$;

-- The existing inputs document is the write interface. Answer rows are maintained in the same transaction.
create function risk_survey_private.sync_assessment_answers()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    delete from public.assessment_answers where assessment_id = new.id;
  end if;
  insert into public.assessment_answers (assessment_id, sheet_id, indicator_id, hazard_id, rating, created_at)
  select new.id, answer.sheet_id, answer.indicator_id, answer.hazard_id, answer.rating, new.created_at
  from risk_survey_private.expand_ratings(new.inputs) as answer;
  return new;
end;
$$;

create trigger assign_assessment_profile before insert or update of owner_id on public.assessments
for each row execute function risk_survey_private.assign_assessment_profile();
create trigger sync_assessment_answers after insert or update of inputs, created_at on public.assessments
for each row execute function risk_survey_private.sync_assessment_answers();

create table risk_survey_private.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table risk_survey_private.admins enable row level security;
revoke all on risk_survey_private.admins from public, anon, authenticated;

create function risk_survey_private.is_assessment_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from risk_survey_private.admins where user_id = (select auth.uid()));
$$;

create function public.get_assessment_access()
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'can_publish', public.can_publish_assessments(),
    'is_admin', risk_survey_private.is_assessment_admin(),
    'profile_id', profile.id,
    'display_name', profile.display_name
  )
  from (select auth.uid() as id) as caller
  left join public.profiles as profile on profile.user_id = caller.id;
$$;

create function public.set_assessment_display_name(new_name text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  cleaned_name text := nullif(btrim(new_name), '');
begin
  if caller is null or not (
    public.can_publish_assessments() or exists (select 1 from public.profiles where user_id = caller)
  ) then
    raise exception 'Publisher profile is unavailable' using errcode = '42501';
  end if;
  insert into public.profiles (user_id, display_name)
  values (caller, cleaned_name)
  on conflict (user_id) do update set display_name = excluded.display_name;
end;
$$;

revoke all on function risk_survey_private.expand_ratings(jsonb),
  risk_survey_private.assign_assessment_profile(), risk_survey_private.sync_assessment_answers(),
  risk_survey_private.is_assessment_admin(), public.get_assessment_access(),
  public.set_assessment_display_name(text) from public, anon, authenticated;
grant execute on function risk_survey_private.is_assessment_admin(), public.get_assessment_access(),
  public.set_assessment_display_name(text) to authenticated;

alter table public.profiles enable row level security;
alter table public.soums enable row level security;
alter table public.methodologies enable row level security;
alter table public.reference_data enable row level security;
alter table public.assessment_answers enable row level security;
revoke all on public.profiles, public.soums, public.methodologies, public.reference_data,
  public.assessment_answers from public, anon, authenticated;

grant select (id, display_name) on public.profiles to anon, authenticated;
grant select on public.soums, public.methodologies, public.reference_data, public.assessment_answers to anon, authenticated;
grant select (profile_id, soum_id, methodology_id, created_at_ulaanbaatar) on public.assessments to anon, authenticated;
grant insert (soum_id) on public.assessments to authenticated;
grant delete on public.assessments to authenticated;

create policy profiles_published_read on public.profiles for select to anon, authenticated
  using (exists (select 1 from public.assessments where profile_id = profiles.id));
create policy soums_public_read on public.soums for select to anon, authenticated using (true);
create policy methodologies_public_read on public.methodologies for select to anon, authenticated using (true);
create policy reference_data_public_read on public.reference_data for select to anon, authenticated using (true);
create policy assessment_answers_public_read on public.assessment_answers for select to anon, authenticated using (true);
create policy assessments_owner_or_admin_delete on public.assessments for delete to authenticated
  using (owner_id = (select auth.uid()) or (select risk_survey_private.is_assessment_admin()));
