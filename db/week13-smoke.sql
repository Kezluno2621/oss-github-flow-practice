\set ON_ERROR_STOP on
begin;
set role service_role;
do $$
declare actor uuid := '00000000-0000-4000-8000-000000000001';
declare event_id uuid := '00000000-0000-4000-8000-000000000002';
declare probe_id uuid := '00000000-0000-4000-8000-000000000003';
declare row jsonb;
declare probe jsonb;
declare snap jsonb;
begin
  row := jsonb_build_object('event_id',event_id,'anonymous_user_id',actor,'data_source','actual_participant');
  probe := jsonb_build_object('event_id',probe_id,'anonymous_user_id',actor,'data_source','controlled_probe');
  if public.lean13_consent(actor,'grant') or public.lean13_record(row) <> 'no_consent' then
    raise exception 'collection opened without verified start';
  end if;
  if public.lean13_record(probe) <> 'stored' or public.lean13_record(probe) <> 'duplicate' then
    raise exception 'probe insert or deduplication failed';
  end if;
  snap := public.lean13_snapshot(probe_id,true,true);
  if snap->>'started_at' is null or snap->>'probe_verified' <> 'true' then
    raise exception 'probe read-back did not start monitoring';
  end if;
  if not public.lean13_consent(actor,'grant') then raise exception 'consent not stored'; end if;
  if public.lean13_record(row) <> 'stored' or public.lean13_record(row) <> 'duplicate' then
    raise exception 'participant insert or deduplication failed';
  end if;
  if public.lean13_record(row || '{"rating":4}'::jsonb) <> 'conflict' then
    raise exception 'conflicting duplicate was accepted';
  end if;
  if jsonb_array_length(public.lean13_snapshot(null,false,false)->'events') <> 2 then
    raise exception 'read-back did not contain one row per source';
  end if;
  perform public.lean13_consent(actor,'withdraw');
  if public.lean13_record(row) <> 'no_consent' then raise exception 'withdrawal did not stop collection'; end if;
  perform public.lean13_consent(actor,'delete');
  if jsonb_array_length(public.lean13_snapshot(null,false,false)->'events') <> 1 then
    raise exception 'deletion did not preserve only the controlled probe';
  end if;
end $$;
reset role;
do $$
begin
  if has_function_privilege('anon','public.lean13_record(jsonb)','EXECUTE') then
    raise exception 'anonymous database caller has write access';
  end if;
end $$;
rollback;
