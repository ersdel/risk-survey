-- The archive exposes assessments and locations without publisher identities.
revoke select (id, display_name) on public.profiles from anon, authenticated;
revoke select (profile_id) on public.assessments from anon, authenticated;
drop policy profiles_published_read on public.profiles;

create view public.published_assessments with (security_invoker = true) as
select assessment.id, assessment.created_at, assessment.area, assessment.year,
  assessment.inputs, assessment.thresholds, assessment.soum_id,
  coalesce(soum.aimag, legacy.aimag) as aimag, soum.name as soum_name
from public.assessments as assessment
left join public.soums as soum on soum.id = assessment.soum_id
left join lateral (
  -- Older assessments may name an aimag without a soum.
  select candidate.aimag
  from public.soums as candidate
  where assessment.soum_id is null and lower(candidate.aimag) = lower(btrim(assessment.area))
  limit 1
) as legacy on true;

create view public.published_assessment_areas with (security_invoker = true) as
select distinct aimag, soum_id, soum_name
from public.published_assessments
where aimag is not null;

create function public.get_assessment_average(aimag_filter text default null, soum_filter text default null)
returns jsonb
language sql stable
set search_path = ''
as $$
  with scope as materialized (
    select id from public.published_assessments
    where (aimag_filter is null or aimag = aimag_filter)
      and (soum_filter is null or soum_id = soum_filter)
  ), totals as (
    select answer.sheet_id, answer.indicator_id, answer.hazard_id, sum(answer.rating) as rating_sum
    from scope join public.assessment_answers as answer on answer.assessment_id = scope.id
    group by answer.sheet_id, answer.indicator_id, answer.hazard_id
  )
  -- The client divides by all assessments in scope, so blank answers count as zero.
  select jsonb_build_object(
    'count', (select count(*) from scope),
    'rating_totals', coalesce((select jsonb_agg(jsonb_build_array(sheet_id, indicator_id, hazard_id, rating_sum)) from totals), '[]'::jsonb)
  );
$$;

create function public.can_delete_assessment(assessment_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.assessments
    where id = assessment_id and (owner_id = (select auth.uid()) or (select risk_survey_private.is_assessment_admin()))
  );
$$;

revoke all on public.published_assessments, public.published_assessment_areas from public, anon, authenticated;
grant select on public.published_assessments, public.published_assessment_areas to anon, authenticated;
revoke all on function public.get_assessment_average(text, text), public.can_delete_assessment(uuid) from public, anon, authenticated;
grant execute on function public.get_assessment_average(text, text) to anon, authenticated;
grant execute on function public.can_delete_assessment(uuid) to authenticated;
