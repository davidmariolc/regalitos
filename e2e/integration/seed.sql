-- Fixtures for the disposable Playwright database only.
do $$
begin
  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change_token_current,
    email_change, phone_change, phone_change_token, reauthentication_token
  )
  select gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
    device || '-' || scenario || '@example.test',
    extensions.crypt('regalitos-integration-fixture', extensions.gen_salt('bf')),
    now(), '{"provider":"google","providers":["google"]}', '{}', now(), now(),
    '', '', '', '', '', '', '', ''
  from unnest(array['desktop', 'mobile']) as device
  cross join unnest(array['es-self', 'es-other', 'en-self', 'en-other', 'creator', 'other']) as scenario;

  -- A confirmed reservation that crossed the seven-day reminder threshold.
  with list as (
    insert into public.gift_lists (creator_id, name, status)
    select id, 'Lista para recordatorios', 'active'
    from auth.users where email = 'desktop-other@example.test'
    returning id
  ), gift as (
    insert into public.gifts (list_id, name)
    select id, 'Cuaderno' from list
    returning id, list_id, name
  ), codes as (
    select gen_random_uuid() as confirm_code, gen_random_uuid() as personal_code
  ), reservation as (
    insert into private.gift_reservations (
      gift_id, list_id, gift_name, guest_name, email, locale, quantity, status,
      requested_at, expires_at, confirmed_at, confirmation_hash, personal_hash
    )
    select gift.id, gift.list_id, gift.name, 'Invitado de prueba',
      'reminder@example.test', 'es', 1, 'reserved', now() - interval '7 days 2 minutes',
      now() - interval '7 days 2 minutes' + interval '15 minutes',
      now() - interval '7 days 1 minute',
      sha256(convert_to(codes.confirm_code::text, 'UTF8')),
      sha256(convert_to(codes.personal_code::text, 'UTF8'))
    from gift cross join codes
    returning id
  )
  insert into private.reservation_events (reservation_id, kind, details, mail_delivered_at)
  select reservation.id, 'confirmed', jsonb_build_object('token', codes.personal_code), now()
  from reservation cross join codes;

  perform private.queue_reservation_reminders(clock_timestamp());
end;
$$;
