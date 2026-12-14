create table private.analytics_events (
  id uuid primary key default gen_random_uuid(),
  event text not null check (event in (
    'user_registered', 'list_created', 'gift_added', 'list_shared',
    'list_first_reservation_confirmed', 'reservation_confirmed', 'purchase_declared'
  )),
  list_key text check (list_key ~ '^[0-9a-f]{64}$'),
  occurred_at timestamptz not null default clock_timestamp(),
  lease uuid,
  retry_at timestamptz not null default '-infinity',
  check ((event = 'user_registered') = (list_key is null))
);

alter table private.analytics_events enable row level security;
revoke all on private.analytics_events from public, anon, authenticated;
create index analytics_events_pending on private.analytics_events (retry_at, occurred_at, id);
create index analytics_events_lease on private.analytics_events (lease) where lease is not null;

create function private.analytics_list_key(list_id uuid)
returns text
language sql immutable strict set search_path = ''
as $$
  select encode(sha256(convert_to('regalitos:analytics:' || list_id::text, 'UTF8')), 'hex');
$$;

create function private.record_analytics_event()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  event_name text := TG_ARGV[0];
  target_list uuid;
  event_time timestamptz := clock_timestamp();
begin
  case event_name
    when 'user_registered' then null;
    when 'list_created' then target_list := new.id;
    when 'list_shared' then
      target_list := new.list_id;
      event_time := new.visited_at;
    when 'list_first_reservation_confirmed' then
      target_list := new.list_id;
      event_time := new.confirmed_at;
    when 'gift_added' then target_list := new.list_id;
    else
      event_name := case new.kind
        when 'confirmed' then 'reservation_confirmed'
        when 'purchased' then 'purchase_declared'
      end;
      select r.list_id into strict target_list
      from private.gift_reservations as r
      where r.id = new.reservation_id;
      event_time := new.created_at;
  end case;

  insert into private.analytics_events (event, list_key, occurred_at)
  values (event_name, private.analytics_list_key(target_list), event_time);
  return null;
end;
$$;

revoke all on function private.record_analytics_event() from public, anon, authenticated;

create trigger analytics_user_registered after insert on public.accounts
for each row execute function private.record_analytics_event('user_registered');
create trigger analytics_list_created after insert on public.gift_lists
for each row execute function private.record_analytics_event('list_created');
create trigger analytics_gift_added after insert on public.gifts
for each row execute function private.record_analytics_event('gift_added');
create trigger analytics_list_shared after insert on private.gift_list_first_visits
for each row execute function private.record_analytics_event('list_shared');
create trigger analytics_first_confirmation after insert on private.gift_list_first_reservations
for each row execute function private.record_analytics_event('list_first_reservation_confirmed');
create trigger analytics_reservation_event after insert on private.reservation_events
for each row when (new.kind in ('confirmed', 'purchased'))
execute function private.record_analytics_event('reservation');

-- Conserva el recorrido de las listas que ya tenían visitas o confirmaciones.
insert into private.analytics_events (event, list_key, occurred_at)
select 'list_shared', private.analytics_list_key(list_id), visited_at
from private.gift_list_first_visits
union all
select 'list_first_reservation_confirmed', private.analytics_list_key(list_id), confirmed_at
from private.gift_list_first_reservations;

create view private.shared_list_conversion as
select count(*) as shared_lists, count(r.list_id) as converted_lists,
  100.0 * count(r.list_id) / nullif(count(*), 0) as percentage
from private.gift_list_first_visits as v
left join private.gift_list_first_reservations as r using (list_id);

create function public.claim_analytics_events(lease uuid)
returns jsonb
language sql security definer set search_path = ''
as $$
  with pending as (
    select id from private.analytics_events
    where retry_at <= statement_timestamp()
    order by retry_at, occurred_at, id limit 250
    for update skip locked
  ), claimed as (
    update private.analytics_events as e
    set lease = claim_analytics_events.lease, retry_at = statement_timestamp() + interval '2 minutes'
    from pending where e.id = pending.id
    returning e.id, e.event, e.list_key, e.occurred_at
  )
  select coalesce(jsonb_agg(claimed order by occurred_at, id), '[]'::jsonb) from claimed;
$$;

create function public.finish_analytics_events(lease uuid)
returns void
language sql security definer set search_path = ''
as $$
  delete from private.analytics_events as e where e.lease = finish_analytics_events.lease;
$$;

revoke all on function public.claim_analytics_events(uuid), public.finish_analytics_events(uuid)
from public, anon, authenticated;
grant execute on function public.claim_analytics_events(uuid), public.finish_analytics_events(uuid)
to service_role;

create function private.run_analytics_job()
returns void
language plpgsql set search_path = ''
as $$
declare
  endpoint text;
  secret text;
begin
  if not exists (select 1 from private.analytics_events where retry_at <= statement_timestamp()) then
    return;
  end if;
  select decrypted_secret into endpoint from vault.decrypted_secrets where name = 'analytics_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'analytics_cron_secret';
  if endpoint is not null and secret is not null then
    perform net.http_post(url := endpoint,
      headers := jsonb_build_object('Authorization', 'Bearer ' || secret),
      timeout_milliseconds := 30000);
  end if;
end;
$$;

revoke all on function private.run_analytics_job() from public, anon, authenticated;
select cron.schedule('regalitos-analytics', '* * * * *', 'select private.run_analytics_job()');
