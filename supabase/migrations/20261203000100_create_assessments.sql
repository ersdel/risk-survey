create schema risk_survey_private;
revoke all on schema risk_survey_private from public, anon, authenticated;

create table risk_survey_private.publishers (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table risk_survey_private.publishers enable row level security;
revoke all on risk_survey_private.publishers from public, anon, authenticated;

-- Validate the rating keys from src/risk-core.js. A partial survey may have empty cells.
create function risk_survey_private.valid_ratings(ratings jsonb)
returns boolean
language plpgsql immutable strict
set search_path = ''
as $$
declare
  sheet record;
  indicator record;
  rating record;
  indicator_ids text[];
  has_rating boolean := false;
begin
  if jsonb_typeof(ratings) <> 'object'
    or not ratings ?& array['hazard', 'exposure', 'vulnerability', 'capacity'] then
    return false;
  end if;

  for sheet in select key, value from jsonb_each(ratings) loop
    indicator_ids := case sheet.key
      when 'hazard' then array['freq', 'scope', 'duration', 'predict']
      when 'exposure' then array['pop_life', 'pop_prop', 'env_forest', 'env_wsa',
        'eco_agri', 'eco_ind', 'eco_herd', 'eco_mine', 'inf_water', 'inf_comm', 'inf_power', 'inf_road']
      when 'vulnerability' then array['v_density', 'v_housing', 'v_unemp', 'v_herder',
        'v_forest', 'v_pasture', 'v_watersoil', 'v_landuse', 'v_grazing', 'v_local',
        'v_diverse', 'v_water', 'v_comm', 'v_power', 'v_road']
      when 'capacity' then array(select 'c' || n from generate_series(1, 24) as n)
    end;
    if indicator_ids is null or jsonb_typeof(sheet.value) <> 'object' then
      return false;
    end if;

    for indicator in select key, value from jsonb_each(sheet.value) loop
      if not indicator.key = any (indicator_ids) or jsonb_typeof(indicator.value) <> 'object' then
        return false;
      end if;

      for rating in select key, value from jsonb_each(indicator.value) loop
        if rating.key not in ('wildfire', 'objfire', 'epizootic', 'storm', 'dzud',
            'drought', 'flood', 'water', 'quake') or rating.value not in ('1', '2', '3') then
          return false;
        end if;
        has_rating := true;
      end loop;
    end loop;
  end loop;
  return has_rating;
end;
$$;
revoke all on function risk_survey_private.valid_ratings(jsonb) from public, anon, authenticated;

create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  area text check (char_length(area) between 1 and 200),
  year smallint check (year between 2000 and 2100),
  inputs jsonb not null check (risk_survey_private.valid_ratings(inputs)),
  thresholds double precision[] check (
    thresholds is null or (
      array_ndims(thresholds) = 1 and array_lower(thresholds, 1) = 1 and cardinality(thresholds) = 2
      and thresholds[1] is not null and thresholds[2] is not null
      and thresholds[1] > '-Infinity'::double precision and thresholds[1] < thresholds[2]
      and thresholds[2] < 'Infinity'::double precision
    )
  )
);

create index assessments_recent_idx on public.assessments (created_at desc, id desc);
create index assessments_owner_idx on public.assessments (owner_id);
alter table public.assessments enable row level security;
revoke all on public.assessments from public, anon, authenticated;
