-- Run after all migrations against a local database. Changes roll back.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000011', 'catalog-owner@example.test'),
  ('00000000-0000-0000-0000-000000000012', 'catalog-other@example.test'),
  ('00000000-0000-0000-0000-000000000013', 'catalog-admin@example.test');

insert into risk_survey_private.account_access (user_id, can_publish) values ('00000000-0000-0000-0000-000000000011', true);
insert into risk_survey_private.account_access (user_id, is_admin) values ('00000000-0000-0000-0000-000000000013', true);

insert into public.soums (id, aimag, name) values
  ('99001', 'Туршилтын аймаг', 'Туршилтын сум'),
  ('99002', 'Туршилтын аймаг', 'Өгөгдөлгүй сум');

insert into public.assessments (id, owner_id, soum_id, inputs, created_at) values
  ('00000000-0000-0000-0000-000000000014', '00000000-0000-0000-0000-000000000011', '26407',
    '{"hazard":{"freq":{"wildfire":3.0}},"exposure":{},"vulnerability":{},"capacity":{}}',
    '2026-12-03 17:00:00+00'),
  ('00000000-0000-0000-0000-000000000015', '00000000-0000-0000-0000-000000000012', null,
    '{"hazard":{},"exposure":{},"vulnerability":{},"capacity":{"c1":{"wildfire":1}}}',
    '2026-12-03 17:00:00+00');

insert into public.assessments (id, owner_id, soum_id, area, inputs, created_at) values
  ('00000000-0000-0000-0000-000000000016', '00000000-0000-0000-0000-000000000011', '99001', null,
    '{"hazard":{"freq":{"wildfire":3}},"exposure":{},"vulnerability":{},"capacity":{}}', '2026-11-03 17:00:00+00'),
  ('00000000-0000-0000-0000-000000000017', '00000000-0000-0000-0000-000000000011', '99001', null,
    '{"hazard":{},"exposure":{},"vulnerability":{},"capacity":{"c1":{"storm":2}}}', '2026-12-03 17:00:00+00'),
  ('00000000-0000-0000-0000-000000000018', '00000000-0000-0000-0000-000000000011', null, '  Туршилтын аймаг  ',
    '{"hazard":{"freq":{"wildfire":1}},"exposure":{},"vulnerability":{},"capacity":{}}', '2026-12-03 17:00:00+00');

set local time zone 'America/New_York';
set local role anon;
do $$
declare
  by_soum jsonb := public.get_assessment_average('Туршилтын аймаг', '99001');
  by_aimag jsonb := public.get_assessment_average('Туршилтын аймаг');
