-- The browser can ask about its own permission. The allowlist stays outside the Data API.
create or replace function public.can_publish_assessments()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from risk_survey_private.publishers where user_id = (select auth.uid())
  );
$$;
revoke all on function public.can_publish_assessments() from public, anon, authenticated;
grant execute on function public.can_publish_assessments() to authenticated;
grant execute on function risk_survey_private.valid_ratings(jsonb) to authenticated;

-- Explicit column grants keep the publisher's ID private and prevent forged ownership/timestamps.
grant select (id, created_at, area, year, inputs, thresholds) on public.assessments to anon, authenticated;
grant insert (id, area, year, inputs, thresholds) on public.assessments to authenticated;

drop policy if exists assessments_public_read on public.assessments;
create policy assessments_public_read on public.assessments
  for select to anon, authenticated using (true);

drop policy if exists assessments_approved_publishers on public.assessments;
create policy assessments_approved_publishers on public.assessments
  for insert to authenticated
  with check (owner_id = (select auth.uid()) and (select public.can_publish_assessments()));
