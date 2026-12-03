-- Run against the local Supabase database after applying both migrations.
-- All fixtures and access changes roll back.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'publisher@example.test'),
  ('00000000-0000-0000-0000-000000000002', 'reader@example.test');
insert into risk_survey_private.publishers (user_id) values ('00000000-0000-0000-0000-000000000001');

set local role authenticated;
set local "request.jwt.claim.sub" = '00000000-0000-0000-0000-000000000001';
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
delete from risk_survey_private.publishers where user_id = '00000000-0000-0000-0000-000000000001';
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
