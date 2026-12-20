-- Public signup must remain disabled in Supabase Auth. Confirmed password
-- accounts created in the Dashboard or admin panel receive survey access.
begin;

alter table risk_survey_private.account_access alter column can_publish set default true;
update risk_survey_private.account_access set can_publish = true;

-- Backfill accounts created directly through Authentication > Users.
-- Existing disabled accounts keep their disabled status.
insert into risk_survey_private.account_access (user_id, can_publish)
select id, true from auth.users
where email is not null and email_confirmed_at is not null
  and coalesce(encrypted_password, '') <> '' and not coalesce(is_anonymous, false)
on conflict (user_id) do nothing;

create or replace function risk_survey_private.password_session()
returns boolean language sql stable set search_path = '' as $$
  select coalesce((auth.jwt() -> 'amr') @> '[{"method":"password"}]'::jsonb, false);
$$;

create or replace function public.can_publish_assessments()
returns boolean language sql stable security definer set search_path = '' as $$
  select risk_survey_private.password_session() and exists (
    select 1 from risk_survey_private.account_access
    where user_id = (select auth.uid()) and can_publish and active
  );
$$;

create or replace function risk_survey_private.is_assessment_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select risk_survey_private.password_session() and exists (
    select 1 from risk_survey_private.account_access
    where user_id = (select auth.uid()) and is_admin and active
  );
$$;

create or replace function public.get_assessment_access()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'can_publish', public.can_publish_assessments(),
    'is_admin', risk_survey_private.is_assessment_admin(),
    'password_session', risk_survey_private.password_session(),
    'must_change_password', false
  );
$$;

create or replace function risk_survey_private.provision_survey_account()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is not null and new.email_confirmed_at is not null
    and coalesce(new.encrypted_password, '') <> '' and not coalesce(new.is_anonymous, false) then
    insert into risk_survey_private.account_access (user_id, can_publish)
    values (new.id, true) on conflict (user_id) do nothing;
  end if;
  return new;
end;
$$;
drop trigger provision_survey_account on auth.users;
create trigger provision_survey_account after insert or update of email, email_confirmed_at, encrypted_password, is_anonymous on auth.users
for each row execute function risk_survey_private.provision_survey_account();

-- Return the creator's identity and submission count only to an administrator
-- through the existing authenticated Edge Function.
create or replace function public.manage_survey_accounts(actor_id uuid, target_id uuid default null, enabled boolean default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from risk_survey_private.account_access
    where user_id = actor_id and is_admin and active) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if target_id is not null then
    if enabled is null then raise exception 'Account status required'; end if;
    update risk_survey_private.account_access set active = enabled
    where user_id = target_id and not is_admin;
    if not found then raise exception 'Survey account unavailable' using errcode = '42501'; end if;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', account.user_id, 'email', usr.email,
    'active', account.active, 'is_admin', account.is_admin, 'must_change_password', false,
    'assessment_count', (select count(*) from public.assessments where owner_id = account.user_id)) order by usr.email)
    from risk_survey_private.account_access account join auth.users usr on usr.id = account.user_id), '[]'::jsonb);
end;
$$;

-- Owner IDs stay private. Admins may list a selected user's full set of submissions
-- in pages and open each published assessment in the existing public dashboard.
create function public.admin_user_assessments(target_id uuid, assessment_offset integer default 0)
returns table (id uuid, area text, year smallint, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not risk_survey_private.is_assessment_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  return query select assessment.id,
    coalesce(nullif(btrim(assessment.area), ''), nullif(concat_ws(', ', soum.aimag, soum.name), '')),
    assessment.year, assessment.created_at
  from public.assessments assessment left join public.soums soum on soum.id = assessment.soum_id
  where assessment.owner_id = target_id
  order by assessment.created_at desc, assessment.id desc
  offset greatest(assessment_offset, 0) limit 26;
end;
$$;
revoke all on function public.admin_user_assessments(uuid, integer) from public, anon, authenticated;
grant execute on function public.admin_user_assessments(uuid, integer) to authenticated;

-- The Auth API deletes an account only after the administrator has explicitly
-- removed its assessments. The existing owner foreign key also enforces this.
create function public.can_remove_survey_account(actor_id uuid, target_id uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from risk_survey_private.account_access
    where user_id = actor_id and is_admin and active) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if not exists (select 1 from risk_survey_private.account_access where user_id = target_id and not is_admin) then
    raise exception 'Survey account unavailable' using errcode = '42501';
  end if;
  return not exists (select 1 from public.assessments where owner_id = target_id);
end;
$$;
revoke all on function public.can_remove_survey_account(uuid, uuid) from public, anon, authenticated;
grant execute on function public.can_remove_survey_account(uuid, uuid) to service_role;

drop function public.complete_survey_password_change(uuid);
alter table risk_survey_private.account_access drop column must_change_password, drop column password_changed_at;

commit;
