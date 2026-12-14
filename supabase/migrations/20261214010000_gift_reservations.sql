-- Las referencias se conservan cuando se elimina el regalo o la lista para
-- que el buzón de salida pueda avisar a quienes ya habían confirmado.
create table private.gift_reservations (
  id uuid primary key default gen_random_uuid(),
  gift_id uuid not null,
  list_id uuid not null,
  gift_name text not null,
  guest_name text not null,
  email text not null,
  locale text not null check (locale in ('es', 'en')),
  quantity integer not null check (quantity > 0),
  status text not null check (status in ('pending', 'reserved', 'purchased', 'cancelled', 'removed')),
  version integer not null default 1,
  requested_at timestamptz not null,
  expires_at timestamptz not null,
  confirmed_at timestamptz,
  confirmation_hash bytea not null unique,
  personal_hash bytea unique
);

create index gift_reservations_gift on private.gift_reservations (gift_id, status);
create index gift_reservations_list on private.gift_reservations (list_id);
create index gift_reservations_mail_rate
  on private.gift_reservations (list_id, email, requested_at);

create table private.reservation_events (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references private.gift_reservations (id),
  kind text not null check (kind in (
    'confirmation_requested', 'confirmed', 'cancelled', 'purchased', 'purchase_undone',
    'quantity_reduced', 'gift_deleted', 'list_deleted'
  )),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default clock_timestamp(),
  test_claimed_at timestamptz,
  test_delivered_at timestamptz
);
create index reservation_events_reservation
  on private.reservation_events (reservation_id, created_at);

create table private.gift_list_first_reservations (
  list_id uuid primary key references public.gift_lists (id) on delete cascade,
  confirmed_at timestamptz not null
);

alter table private.gift_reservations enable row level security;
alter table private.reservation_events enable row level security;
alter table private.gift_list_first_reservations enable row level security;

create function private.gift_commitments(gift uuid, as_of timestamptz)
returns table (reserved bigint, purchased bigint, next_expiry timestamptz)
language sql stable set search_path = ''
as $$
  select coalesce(sum(r.quantity) filter (where r.status in ('pending', 'reserved')), 0),
    coalesce(sum(r.quantity) filter (where r.status = 'purchased'), 0),
    min(r.expires_at) filter (where r.status = 'pending')
  from private.gift_reservations as r
  where r.gift_id = gift and (
    r.status in ('reserved', 'purchased')
    or (r.status = 'pending' and r.expires_at > as_of)
  );
$$;

-- El canal privado solo transmite una señal. Cada lectura vuelve a validar
-- el enlace y aplica las reglas de privacidad de la galería.
create function private.reservation_channel_allowed()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from private.accessible_gift_lists as l
    where l.share_token = substring((select realtime.topic())
      from '^reservations:([0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$')::uuid
  );
$$;
revoke all on function private.reservation_channel_allowed() from public;
grant execute on function private.reservation_channel_allowed() to anon, authenticated;
create policy "Leer señales con el enlace privado vigente"
  on realtime.messages for select to anon, authenticated
  using (extension = 'broadcast' and (select private.reservation_channel_allowed()));

create function private.broadcast_reservation_change(token uuid)
returns void
language sql set search_path = ''
as $$
  select realtime.send('{}'::jsonb, 'changed', 'reservations:' || token::text, true)
  where token is not null;
$$;

