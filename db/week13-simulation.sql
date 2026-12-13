-- Import only through the Supabase SQL Editor or an isolated PostgreSQL test.
-- The live schema is read for invariants and is never written.
begin isolation level repeatable read;
create schema if not exists lean13_simulation;
revoke all on schema lean13_simulation from public, anon, authenticated, service_role;
create table if not exists lean13_simulation.events (
  event_id uuid primary key,
  simulation_day smallint not null check (simulation_day between 1 and 14),
  persona_id text not null check (persona_id ~ '^P(0[1-9]|10)$'),
  experiment_id text not null check (experiment_id = 'calculator-lean-v1'),
  variant text not null check (variant in ('A','B')),
  task_id uuid,
  event_type text not null,
  duration_ms integer check (duration_ms between 0 and 60000),
  status text not null,
  executed_at timestamptz not null,
  data_source text not null check (data_source = 'llm_simulation')
);
alter table lean13_simulation.events enable row level security;
create temporary table simulation_payload on commit drop as
select * from jsonb_populate_recordset(null::lean13_simulation.events, $simulation$__SIMULATION_JSON__$simulation$);
create temporary table live_before on commit drop as
select started_at, (select count(*) from lean13.events) as total from lean13.state;
insert into lean13_simulation.events
select * from simulation_payload
on conflict(event_id) do nothing;
do $$
begin
  if (select count(distinct simulation_day) from simulation_payload) != 14
    or (select count(distinct persona_id) from simulation_payload) != 10
    or exists(select * from simulation_payload except select * from lean13_simulation.events)
    or exists(select 1 from lean13.events where source not in ('actual_participant','controlled_probe'))
    or exists(select 1 from lean13.state s cross join live_before b where s.started_at is distinct from b.started_at
      or b.total <> (select count(*) from lean13.events)) then
    raise exception 'Simulation import or live isolation invariant failed';
  end if;
end $$;
select data_source,count(*) as verified_events,count(distinct simulation_day) as days,
  count(distinct persona_id) as personas, true as live_state_unchanged
from lean13_simulation.events join simulation_payload using(event_id, data_source, simulation_day, persona_id)
group by data_source;
commit;
