begin;
create schema if not exists lean13;
create table if not exists lean13.consent (
  participant uuid primary key,
  granted_at timestamptz not null default now(),
  active boolean not null default true
);
create table if not exists lean13.events (
  event_id uuid primary key,
  anonymous_user_id uuid not null,
  event jsonb not null,
  recorded_at timestamptz not null default clock_timestamp(),
  source text not null check (source in ('actual_participant','controlled_probe'))
);
create index if not exists lean13_events_source_time on lean13.events(source,recorded_at);
create index if not exists lean13_events_participant on lean13.events(anonymous_user_id);
create table if not exists lean13.state (
  singleton boolean primary key default true check(singleton),
  started_at timestamptz,
  purged_at timestamptz
);
insert into lean13.state(singleton) values(true) on conflict do nothing;
alter table lean13.state add column if not exists enrollment_schema boolean not null default false;
-- The first connection probe ran while the old enrollment RPC was installed.
-- Preserve the probe and any genuine participant records.
update lean13.state set started_at=null
  where not enrollment_schema
    and started_at='2026-12-13T01:51:10.748979+09:00'::timestamptz
    and not exists(select 1 from lean13.events where source='actual_participant');
update lean13.state set enrollment_schema=true where not enrollment_schema;

create or replace function public.lean13_consent(p_id uuid, p_action text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_action = 'supported' then return true; end if;
  if p_action in ('grant','resume','status','open') and not exists(
    select 1 from lean13.state where started_at is not null and now() < started_at + interval '14 days'
  ) then return false; end if;
  if p_action = 'open' then return true; end if;
  if p_action = 'resume' then
    update lean13.consent set active=true where participant=p_id and granted_at >= now() - interval '60 days';
  elsif p_action = 'grant' then
    insert into lean13.consent(participant) values(p_id) on conflict do nothing;
  elsif p_action in ('withdraw','delete') then
    update lean13.consent set active=false where participant=p_id;
    if p_action = 'delete' then
      delete from lean13.events where source='actual_participant' and anonymous_user_id=p_id;
      delete from lean13.consent where participant=p_id;
    end if;
    return true;
  end if;
  return exists(select 1 from lean13.consent where participant=p_id and active
      and granted_at >= now() - interval '60 days');
end $$;

create or replace function public.lean13_record(p_event jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare event_key uuid := (p_event->>'event_id')::uuid;
declare actor uuid := (p_event->>'anonymous_user_id')::uuid;
declare event_source text := p_event->>'data_source';
declare previous jsonb;
begin
  if event_source = 'actual_participant' then
    if not exists(select 1 from lean13.state where started_at is not null
      and clock_timestamp() < started_at + interval '14 days') then return 'no_consent'; end if;
    perform 1 from lean13.consent where participant=actor and active
      and granted_at >= now() - interval '60 days' for update;
    if not found then return 'no_consent'; end if;
  end if;
  insert into lean13.events(event_id,anonymous_user_id,event,source)
    values(event_key,actor,p_event,event_source) on conflict do nothing;
  if found then return 'stored'; end if;
  select event into previous from lean13.events where event_id=event_key;
  if previous=p_event then return 'duplicate'; end if;
  return 'conflict';
end $$;

create or replace function public.lean13_snapshot(p_probe uuid, p_start boolean, p_cleanup boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare started timestamptz;
declare purged timestamptz;
declare captured timestamptz := clock_timestamp();
declare probe_time timestamptz;
begin
  if p_probe is not null then
    select recorded_at into probe_time from lean13.events where event_id=p_probe and source='controlled_probe';
    if probe_time is null then raise exception 'probe missing'; end if;
  end if;
  if p_start and probe_time is not null then
    update lean13.state set started_at=probe_time where started_at is null;
  end if;
  if p_cleanup then
    if exists(select 1 from lean13.events where recorded_at < captured - interval '60 days') then
      update lean13.state set purged_at=coalesce(purged_at,captured);
    end if;
    delete from lean13.events where recorded_at < captured - interval '60 days';
    delete from lean13.consent where granted_at < captured - interval '60 days';
  end if;
  select started_at,purged_at into started,purged from lean13.state;
  return jsonb_build_object('started_at',started,'captured_at',captured,
    'probe_verified',probe_time is not null,'purged_at',purged,
    'events',coalesce((
      select jsonb_agg(event || jsonb_build_object('timestamp',recorded_at) order by recorded_at,event_id)
      from (select event,recorded_at,event_id from lean13.events
        where recorded_at >= coalesce(started, captured - interval '60 days')
          and recorded_at <= captured
        order by recorded_at,event_id limit 20001) e
    ),'[]'::jsonb));
end $$;

revoke all on schema lean13 from public, anon, authenticated, service_role;
revoke all on function public.lean13_consent(uuid,text), public.lean13_record(jsonb),
  public.lean13_snapshot(uuid,boolean,boolean) from public, anon, authenticated;
grant execute on function public.lean13_consent(uuid,text), public.lean13_record(jsonb),
  public.lean13_snapshot(uuid,boolean,boolean) to service_role;
notify pgrst, 'reload schema';
commit;