create function public.request_gift_reservation(
  token uuid, gift uuid, guest_name text, guest_email text, units integer, language_code text
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  target_list public.gift_lists;
  target_gift public.gifts;
  counts record;
  as_of timestamptz;
  code uuid := gen_random_uuid();
  reservation uuid;
  event_id uuid;
  normalized_email text := lower(btrim(guest_email));
begin
  if guest_name is null or length(btrim(guest_name)) not between 1 and 120
    or guest_name !~ '[^[:space:]]'
    or normalized_email is null or length(normalized_email) > 254
    or normalized_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or units is null or units < 1 or language_code is null or language_code not in ('es', 'en') then
    return '{"status":"invalid"}';
  end if;

  -- Validar el enlace y bloquear su revocación mientras se apartan unidades.
  select * into target_list from public.gift_lists as l
  where l.share_token = token and l.status = 'active'
    and l.creator_id is distinct from (select auth.uid())
  for share;
  if not found then
    return '{"status":"closed"}';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(target_list.id::text || ':' || normalized_email, 7));
  select * into target_gift from public.gifts as g
  where g.id = gift and g.list_id = target_list.id for update;
  if not found then
    return '{"status":"unavailable"}';
  end if;
  as_of := clock_timestamp();
  select * into counts from private.gift_commitments(gift, as_of);
  if units > target_gift.quantity - counts.reserved - counts.purchased then
    return '{"status":"unavailable"}';
  end if;
  if (select count(*) from private.gift_reservations as r
      where r.list_id = target_list.id and r.email = normalized_email
        and r.requested_at > as_of - interval '15 minutes') >= 8 then
    return '{"status":"limited"}';
  end if;

  insert into private.gift_reservations (
    gift_id, list_id, gift_name, guest_name, email, locale, quantity, status,
    requested_at, expires_at, confirmation_hash
  ) values (
    gift, target_list.id, target_gift.name, btrim(guest_name), normalized_email,
    language_code, units, 'pending', as_of, as_of + interval '15 minutes',
    sha256(convert_to(code::text, 'UTF8'))
  ) returning id into reservation;

  insert into private.reservation_events (reservation_id, kind, details)
  values (reservation, 'confirmation_requested', jsonb_build_object('token', code))
  returning id into event_id;
  perform private.broadcast_reservation_change(token);
  return jsonb_build_object('status', 'pending', 'event_id', event_id);
end;
$$;

create function public.confirm_gift_reservation(code uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  reservation private.gift_reservations;
  target_list public.gift_lists;
  personal_code uuid := gen_random_uuid();
  event_id uuid;
  as_of timestamptz;
begin
  select * into reservation from private.gift_reservations as r
  where r.confirmation_hash = sha256(convert_to(code::text, 'UTF8'));
  if not found then
    return '{"status":"unavailable"}';
  end if;

  -- Mismo orden de bloqueo que al apartar unidades. El cierre, archivo o
  -- revocación no invalidan una solicitud que ya apartó unidades.
  select * into target_list from public.gift_lists as l where l.id = reservation.list_id for share;
  perform 1 from public.gifts as g where g.id = reservation.gift_id for update;
  select * into reservation from private.gift_reservations as r where r.id = reservation.id for update;

  if reservation.confirmed_at is not null then
    select e.id into event_id from private.reservation_events as e
    where e.reservation_id = reservation.id and e.kind = 'confirmed';
    return jsonb_build_object('status', 'confirmed', 'event_id', event_id);
  end if;
  as_of := clock_timestamp();
  if reservation.status <> 'pending' or reservation.expires_at <= as_of then
    return '{"status":"expired"}';
  end if;

  update private.gift_reservations
  set status = 'reserved', confirmed_at = as_of, version = version + 1,
    personal_hash = sha256(convert_to(personal_code::text, 'UTF8'))
  where id = reservation.id;
  insert into private.gift_list_first_reservations values (reservation.list_id, as_of)
  on conflict do nothing;
  insert into private.reservation_events (reservation_id, kind, details)
  values (reservation.id, 'confirmed', jsonb_build_object('token', personal_code))
  returning id into event_id;

  if target_list.status in ('active', 'closed') then
    perform private.broadcast_reservation_change(target_list.share_token);
  end if;
  return jsonb_build_object('status', 'confirmed', 'event_id', event_id);
end;
$$;

create function public.personal_gift_reservation(code uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'gift', coalesce(g.name, r.gift_name), 'quantity', r.quantity,
    'status', r.status, 'version', r.version
  )
  from private.gift_reservations as r
  left join public.gifts as g on g.id = r.gift_id
  where r.personal_hash = sha256(convert_to(code::text, 'UTF8'));
$$;

create function public.manage_gift_reservation(
  code uuid, expected_version integer, operation text, units integer default null
)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  reservation private.gift_reservations;
  event_kind text;
  new_status text;
  new_quantity integer;
  token uuid;
begin
  select * into reservation from private.gift_reservations as r
  where r.personal_hash = sha256(convert_to(code::text, 'UTF8'));
  if not found then
    return 'unavailable';
  end if;

  perform 1 from public.gifts as g where g.id = reservation.gift_id for update;
  select * into reservation from private.gift_reservations as r where r.id = reservation.id for update;

  if operation = 'cancel' and reservation.status = 'cancelled' then
    return 'ok';
  end if;
  if reservation.version is distinct from expected_version then
    return 'changed';
  end if;

  new_quantity := reservation.quantity;
  if operation = 'cancel' and reservation.status = 'reserved' then
    new_status := 'cancelled';
    event_kind := 'cancelled';
  elsif operation = 'buy' and reservation.status = 'reserved'
    and units between 1 and reservation.quantity then
    new_status := 'purchased';
    new_quantity := units;
    event_kind := 'purchased';
  elsif operation = 'undo' and reservation.status = 'purchased' then
    new_status := 'reserved';
    event_kind := 'purchase_undone';
  else
    return 'changed';
  end if;

  update private.gift_reservations
  set status = new_status, quantity = new_quantity, version = version + 1
  where id = reservation.id;
  insert into private.reservation_events (reservation_id, kind, details)
  values (reservation.id, event_kind,
    jsonb_build_object('quantity', new_quantity, 'released',
      case when operation = 'cancel' then reservation.quantity
           else reservation.quantity - new_quantity end));

  select l.share_token into token from private.accessible_gift_lists as l
  where l.id = reservation.list_id;
  perform private.broadcast_reservation_change(token);
  return 'ok';
end;
$$;

create function public.creator_gift_reservations(target_list_id uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'name', r.guest_name, 'gift', g.name, 'quantity', r.quantity, 'status', r.status
  ) order by r.confirmed_at, r.id), '[]'::jsonb)
  from public.gift_lists as l
  join private.gift_reservations as r on r.list_id = l.id
  join public.gifts as g on g.id = r.gift_id
  where l.id = target_list_id and l.mode = 'other' and l.creator_id = (select auth.uid())
    and (select auth.jwt() -> 'app_metadata' ->> 'provider') = 'google'
    and r.status in ('reserved', 'purchased');
