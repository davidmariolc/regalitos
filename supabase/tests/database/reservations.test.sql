begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_app_meta_data)
values ('a7000000-0000-4000-8000-000000000001', 'creator@example.test', '{"provider":"google"}');
insert into public.gift_lists (id, creator_id, name, status, share_token, mode_locked)
values ('a7000000-0000-4000-8000-000000000002', 'a7000000-0000-4000-8000-000000000001',
  'Cumpleaños', 'active', 'a7000000-0000-4000-8000-000000000003', true);
insert into public.gifts (id, list_id, name)
values ('a7000000-0000-4000-8000-000000000004', 'a7000000-0000-4000-8000-000000000002', 'Libro');

set local role anon;
select is(public.request_gift_reservation(
  'a7000000-0000-4000-8000-000000000003', 'a7000000-0000-4000-8000-000000000004',
  'Luis', 'luis@example.test', 1, 'es') ->> 'status', 'pending', 'Un invitado aparta la última unidad');
select is(public.request_gift_reservation(
  'a7000000-0000-4000-8000-000000000003', 'a7000000-0000-4000-8000-000000000004',
  'Eva', 'eva@example.test', 1, 'es') ->> 'status', 'unavailable', 'El siguiente invitado recibe un aviso');

select is(public.shared_list_gallery('a7000000-0000-4000-8000-000000000003') #> '{gifts,0,units}',
  '{"available":0,"reserved":1,"purchased":0}', 'Una reserva provisional figura como reservada');
select ok(public.shared_list_gallery('a7000000-0000-4000-8000-000000000003') ->> 'next_expiry' is not null,
  'La galería sabe cuándo caduca el siguiente apartado');
select throws_ok(
  $$select public.creator_gift_reservations('a7000000-0000-4000-8000-000000000002')$$,
  '42501', null, 'El invitado no puede consultar nombres de invitados');
select throws_ok(
  $$select public.claim_reservation_email(gen_random_uuid())$$,
  '42501', null, 'El invitado no puede acceder a correos ni enlaces del buzón de salida');

reset role;
select is((select expires_at - requested_at from private.gift_reservations where email = 'luis@example.test'),
  interval '15 minutes', 'La reserva provisional dura exactamente 15 minutos');
select set_config('test.expired', e.details ->> 'token', true),
  set_config('test.mail', e.id::text, true)
from private.reservation_events as e join private.gift_reservations as r on r.id = e.reservation_id
where e.kind = 'confirmation_requested' and r.email = 'luis@example.test';
set local role service_role;
select set_config('test.claim', public.claim_reservation_email(current_setting('test.mail')::uuid)::text, true);
select is(current_setting('test.claim')::jsonb ->> 'email',
  'luis@example.test', 'Solo el servicio recoge el correo de verificación');
select ok(public.claim_reservation_email(current_setting('test.mail')::uuid) is null,
  'Otro envío no recoge un evento en curso');
reset role;
update private.reservation_events set mail_claimed_at = clock_timestamp() - interval '2 minutes'
where id = current_setting('test.mail')::uuid;
set local role service_role;
select set_config('test.retry', public.claim_reservation_email(current_setting('test.mail')::uuid)::text, true);
select is(current_setting('test.retry')::jsonb ->> 'id', current_setting('test.mail'),
  'Un fallo deja el mensaje disponible con la misma clave de idempotencia');
select public.finish_reservation_email(current_setting('test.mail')::uuid,
  (current_setting('test.claim')::jsonb ->> 'lease')::uuid);
select ok(public.claim_reservation_email(current_setting('test.mail')::uuid) is null,
  'Terminar un envío anterior no interfiere con el reintento en curso');
select public.finish_reservation_email(current_setting('test.mail')::uuid,
  (current_setting('test.retry')::jsonb ->> 'lease')::uuid);
reset role;
update private.reservation_events set mail_claimed_at = null where id = current_setting('test.mail')::uuid;
set local role service_role;
select ok(public.claim_reservation_email(current_setting('test.mail')::uuid) is null,
  'Un mensaje ya enviado no se envía otra vez');
reset role;
update private.gift_reservations set expires_at = clock_timestamp() - interval '1 second'
where email = 'luis@example.test';
set local role anon;
select is(public.shared_list_gallery('a7000000-0000-4000-8000-000000000003') #> '{gifts,0,units}',
  '{"available":1,"reserved":0,"purchased":0}', 'Al vencer, la unidad queda libre sin procesar una cola');
select is(public.confirm_gift_reservation(current_setting('test.expired')::uuid) ->> 'status',
  'expired', 'El enlace vencido no recupera la unidad');
select is(public.request_gift_reservation(
  'a7000000-0000-4000-8000-000000000003', 'a7000000-0000-4000-8000-000000000004',
  'Eva', 'eva@example.test', 1, 'en') ->> 'status', 'pending', 'Otro invitado puede apartar la unidad liberada');

