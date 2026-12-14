create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create extension if not exists supabase_vault with schema vault;

alter table private.reservation_events
  drop constraint reservation_events_kind_check,
  add constraint reservation_events_kind_check check (kind in (
    'confirmation_requested', 'confirmed', 'cancelled', 'purchased', 'purchase_undone',
    'quantity_reduced', 'gift_deleted', 'list_deleted', 'personal_link_recovered', 'reminder'
  )),
  add column mail_first_attempt_at timestamptz,
  add column mail_claimed_at timestamptz,
  add column mail_lease uuid;

alter table private.reservation_events rename column test_delivered_at to mail_delivered_at;
alter table private.reservation_events drop column test_claimed_at;
drop function public.claim_reservation_test_email(uuid);
drop function public.finish_reservation_test_email(uuid, boolean);

create unique index reservation_events_single_reminder
  on private.reservation_events (reservation_id) where kind = 'reminder';
create index reservation_events_unsent_email on private.reservation_events (created_at)
  where mail_delivered_at is null and kind in (
    'confirmation_requested', 'confirmed', 'quantity_reduced', 'gift_deleted',
    'list_deleted', 'personal_link_recovered', 'reminder'
  );
create index gift_reservations_reminder_due on private.gift_reservations (confirmed_at)
  where status = 'reserved';

create table private.reservation_link_requests (
  list_id uuid not null references public.gift_lists (id) on delete cascade,
  email_hash bytea not null,
  requested_at timestamptz not null,
  primary key (list_id, email_hash)
);
alter table private.reservation_link_requests enable row level security;