$$;

create or replace function public.shared_list_gallery(token uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'name', l.name, 'cover', l.cover, 'occasion', l.occasion,
    'event_date', l.event_date, 'welcome', l.welcome, 'description', l.description,
    'status', l.status,
    'is_guest', (select auth.uid()) is distinct from l.creator_id,
    'show_availability', l.mode = 'other' or l.creator_id is distinct from (select auth.uid()),
    'next_expiry', gallery.next_expiry,
    'gifts', coalesce(gallery.gifts, '[]'::jsonb)
  )
  from private.accessible_gift_lists as l
  cross join lateral (
    select jsonb_agg(jsonb_build_object(
      'id', g.id, 'name', g.name, 'description', g.description, 'price', g.price,
      'currency', g.currency, 'priority', g.priority, 'link', g.link,
      'has_image', g.image_id is not null,
      'units', case when l.mode = 'self' and l.creator_id = (select auth.uid()) then null
                    else jsonb_build_object(
                      'available', greatest(0, g.quantity - c.reserved - c.purchased),
                      'reserved', c.reserved, 'purchased', c.purchased)
               end
    ) order by g.created_at, g.id) as gifts,
      min(c.next_expiry) as next_expiry
    from public.gifts as g
    left join lateral private.gift_commitments(g.id, statement_timestamp()) as c
      on l.mode = 'other' or l.creator_id is distinct from (select auth.uid())
    where g.list_id = l.id
  ) as gallery
  where l.share_token = token;
$$;

create function private.reservation_gift_changed()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  target_list public.gift_lists;
  counts record;