reset role;
insert into public.gift_lists (id, creator_id, name, status, share_token, mode, mode_locked)
values ('a7000000-0000-4000-8000-000000000005', 'a7000000-0000-4000-8000-000000000001',
  'Graduación', 'active', 'a7000000-0000-4000-8000-000000000006', 'other', true);
insert into public.gifts (id, list_id, name, quantity) values
  ('a7000000-0000-4000-8000-000000000007', 'a7000000-0000-4000-8000-000000000005', 'Cuaderno', 5),
  ('a7000000-0000-4000-8000-000000000008', 'a7000000-0000-4000-8000-000000000005', 'Entrada', 5);
set local role anon;
select is(public.request_gift_reservation(
  'a7000000-0000-4000-8000-000000000003', 'a7000000-0000-4000-8000-000000000007',
  'Rocío', 'rocio@example.test', 5, 'es') ->> 'status', 'unavailable', 'El enlace no autoriza reservar en otra lista');
select is(public.request_gift_reservation(
  'a7000000-0000-4000-8000-000000000006', 'a7000000-0000-4000-8000-000000000007',
  'Rocío', 'rocio@example.test', 5, 'es') ->> 'status', 'pending', 'Se pueden apartar cinco unidades');
select is(public.request_gift_reservation(
  'a7000000-0000-4000-8000-000000000006', 'a7000000-0000-4000-8000-000000000008',
  'Álex', 'alex@example.test', 4, 'es') ->> 'status', 'pending', 'Se pueden apartar cuatro entradas');

reset role;
select set_config('test.confirm_' || split_part(r.email, '@', 1), e.details ->> 'token', true)
from private.reservation_events as e join private.gift_reservations as r on r.id = e.reservation_id
where e.kind = 'confirmation_requested' and r.email in (
  'eva@example.test', 'rocio@example.test', 'alex@example.test'
);
set local role anon;
select is(public.confirm_gift_reservation(current_setting('test.confirm_eva')::uuid) ->> 'status',
  'confirmed', 'La unidad liberada se confirma para el segundo invitado');
select set_config('test.confirmed_rocio', public.confirm_gift_reservation(current_setting('test.confirm_rocio')::uuid)::text, true);
select is(current_setting('test.confirmed_rocio')::jsonb ->> 'status',
  'confirmed', 'La confirmación dentro del plazo conserva las unidades');
select is(public.confirm_gift_reservation(current_setting('test.confirm_rocio')::uuid),
  current_setting('test.confirmed_rocio')::jsonb, 'Una segunda confirmación reutiliza el mismo evento');
select is(public.confirm_gift_reservation(current_setting('test.confirm_alex')::uuid) ->> 'status',
  'confirmed', 'La segunda reserva de la lista se confirma independientemente');
select ok(public.personal_gift_reservation(current_setting('test.confirm_rocio')::uuid) is null,
  'Confirmar no otorga acceso con el mismo enlace');
select results_eq($$select public.shared_list_gallery('a7000000-0000-4000-8000-000000000006')
  #> '{gifts,0,units}'$$, array['{"available":0,"reserved":5,"purchased":0}'::jsonb],
  'Confirmar mantiene el mismo total reservado para el primer regalo');
select ok(position('example.test' in public.shared_list_gallery('a7000000-0000-4000-8000-000000000006')::text) = 0,
  'La galería no devuelve correos');
select ok(position('Rocío' in public.shared_list_gallery('a7000000-0000-4000-8000-000000000006')::text) = 0,
  'La galería no devuelve nombres de invitados');

reset role;
select set_config('test.manage_' || split_part(r.email, '@', 1), e.details ->> 'token', true)
from private.reservation_events as e join private.gift_reservations as r on r.id = e.reservation_id
where e.kind = 'confirmed' and r.email in ('rocio@example.test', 'alex@example.test', 'eva@example.test');
select is((select count(*) from private.gift_list_first_reservations
  where list_id = 'a7000000-0000-4000-8000-000000000005'), 1::bigint, 'La métrica cuenta cada lista una vez');
update private.gift_reservations set expires_at = clock_timestamp() - interval '30 days'
where email in ('alex@example.test', 'rocio@example.test');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a7000000-0000-4000-8000-000000000001","app_metadata":{"provider":"google"}}';
select is(public.shared_list_gallery('a7000000-0000-4000-8000-000000000003') #> '{gifts,0,units}',
  'null'::jsonb, 'Para mí oculta los recuentos a quien creó la lista');
select is(public.shared_list_gallery('a7000000-0000-4000-8000-000000000003') -> 'next_expiry',
  'null'::jsonb, 'Para mí oculta el próximo vencimiento');
select is(public.creator_gift_reservations('a7000000-0000-4000-8000-000000000002'),
  '[]'::jsonb, 'Para mí oculta las reservas confirmadas también en el RPC directo');
