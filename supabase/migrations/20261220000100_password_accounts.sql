-- Apply after the original five migrations. Preserve assessment JSON and Auth IDs.
begin;

create table risk_survey_private.account_access (
  user_id uuid primary key references auth.users (id) on delete cascade,
  can_publish boolean not null default false,
  is_admin boolean not null default false,
  active boolean not null default true,
  must_change_password boolean not null default false,
  password_changed_at timestamptz
);
alter table risk_survey_private.account_access enable row level security;
revoke all on risk_survey_private.account_access from public, anon, authenticated;

insert into risk_survey_private.account_access (user_id, can_publish, is_admin)
select coalesce(p.user_id, a.user_id), p.user_id is not null, a.user_id is not null
from risk_survey_private.publishers p full join risk_survey_private.admins a using (user_id);

create function risk_survey_private.password_session()
returns boolean language sql stable set search_path = '' as $$
  select coalesce((auth.jwt() -> 'amr') @> '[{"method":"password"}]'::jsonb, false)
    and not exists (
      select 1 from risk_survey_private.account_access account
      where account.user_id = (select auth.uid()) and account.password_changed_at is not null
        and not exists (select 1 from jsonb_array_elements(auth.jwt() -> 'amr') method
          where method ->> 'method' = 'password'
            and (method ->> 'timestamp')::numeric > floor(extract(epoch from account.password_changed_at)))
    );
$$;
revoke all on function risk_survey_private.password_session() from public, anon, authenticated;

create or replace function public.can_publish_assessments()
returns boolean language sql stable security definer set search_path = '' as $$
  select risk_survey_private.password_session() and exists (
    select 1 from risk_survey_private.account_access
    where user_id = (select auth.uid()) and can_publish and active and not must_change_password
  );
$$;

create or replace function risk_survey_private.is_assessment_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select risk_survey_private.password_session() and exists (
    select 1 from risk_survey_private.account_access
    where user_id = (select auth.uid()) and is_admin and active and not must_change_password
  );
$$;

create or replace function public.get_assessment_access()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'can_publish', public.can_publish_assessments(),
    'is_admin', risk_survey_private.is_assessment_admin(),
    'password_session', risk_survey_private.password_session(),
    'must_change_password', coalesce(account.active and account.must_change_password
      and risk_survey_private.password_session(), false)
  )
  from (select auth.uid() as id) caller
  left join risk_survey_private.account_access account on account.user_id = caller.id;
$$;

drop policy assessments_owner_or_admin_delete on public.assessments;
create policy assessments_owner_or_admin_delete on public.assessments for delete to authenticated
  using ((owner_id = (select auth.uid()) and (select public.can_publish_assessments()))
    or (select risk_survey_private.is_assessment_admin()));

create or replace function public.can_delete_assessment(assessment_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.assessments where id = assessment_id and (
    (owner_id = (select auth.uid()) and public.can_publish_assessments())
    or risk_survey_private.is_assessment_admin()));
$$;

-- Auth Admin API sets app_metadata only on administrator-created survey accounts.
-- The account and its permission entry are created in the same transaction.
create function risk_survey_private.provision_survey_account()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if old.raw_app_meta_data ->> 'risk_survey_provisioned' = 'true' then return new; end if;
  end if;
  if new.raw_app_meta_data ->> 'risk_survey_provisioned' = 'true' then
    insert into risk_survey_private.account_access (user_id, can_publish, must_change_password)
    values (new.id, true, true) on conflict (user_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function risk_survey_private.provision_survey_account() from public, anon, authenticated;
create trigger provision_survey_account after insert or update of raw_app_meta_data on auth.users
for each row execute function risk_survey_private.provision_survey_account();

-- Only the Edge Function's service role can call these operations. Its caller's
-- verified identity is rechecked here before reading or modifying permissions.
create function public.manage_survey_accounts(actor_id uuid, target_id uuid default null, enabled boolean default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from risk_survey_private.account_access
    where user_id = actor_id and is_admin and active and not must_change_password) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if target_id is not null then
    if enabled is null then raise exception 'Account status required'; end if;
    update risk_survey_private.account_access set active = enabled
    where user_id = target_id and can_publish and not is_admin;
    if not found then raise exception 'Survey account unavailable' using errcode = '42501'; end if;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', account.user_id, 'email', usr.email,
    'active', account.active, 'must_change_password', account.must_change_password) order by usr.email)
    from risk_survey_private.account_access account join auth.users usr on usr.id = account.user_id
    where account.can_publish and not account.is_admin), '[]'::jsonb);
end;
$$;

create function public.complete_survey_password_change(target_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update risk_survey_private.account_access set must_change_password = false, password_changed_at = clock_timestamp()
  where user_id = target_id and active and must_change_password;
  return found;
end;
$$;
revoke all on function public.manage_survey_accounts(uuid, uuid, boolean),
  public.complete_survey_password_change(uuid) from public, anon, authenticated;
grant execute on function public.manage_survey_accounts(uuid, uuid, boolean),
  public.complete_survey_password_change(uuid) to service_role;

-- Aggregate the canonical ratings JSON directly. Preserve the existing RPC's
-- denominator, location filters and rating_totals response format.
create or replace function public.get_assessment_average(aimag_filter text default null, soum_filter text default null)
returns jsonb language sql stable set search_path = '' as $$
  with scope as materialized (
    select inputs from public.published_assessments
    where (aimag_filter is null or aimag = aimag_filter)
      and (soum_filter is null or soum_id = soum_filter)
  ), totals as (
    select sheet.key as sheet_id, indicator.key as indicator_id, hazard.key as hazard_id,
      sum(hazard.value::numeric::smallint) as rating_sum
    from scope
    cross join lateral jsonb_each(inputs) sheet
    cross join lateral jsonb_each(sheet.value) indicator
    cross join lateral jsonb_each_text(indicator.value) hazard
    group by sheet.key, indicator.key, hazard.key
  )
  select jsonb_build_object('count', (select count(*) from scope),
    'rating_totals', coalesce((select jsonb_agg(jsonb_build_array(sheet_id, indicator_id, hazard_id, rating_sum)) from totals), '[]'::jsonb));
$$;

drop trigger assign_assessment_profile on public.assessments;
drop trigger sync_assessment_answers on public.assessments;
drop function risk_survey_private.assign_assessment_profile();
drop function risk_survey_private.sync_assessment_answers();
drop function risk_survey_private.expand_ratings(jsonb);
drop function public.set_assessment_display_name(text);
alter table public.assessments drop column profile_id;
drop table public.profiles;
drop table public.assessment_answers;
drop table public.reference_data;
alter table public.assessments drop constraint assessments_methodology_id_fkey;
drop table public.methodologies;
drop table risk_survey_private.publishers;
drop table risk_survey_private.admins;

alter table public.assessments drop column created_at_ulaanbaatar;
alter table public.soums drop column created_at_ulaanbaatar, drop column created_at;

commit;