begin
  if not exists (
    select a.id from public.assessments as a
    join public.soums as s on s.id = a.soum_id
    where s.aimag = 'Баянхонгор' and s.name = 'Баянбулаг' and a.methodology_id = 'excel-v1'
      and (a.inputs #>> '{hazard,freq,wildfire}')::numeric = 3
      and a.created_at at time zone 'Asia/Ulaanbaatar' = timestamp '2026-12-04 01:00:00'
  ) then
    raise exception 'Public location, answer or local timestamp was not available';
  end if;
  if (by_soum ->> 'count') is distinct from '2'
    or not (by_soum -> 'rating_totals' @> '[["hazard","freq","wildfire",3],["capacity","c1","storm",2]]') then
    raise exception 'Soum totals or denominator were incorrect';
  end if;
  if (by_aimag ->> 'count') is distinct from '3'
    or not (by_aimag -> 'rating_totals' @> '[["hazard","freq","wildfire",4]]') then
    raise exception 'Aimag totals did not include the legacy aimag-only record';
  end if;
  if (select count(*) from public.assessments) is distinct from (public.get_assessment_average() ->> 'count')::bigint
    or public.get_assessment_average(soum_filter => '99002') <> '{"count":0,"rating_totals":[]}' then
    raise exception 'Nationwide or empty scope was incorrect';
  end if;
  if (select id from public.published_assessments where aimag = 'Туршилтын аймаг' and soum_id = '99001'
      order by created_at desc, id desc limit 1) is distinct from '00000000-0000-0000-0000-000000000017'::uuid then
    raise exception 'Incorrect latest assessment for the selected soum';
  end if;
  if exists (select 1 from public.published_assessment_areas where soum_id = '99002') then
    raise exception 'Soum with no assessments appeared as a filter option';
  end if;
  begin
    perform owner_id from public.assessments;
    raise exception 'Public could see the assessment publisher ID';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.assessments where id = '00000000-0000-0000-0000-000000000014';
    raise exception 'Anonymous deletion was permitted';
  exception when insufficient_privilege then null;
  end;
end;
$$;

set local role authenticated;
set local "request.jwt.claim.sub" = '00000000-0000-0000-0000-000000000011';
set local "request.jwt.claims" = '{"amr":[{"method":"password"}]}';
do $$
begin
  if (public.get_assessment_access() ->> 'can_publish') is distinct from 'true'
    or (public.get_assessment_access() ->> 'is_admin') is distinct from 'false' then
    raise exception 'Official permissions were incorrect';
  end if;
  if not public.can_delete_assessment('00000000-0000-0000-0000-000000000014')
    or public.can_delete_assessment('00000000-0000-0000-0000-000000000015') then
    raise exception 'Owner deletion controls did not match the deletion policy';
  end if;
  delete from public.assessments where id = '00000000-0000-0000-0000-000000000015';
  if found then raise exception 'Official deleted another user''s submission'; end if;
  delete from public.assessments where id = '00000000-0000-0000-0000-000000000014';
  if not found then raise exception 'Official could not delete their own submission'; end if;
end;
$$;

set local "request.jwt.claim.sub" = '00000000-0000-0000-0000-000000000013';
do $$
begin
  if (public.get_assessment_access() ->> 'is_admin') is distinct from 'true'
    or (public.get_assessment_access() ->> 'can_publish') is distinct from 'true' then
    raise exception 'Admin was denied survey publishing permission';
  end if;
  if (select count(*) from public.admin_user_assessments('00000000-0000-0000-0000-000000000011')) <> 3
    or exists (select 1 from public.admin_user_assessments('00000000-0000-0000-0000-000000000011')
      where id = '00000000-0000-0000-0000-000000000015') then
    raise exception 'Admin assessment list did not match the selected user';
  end if;
  insert into public.assessments (id, inputs) values ('00000000-0000-0000-0000-000000000019',
    '{"hazard":{"freq":{"wildfire":1}},"exposure":{},"vulnerability":{},"capacity":{}}');
  delete from public.assessments where id = '00000000-0000-0000-0000-000000000019';
  if not found then raise exception 'Admin could not publish and delete own assessment'; end if;
  if not public.can_delete_assessment('00000000-0000-0000-0000-000000000015') then
    raise exception 'Admin was not recognized';
  end if;
  delete from public.assessments where id = '00000000-0000-0000-0000-000000000015';
  if not found then raise exception 'Admin could not delete another user''s submission'; end if;
end;
$$;

reset role;
do $$
declare users jsonb;
begin
  users := public.manage_survey_accounts('00000000-0000-0000-0000-000000000013', '00000000-0000-0000-0000-000000000011', false);
  if not users @> '[{"email":"catalog-owner@example.test","active":false,"assessment_count":3}]'::jsonb then
    raise exception 'Admin account status change did not take effect';
  end if;
  if public.can_remove_survey_account('00000000-0000-0000-0000-000000000013', '00000000-0000-0000-0000-000000000011') then
    raise exception 'Account removal allowed while assessments still exist';
  end if;
  delete from public.assessments where owner_id = '00000000-0000-0000-0000-000000000011';
  if not public.can_remove_survey_account('00000000-0000-0000-0000-000000000013', '00000000-0000-0000-0000-000000000011') then
    raise exception 'Account removal denied after its assessments were deleted';
  end if;
  begin
    perform public.manage_survey_accounts('00000000-0000-0000-0000-000000000011');
    raise exception 'Non-admin actor accessed account management';
  exception when insufficient_privilege then null;
  end;
end;
$$;

rollback;