select is((public.creator_gift_reservations('a7000000-0000-4000-8000-000000000005') -> 0) - 'id',
  '{"name":"Rocío","gift":"Cuaderno","quantity":5,"status":"reserved"}'::jsonb,
  'Para otra persona muestra el nombre, el regalo y la cantidad sin correo');
select throws_ok($$select * from private.gift_reservations$$, '42501', null,
  'El creador no consulta directamente las reservas privadas');
update public.gifts set quantity = 2 where name = 'Entrada';
select is(public.shared_list_gallery('a7000000-0000-4000-8000-000000000006') #> '{gifts,1,units}',
  '{"available":0,"reserved":4,"purchased":0}', 'Reducir de cinco a dos conserva las cuatro comprometidas');

set local request.jwt.claims = '{"sub":"a7000000-0000-4000-8000-000000000009","app_metadata":{"provider":"google"}}';
select is(public.creator_gift_reservations('a7000000-0000-4000-8000-000000000005'),
  '[]'::jsonb, 'Otra cuenta no obtiene las reservas por id');
set local role anon;
set local request.jwt.claims = '{}';
select is(public.manage_gift_reservation(current_setting('test.manage_rocio')::uuid, 2, 'buy', 3),
  'ok', 'Se puede comprar tres de cinco');
select is(public.shared_list_gallery('a7000000-0000-4000-8000-000000000006') #> '{gifts,0,units}',
  '{"available":2,"reserved":0,"purchased":3}', 'La compra parcial libera dos unidades');
select is(public.manage_gift_reservation(current_setting('test.manage_rocio')::uuid, 3, 'undo'),
  'ok', 'El enlace personal permite deshacer la compra');
select is(public.shared_list_gallery('a7000000-0000-4000-8000-000000000006') #> '{gifts,0,units}',
  '{"available":2,"reserved":3,"purchased":0}', 'Deshacer no recupera las unidades ya liberadas');
select is(public.manage_gift_reservation(current_setting('test.manage_rocio')::uuid, 2, 'buy', 3),
  'changed', 'Una compra desde una pestaña desactualizada no se aplica a la nueva versión');
select is(public.personal_gift_reservation(current_setting('test.manage_rocio')::uuid) ->> 'status',
  'reserved', 'La escritura obsoleta no modifica la reserva');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a7000000-0000-4000-8000-000000000001","app_metadata":{"provider":"google"}}';
update public.gift_lists set status = 'closed' where name = 'Graduación';
set local role anon;
set local request.jwt.claims = '{}';
select is(public.request_gift_reservation(
  'a7000000-0000-4000-8000-000000000006', 'a7000000-0000-4000-8000-000000000007',
  'Luis', 'luis@example.test', 1, 'es') ->> 'status', 'closed', 'Una lista cerrada rechaza solicitudes');
set local role authenticated;
set local request.jwt.claims = '{"sub":"a7000000-0000-4000-8000-000000000001","app_metadata":{"provider":"google"}}';
select is(public.manage_gift_list_share('a7000000-0000-4000-8000-000000000005',
  'other', 'a7000000-0000-4000-8000-000000000006', 'disable'), '', 'El creador revoca el enlace privado');
update public.gift_lists set status = 'archived' where name = 'Graduación';

set local role anon;
set local request.jwt.claims = '{}';
select ok(public.shared_list_gallery('a7000000-0000-4000-8000-000000000006') is null,
  'El invitado pierde el acceso a la galería archivada y revocada');
select is(public.manage_gift_reservation(current_setting('test.manage_rocio')::uuid, 4, 'cancel'),
  'ok', 'El enlace personal sigue permitiendo cancelar una reserva archivada y revocada');
select is(public.personal_gift_reservation(current_setting('test.manage_rocio')::uuid),
  '{"gift":"Cuaderno","quantity":3,"status":"cancelled","version":5}'::jsonb,
  'El enlace personal solo devuelve la gestión de su propia reserva');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a7000000-0000-4000-8000-000000000001","app_metadata":{"provider":"google"}}';
delete from public.gifts where name = 'Entrada';
delete from public.gift_lists where name = 'Cumpleaños';

reset role;
select results_eq($$select e.kind::text from private.reservation_events as e
  join private.gift_reservations as r on r.id = e.reservation_id
  where r.email = 'eva@example.test' order by e.created_at$$,
  array['confirmation_requested','confirmed','list_deleted'], 'Borrar una lista preserva su aviso al invitado confirmado');
select results_eq($$select e.kind::text from private.reservation_events as e
  join private.gift_reservations as r on r.id = e.reservation_id
  where r.email = 'alex@example.test' order by e.created_at$$,
  array['confirmation_requested','confirmed','quantity_reduced','gift_deleted'],
  'Reducir y borrar un regalo genera los avisos del invitado afectado');
set local role anon;
set local request.jwt.claims = '{}';
select is(public.personal_gift_reservation(current_setting('test.manage_eva')::uuid) ->> 'status',
  'removed', 'El enlace personal informa si la lista se eliminó');

select * from finish();
rollback;