create function public.recover_reservation_links(token uuid, guest_email text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  list uuid;
  normalized_email text := lower(btrim(guest_email));
  as_of timestamptz := statement_timestamp();
begin
  if normalized_email is null or length(normalized_email) > 254
    or normalized_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    return;
  end if;
  select l.id into list from public.gift_lists as l
  where l.share_token = token and l.status in ('active', 'closed') for share;
  if not found then
    return;
  end if;

  insert into private.reservation_link_requests as req (list_id, email_hash, requested_at)
  values (list, sha256(convert_to(normalized_email, 'UTF8')), as_of)
  on conflict (list_id, email_hash) do update set requested_at = excluded.requested_at
  where req.requested_at <= as_of - interval '5 minutes';
  if not found then
    return;
  end if;

  insert into private.reservation_events (reservation_id, kind)
  select r.id, 'personal_link_recovered'
  from private.gift_reservations as r
  where r.list_id = list and r.email = normalized_email and r.status in ('reserved', 'purchased');
end;
$$;

create function private.queue_reservation_reminders(as_of timestamptz)
returns void
language sql set search_path = ''
as $$
  insert into private.reservation_events (reservation_id, kind)
  select r.id, 'reminder'
  from private.gift_reservations as r
  join public.gift_lists as l on l.id = r.list_id
  where r.status = 'reserved' and l.status in ('active', 'closed')
    and r.confirmed_at <= as_of - interval '168 hours'
    and not exists (
      select 1 from private.reservation_events as e where e.reservation_id = r.id and e.kind = 'reminder'
    )
  order by r.confirmed_at, r.id
  limit 1000
  on conflict (reservation_id) where kind = 'reminder' do nothing;
$$;

-- Una sola concesión por mensaje. La clave del proveedor es estable durante
-- los reintentos y el plazo es menor que las 24 horas de idempotencia de Resend.
create function public.claim_reservation_email(target_event_id uuid default null)
returns jsonb
language sql security definer set search_path = ''
as $$
  with candidate as (
    select e.id, e.kind, r.email, r.locale,
      coalesce(e.details ->> 'gift', r.gift_name) as gift,
      case when e.kind in ('confirmation_requested', 'confirmed') then e.details ->> 'token'
           when e.kind in ('personal_link_recovered', 'reminder') then confirmation.details ->> 'token'
      end as token
    from private.reservation_events as e
    join private.gift_reservations as r on r.id = e.reservation_id
    left join public.gift_lists as l on l.id = r.list_id
    left join private.reservation_events as confirmation
      on confirmation.reservation_id = r.id and confirmation.kind = 'confirmed'
      and e.kind in ('personal_link_recovered', 'reminder')
    where (target_event_id is null or e.id = target_event_id)
      and e.mail_delivered_at is null
      and (e.mail_claimed_at is null or e.mail_claimed_at <= statement_timestamp() - interval '1 minute')
      and (e.mail_first_attempt_at is null
        or e.mail_first_attempt_at > statement_timestamp() - interval '23 hours')
      and case e.kind
        when 'confirmation_requested' then r.status = 'pending' and r.expires_at > statement_timestamp()
        when 'confirmed' then r.status in ('reserved', 'purchased')
        when 'personal_link_recovered' then r.status in ('reserved', 'purchased')
          and e.created_at > statement_timestamp() - interval '24 hours'
        when 'reminder' then r.status = 'reserved' and l.status in ('active', 'closed')
        else e.kind in ('quantity_reduced', 'gift_deleted', 'list_deleted')
      end
    order by case e.kind when 'confirmation_requested' then 0 when 'confirmed' then 1 else 2 end,
      e.created_at, e.id
    limit 1
    for update of e skip locked
  )
  update private.reservation_events as e
  set mail_claimed_at = statement_timestamp(),
    mail_first_attempt_at = coalesce(e.mail_first_attempt_at, statement_timestamp()),
    mail_lease = gen_random_uuid()
  from candidate
  where e.id = candidate.id
  returning jsonb_build_object('id', e.id, 'lease', e.mail_lease, 'kind', candidate.kind,
    'gift', candidate.gift, 'token', candidate.token, 'locale', candidate.locale, 'email', candidate.email);
$$;

-- La decisión de enviar se toma inmediatamente antes de contactar al proveedor.
-- Los bloqueos coordinan esa decisión con los cambios de la lista y la reserva.
create function public.authorize_reservation_reminder(event_id uuid, lease uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  target_list uuid;
begin
  select l.id into target_list from private.reservation_events as e
  join private.gift_reservations as r on r.id = e.reservation_id
  join public.gift_lists as l on l.id = r.list_id
  where e.id = event_id and e.mail_lease = lease and e.kind = 'reminder'
    and l.status in ('active', 'closed')
  for share of l;
  if target_list is not null then
    perform 1 from private.reservation_events as e
    join private.gift_reservations as r on r.id = e.reservation_id
    where e.id = event_id and e.mail_lease = lease and e.kind = 'reminder'
      and e.mail_claimed_at > clock_timestamp() - interval '1 minute'
      and r.status = 'reserved'
    for share of r, e;
    if found then
      return true;
    end if;
  end if;

  -- Si el primer reclamo nunca llegó al proveedor, aún no empezó su ventana
  -- de idempotencia. Los reclamos que ya pudieron enviar conservan su plazo.
  update private.reservation_events as e
  set mail_first_attempt_at = case when e.mail_first_attempt_at = e.mail_claimed_at
        then null else e.mail_first_attempt_at end,
    mail_lease = null, mail_claimed_at = null
  where e.id = event_id and e.mail_lease = lease and e.kind = 'reminder';
  return false;
end;
$$;

create function public.finish_reservation_email(event_id uuid, lease uuid)
returns void
language sql security definer set search_path = ''
as $$
  update private.reservation_events as e
  set mail_delivered_at = statement_timestamp(), mail_lease = null, mail_claimed_at = null
  where e.id = event_id and e.mail_lease = lease and e.mail_delivered_at is null;
$$;

create function private.run_reservation_mail_job()
returns void
language plpgsql set search_path = ''
as $$
declare
  endpoint text;
  secret text;
begin
  perform private.queue_reservation_reminders(statement_timestamp());
  delete from private.reservation_link_requests where requested_at <= statement_timestamp() - interval '15 minutes';

  select decrypted_secret into endpoint from vault.decrypted_secrets where name = 'reservation_mail_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'reservation_mail_secret';
  if endpoint is not null and secret is not null then
    perform net.http_post(url := endpoint,
      headers := jsonb_build_object('Authorization', 'Bearer ' || secret),
      timeout_milliseconds := 55000);
  end if;
end;
$$;

revoke all on function private.queue_reservation_reminders(timestamptz),
  private.run_reservation_mail_job() from public, anon, authenticated;
revoke all on function public.claim_reservation_email(uuid), public.finish_reservation_email(uuid, uuid),
  public.authorize_reservation_reminder(uuid, uuid), public.recover_reservation_links(uuid, text)
  from public, anon, authenticated;
grant execute on function public.claim_reservation_email(uuid), public.finish_reservation_email(uuid, uuid),
  public.authorize_reservation_reminder(uuid, uuid)
  to service_role;
grant execute on function public.recover_reservation_links(uuid, text) to anon, authenticated;

select cron.schedule('regalitos-reservation-mail', '* * * * *',
  'select private.run_reservation_mail_job()');
