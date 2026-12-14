-- Límites breves por lista para proteger el buzón entre distintas direcciones.
create index gift_reservations_list_requested_at
  on private.gift_reservations (list_id, requested_at);

create index reservation_link_requests_list_requested_at
  on private.reservation_link_requests (list_id, requested_at);

create or replace function public.request_gift_reservation(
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

  -- Serializar el cupo por lista también cuando cambian el regalo o el correo.
  perform pg_advisory_xact_lock(hashtextextended(target_list.id::text, 31));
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
  if (select count(*) from private.gift_reservations as r
      where r.list_id = target_list.id
        and r.requested_at > as_of - interval '5 minutes') >= 60 then
    return '{"status":"busy"}';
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

create or replace function public.recover_reservation_links(token uuid, guest_email text)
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

  perform pg_advisory_xact_lock(hashtextextended(list::text, 32));
  if (select count(*) from private.reservation_link_requests as req
      where req.list_id = list
        and req.requested_at > as_of - interval '5 minutes') >= 60 then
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
