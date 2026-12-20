-- Run against the local Supabase database after applying all migrations.
-- All fixtures and access changes roll back.
begin;

insert into auth.users (id, email, encrypted_password, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000001', 'publisher@example.test', 'fixture-password-hash', now()),
  ('00000000-0000-0000-0000-000000000002', 'reader@example.test', 'fixture-password-hash', null),
  ('00000000-0000-0000-0000-000000000004', 'new-user@example.test', 'fixture-password-hash', null);
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-000000000004';
do $$
begin
  if not exists (select 1 from risk_survey_private.account_access
    where user_id = '00000000-0000-0000-0000-000000000004' and can_publish and active and not is_admin) then
    raise exception 'Confirmed account did not receive immediate publisher access';
  end if;
  if exists (select 1 from risk_survey_private.account_access where user_id = '00000000-0000-0000-0000-000000000002') then
    raise exception 'Unconfirmed account received access';
  end if;
end;
$$;

set local role authenticated;
set local "request.jwt.claim.sub" = '00000000-0000-0000-0000-000000000001';
set local "request.jwt.claims" = '{"amr":[{"method":"password"}]}';
do $$
declare
  ratings constant jsonb := '{"hazard":{"freq":{"wildfire":3}},"exposure":{},"vulnerability":{},"capacity":{}}';
begin
  if not public.can_publish_assessments() then
    raise exception 'Approved publisher was denied';
  end if;
  insert into public.assessments (id, area, year, inputs, thresholds)
    values ('00000000-0000-0000-0000-000000000003', 'Баянхонгор', 2026, ratings, array[25, 50]);
  begin
    insert into public.assessments (owner_id, inputs)
      values ('00000000-0000-0000-0000-000000000002', ratings);
    raise exception 'Publisher could forge ownership';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.assessments (inputs)
      values (jsonb_set(ratings, '{hazard,freq,wildfire}', '"3"'));
    raise exception 'A string rating was accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.assessments (inputs, thresholds) values (ratings, array[null, 50]::double precision[]);
    raise exception 'Invalid thresholds were accepted';
  exception when check_violation then null;
  end;
  begin
    update public.assessments set year = 2025 where id = '00000000-0000-0000-0000-000000000003';
    raise exception 'Publisher could modify a published assessment';
  exception when insufficient_privilege then null;
  end;
end;
$$;

set local "request.jwt.claims" = '{"amr":[{"method":"otp"}]}';
do $$
begin
  if public.can_publish_assessments() or public.can_delete_assessment('00000000-0000-0000-0000-000000000003') then
    raise exception 'Legacy email-link session retained privileged access';
  end if;
  begin
    insert into public.assessments (inputs) values ('{"hazard":{"freq":{"wildfire":3}},"exposure":{},"vulnerability":{},"capacity":{}}');
    raise exception 'Legacy link session could insert';
  exception when insufficient_privilege then null;
  end;
end;
$$;
set local "request.jwt.claims" = '{"amr":[{"method":"password"}]}';
set local "request.jwt.claim.sub" = '00000000-0000-0000-0000-000000000004';
do $$
begin
  if not public.can_publish_assessments() then raise exception 'New user could not publish immediately'; end if;
  begin
    perform public.manage_survey_accounts('00000000-0000-0000-0000-000000000004');
    raise exception 'User could call privileged account management RPC';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.admin_user_assessments('00000000-0000-0000-0000-000000000001');
    raise exception 'User could list another user''s assessments by owner';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.can_remove_survey_account('00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000001');
    raise exception 'User could request removal of another account';
  exception when insufficient_privilege then null;
  end;
end;
$$;

set local "request.jwt.claim.sub" = '00000000-0000-0000-0000-000000000002';
do $$
begin
  if public.can_publish_assessments() then
    raise exception 'Unapproved user was authorized';
  end if;
  if not exists (select id from public.assessments where id = '00000000-0000-0000-0000-000000000003') then
    raise exception 'Signed-in reader could not read an assessment';
  end if;
  begin
    insert into public.assessments (inputs)
      values ('{"hazard":{"freq":{"wildfire":3}},"exposure":{},"vulnerability":{},"capacity":{}}');
    raise exception 'Unapproved user could insert';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
update risk_survey_private.account_access set active = false where user_id = '00000000-0000-0000-0000-000000000001';
update auth.users set encrypted_password = 'updated-fixture-hash' where id = '00000000-0000-0000-0000-000000000001';
do $$
begin
  if not exists (
    select 1 from public.assessments
    where id = '00000000-0000-0000-0000-000000000003'
      and owner_id = '00000000-0000-0000-0000-000000000001'
  ) then
    raise exception 'Publish did not capture the Auth owner';
  end if;
end;
$$;

set local role authenticated;
set local "request.jwt.claim.sub" = '00000000-0000-0000-0000-000000000001';
do $$
begin
  if public.can_publish_assessments() then
    raise exception 'Publish permission remained after revocation';
  end if;
  if public.can_delete_assessment('00000000-0000-0000-0000-000000000003') then
    raise exception 'Disabled owner retained deletion permission';
  end if;
  delete from public.assessments where id = '00000000-0000-0000-0000-000000000003';
  if found then raise exception 'Disabled owner could delete'; end if;
  begin
    insert into public.assessments (inputs)
      values ('{"hazard":{"freq":{"wildfire":3}},"exposure":{},"vulnerability":{},"capacity":{}}');
    raise exception 'Revoked publisher could still insert';
  exception when insufficient_privilege then null;
  end;
end;
$$;

set local role anon;
set local "request.jwt.claim.sub" = '';
do $$
begin
  if not exists (
    select id, created_at, area, year, inputs, thresholds from public.assessments
    where id = '00000000-0000-0000-0000-000000000003' and inputs #>> '{hazard,freq,wildfire}' = '3'
  ) then
    raise exception 'Anonymous visitor could not read the assessment payload';
  end if;
  begin
    perform owner_id from public.assessments;
    raise exception 'Anonymous visitor could see owner IDs';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.can_publish_assessments();
    raise exception 'Anonymous visitor could execute the permission RPC';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.assessments (inputs)
      values ('{"hazard":{"freq":{"wildfire":3}},"exposure":{},"vulnerability":{},"capacity":{}}');
    raise exception 'Anonymous visitor could insert';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.assessments where id = '00000000-0000-0000-0000-000000000003';
    raise exception 'Anonymous visitor could delete';
  exception when insufficient_privilege then null;
  end;
end;
$$;

rollback;
