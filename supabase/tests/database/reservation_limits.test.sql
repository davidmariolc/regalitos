begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email, raw_app_meta_data)
values ('a9000000-0000-4000-8000-000000000001', 'limits-owner@example.test', '{"provider":"google"}');
insert into public.gift_lists (id, creator_id, name, status, share_token, mode_locked)
values ('a9000000-0000-4000-8000-000000000002', 'a9000000-0000-4000-8000-000000000001',
  'Cumpleaños', 'active', 'a9000000-0000-4000-8000-000000000003', true);
insert into public.gifts (id, list_id, name, quantity)
values ('a9000000-0000-4000-8000-000000000004', 'a9000000-0000-4000-8000-000000000002', 'Libro', 20);

set local role anon;
select is(public.request_gift_reservation(
  'a9000000-0000-4000-8000-000000000003', 'a9000000-0000-4000-8000-000000000004',
  'Luis', 'sin-correo', 1, 'es') ->> 'status', 'invalid',
  'El servidor rechaza una dirección inválida antes de apartar una unidad');

select results_eq($$
  select public.request_gift_reservation(
    'a9000000-0000-4000-8000-000000000003', 'a9000000-0000-4000-8000-000000000004',
    'Luis', 'luis@example.test', 1, 'es') ->> 'status'
  from generate_series(1, 8)
$$, array_fill('pending'::text, array[8]), 'Una dirección puede solicitar hasta ocho apartados por lista');

select is(public.request_gift_reservation(
  'a9000000-0000-4000-8000-000000000003', 'a9000000-0000-4000-8000-000000000004',
  'Luis', ' LUIS@EXAMPLE.TEST ', 1, 'es') ->> 'status', 'limited',
  'El límite incluye la misma dirección normalizada');
select is(public.shared_list_gallery('a9000000-0000-4000-8000-000000000003') #> '{gifts,0,units}',
  '{"available":12,"reserved":8,"purchased":0}', 'El límite conserva las unidades disponibles');

reset role;
select is((select count(*) from private.reservation_events as e join private.gift_reservations as r
  on r.id = e.reservation_id where r.list_id = 'a9000000-0000-4000-8000-000000000002'),
  8::bigint, 'La solicitud rechazada tampoco genera un correo');
select results_eq($$select distinct expires_at - requested_at from private.gift_reservations
  where list_id = 'a9000000-0000-4000-8000-000000000002'$$,
  array[interval '15 minutes'], 'El apartado tiene exactamente quince minutos de vigencia');
update private.gift_reservations
set requested_at = clock_timestamp() - interval '16 minutes',
  expires_at = clock_timestamp() - interval '1 minute'
where list_id = 'a9000000-0000-4000-8000-000000000002';

set local role anon;
select is(public.request_gift_reservation(
  'a9000000-0000-4000-8000-000000000003', 'a9000000-0000-4000-8000-000000000004',
  'Luis', 'luis@example.test', 1, 'es') ->> 'status', 'pending',
  'Pasados los quince minutos el invitado puede volver a intentar');

reset role;
insert into private.gift_reservations (
  gift_id, list_id, gift_name, guest_name, email, locale, quantity, status,
  requested_at, expires_at, confirmation_hash
)
select 'a9000000-0000-4000-8000-000000000004', 'a9000000-0000-4000-8000-000000000002',
  'Libro', 'Invitado anterior', 'previo-' || entry || '@example.test', 'es', 1,
  'cancelled', clock_timestamp(), clock_timestamp() + interval '15 minutes',
  sha256(convert_to('test-burst-' || entry, 'UTF8'))
from generate_series(1, 59) as entry;

set local role anon;
select is(public.request_gift_reservation(
  'a9000000-0000-4000-8000-000000000003', 'a9000000-0000-4000-8000-000000000004',
  'Eva', 'eva@example.test', 1, 'es') ->> 'status', 'busy',
  'El cupo breve por lista protege el correo aunque las direcciones sean distintas');
select is(public.shared_list_gallery('a9000000-0000-4000-8000-000000000003') #> '{gifts,0,units}',
  '{"available":19,"reserved":1,"purchased":0}', 'El cupo por lista no aparta unidades adicionales');

reset role;
update private.gift_reservations set requested_at = clock_timestamp() - interval '6 minutes'
where list_id = 'a9000000-0000-4000-8000-000000000002' and status = 'cancelled';
insert into private.reservation_link_requests (list_id, email_hash, requested_at)
select 'a9000000-0000-4000-8000-000000000002',
  sha256(convert_to('test-recovery-' || entry, 'UTF8')), clock_timestamp()
from generate_series(1, 60) as entry;

set local role anon;
select is(public.request_gift_reservation(
  'a9000000-0000-4000-8000-000000000003', 'a9000000-0000-4000-8000-000000000004',
  'Eva', 'eva@example.test', 1, 'es') ->> 'status', 'pending',
  'La lista admite solicitudes de nuevo cuando vence el cupo breve');
select public.recover_reservation_links(
  'a9000000-0000-4000-8000-000000000003', 'eva@example.test');

reset role;
select is((select count(*) from private.reservation_link_requests
  where list_id = 'a9000000-0000-4000-8000-000000000002'), 60::bigint,
  'La recuperación también deja de acumular solicitudes al alcanzar el cupo');
select * from finish();
rollback;