begin
  if tg_op = 'DELETE' then
    select * into target_list from public.gift_lists as l where l.id = old.list_id;
    insert into private.reservation_events (reservation_id, kind, details)
    select r.id,
      case when target_list.id is null then 'list_deleted' else 'gift_deleted' end,
      jsonb_build_object('gift', old.name, 'quantity', r.quantity)
    from private.gift_reservations as r
    where r.gift_id = old.id and r.status in ('reserved', 'purchased');

    update private.gift_reservations
    set status = 'removed', gift_name = old.name, version = version + 1
    where gift_id = old.id and status in ('pending', 'reserved', 'purchased');
  else
    select * into target_list from public.gift_lists as l where l.id = new.list_id;
    if tg_op = 'UPDATE' and new.quantity < old.quantity then
      select * into counts from private.gift_commitments(new.id, clock_timestamp());
      if counts.reserved + counts.purchased > new.quantity then
        insert into private.reservation_events (reservation_id, kind, details)
        select r.id, 'quantity_reduced',
          jsonb_build_object('gift', new.name, 'quantity', r.quantity, 'desired_quantity', new.quantity)
        from private.gift_reservations as r
        where r.gift_id = new.id and r.status in ('reserved', 'purchased');
      end if;
    end if;
  end if;
  if target_list.status in ('active', 'closed') then
    perform private.broadcast_reservation_change(target_list.share_token);
  end if;
  return null;
end;
$$;
create trigger reservation_gift_changed after insert or update or delete on public.gifts
  for each row execute function private.reservation_gift_changed();

create function private.reservation_list_changed()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.broadcast_reservation_change(old.share_token);
  if tg_op = 'UPDATE' and new.share_token is distinct from old.share_token then
    perform private.broadcast_reservation_change(new.share_token);
  end if;
  return null;
end;
$$;
create trigger reservation_list_changed after update of status, share_token or delete on public.gift_lists
  for each row execute function private.reservation_list_changed();

-- El adaptador de Mailpit usa eventos ya escritos. Nunca recibe el mensaje del
-- cliente, y solo el servidor puede leer el destinatario o el enlace.
create function public.claim_reservation_test_email(event_id uuid)
returns jsonb
language sql security definer set search_path = ''
as $$
  update private.reservation_events as e set test_claimed_at = statement_timestamp()
  from private.gift_reservations as r
  where e.id = event_id and e.reservation_id = r.id and e.test_delivered_at is null
    and (e.test_claimed_at is null or e.test_claimed_at < statement_timestamp() - interval '30 seconds')
    and (
      (e.kind = 'confirmation_requested' and r.status = 'pending' and r.expires_at > statement_timestamp())
      or e.kind = 'confirmed'
    )
  returning jsonb_build_object('kind', e.kind, 'token', e.details -> 'token',
    'locale', r.locale, 'email', r.email);
$$;

create function public.finish_reservation_test_email(event_id uuid, sent boolean)
returns void
language sql security definer set search_path = ''
as $$
  update private.reservation_events
  set test_claimed_at = null,
    test_delivered_at = case when sent then clock_timestamp() end
  where id = event_id and test_claimed_at is not null and test_delivered_at is null;
$$;

revoke all on function private.gift_commitments(uuid, timestamptz),
  private.broadcast_reservation_change(uuid), private.reservation_gift_changed(),
  private.reservation_list_changed() from public, anon, authenticated;
revoke all on function public.request_gift_reservation(uuid, uuid, text, text, integer, text),
  public.confirm_gift_reservation(uuid), public.personal_gift_reservation(uuid),
  public.manage_gift_reservation(uuid, integer, text, integer), public.creator_gift_reservations(uuid),
  public.claim_reservation_test_email(uuid), public.finish_reservation_test_email(uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.request_gift_reservation(uuid, uuid, text, text, integer, text),
  public.confirm_gift_reservation(uuid), public.personal_gift_reservation(uuid),
  public.manage_gift_reservation(uuid, integer, text, integer) to anon, authenticated;
grant execute on function public.creator_gift_reservations(uuid) to authenticated;
grant execute on function public.claim_reservation_test_email(uuid),
  public.finish_reservation_test_email(uuid, boolean) to service_role;
