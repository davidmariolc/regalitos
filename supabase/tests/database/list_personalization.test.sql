begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_app_meta_data) values
  ('e8000000-0000-4000-8000-000000000001', 'creator@example.test', '{"provider":"google"}'),
  ('e8000000-0000-4000-8000-000000000002', 'guest@example.test', '{"provider":"google"}');
insert into public.gift_lists (id, creator_id, name, mode, occasion, event_date, status, share_token, mode_locked)
values ('e8000000-0000-4000-8000-000000000003', 'e8000000-0000-4000-8000-000000000001',
  'Boda de Ana', 'other', 'wedding', '2027-01-10', 'active', 'e8000000-0000-4000-8000-000000000004', true);
insert into public.gifts (id, list_id, name, quantity) values
  ('e8000000-0000-4000-8000-000000000005', 'e8000000-0000-4000-8000-000000000003', 'Libro', 3),
  ('e8000000-0000-4000-8000-000000000006', 'e8000000-0000-4000-8000-000000000003', 'Flores', 1);

set local role anon;
select is(public.request_gift_reservation(
  'e8000000-0000-4000-8000-000000000004', 'e8000000-0000-4000-8000-000000000005',
  'Luis', 'luis@example.test', 2, 'es') ->> 'status', 'pending', 'Un invitado sin cuenta puede reservar');
select is(public.request_gift_reservation(
  'e8000000-0000-4000-8000-000000000004', 'e8000000-0000-4000-8000-000000000006',
  'Eva', 'eva@example.test', 1, 'es') ->> 'status', 'pending', 'Otro invitado puede reservar');
select throws_ok($$ select public.set_saved_gift_list('e8000000-0000-4000-8000-000000000004', true) $$,
  '42501', null, 'Solo una cuenta puede guardar la lista');

reset role;
select set_config('test.confirm_' || split_part(r.email, '@', 1), e.details ->> 'token', true)
from private.reservation_events as e join private.gift_reservations as r on r.id = e.reservation_id
where e.kind = 'confirmation_requested';
select public.confirm_gift_reservation(current_setting('test.confirm_luis')::uuid);
select public.confirm_gift_reservation(current_setting('test.confirm_eva')::uuid);
select set_config('test.personal', e.details ->> 'token', true)
from private.reservation_events as e join private.gift_reservations as r on r.id = e.reservation_id
where e.kind = 'confirmed' and r.email = 'eva@example.test';
select is(public.manage_gift_reservation(current_setting('test.personal')::uuid, 2, 'buy', 1),
  'ok', 'La lista original tiene una compra registrada');

set local role authenticated;
set local request.jwt.claims = '{"sub":"e8000000-0000-4000-8000-000000000002","app_metadata":{"provider":"google"}}';
select is(public.set_saved_gift_list('e8000000-0000-4000-8000-000000000004', true), true, 'Una cuenta guarda una lista ajena');
select is(public.set_saved_gift_list('e8000000-0000-4000-8000-000000000004', true), true, 'Volver a guardarla es idempotente');
select is(public.saved_gift_lists(), '[{"name":"Boda de Ana","token":"e8000000-0000-4000-8000-000000000004"}]'::jsonb,
  'Listas guardadas devuelve el enlace privado, una vez');
select is(public.shared_list_gallery('e8000000-0000-4000-8000-000000000004') -> 'is_saved', 'true'::jsonb,
  'La galería conoce la referencia de esta sesión');
select is(public.set_saved_gift_list('e8000000-0000-4000-8000-000000000004', false), true, 'El invitado quita la referencia');
select is(public.saved_gift_lists(), '[]'::jsonb, 'La lista desaparece de su sección');
select public.set_saved_gift_list('e8000000-0000-4000-8000-000000000004', true);

set local request.jwt.claims = '{"sub":"e8000000-0000-4000-8000-000000000001","app_metadata":{"provider":"google"}}';
select is(public.saved_gift_lists(), '[]'::jsonb, 'Las referencias se aíslan por cuenta');
select is(public.set_saved_gift_list('e8000000-0000-4000-8000-000000000004', true), false, 'La lista propia no se puede guardar');
update public.gift_lists
set theme = 'christmas', theme_accent = '#112233', theme_background = '#aabbcc', cover = 'books';

set local role service_role;
select is(public.duplicate_gift_list(
  'e8000000-0000-4000-8000-000000000003', 'e8000000-0000-4000-8000-000000000002',
  'e8000000-0000-4000-8000-000000000007', null, '{}'::uuid[]), false, 'Otra cuenta no puede duplicar la lista');
select is(public.duplicate_gift_list(
  'e8000000-0000-4000-8000-000000000003', 'e8000000-0000-4000-8000-000000000001',
  'e8000000-0000-4000-8000-000000000007', null, '{}'::uuid[]), true, 'El creador obtiene una lista duplicada');
reset role;
select results_eq(
  $$select name, status, event_date, share_token, mode_locked, theme, theme_accent, theme_background, cover
    from public.gift_lists where id = 'e8000000-0000-4000-8000-000000000007'$$,
  $$values ('Boda de Ana'::text, 'draft'::text, null::date, null::uuid, false, 'christmas'::text,
    '#112233'::text, '#aabbcc'::text, 'books'::text)$$, 'La lista duplicada conserva su tema y su portada y empieza como borrador sin fecha ni enlace');
select results_eq(
  $$select name, quantity from public.gifts where list_id = 'e8000000-0000-4000-8000-000000000007' order by name$$,
  $$values ('Flores'::text, 1), ('Libro'::text, 3)$$, 'La lista duplicada conserva los regalos con su cantidad deseada');
select is_empty(
  $$select id from private.gift_reservations where list_id = 'e8000000-0000-4000-8000-000000000007'$$,
  'Las reservas, compras y enlaces personales siguen vinculados a la original');
update public.gifts set name = 'Otro libro' where list_id = 'e8000000-0000-4000-8000-000000000007' and name = 'Libro';
select is((select name from public.gifts where id = 'e8000000-0000-4000-8000-000000000005'), 'Libro', 'La edición de la lista duplicada no modifica el regalo original');
select is(public.personal_gift_reservation(current_setting('test.personal')::uuid) ->> 'status',
  'purchased', 'El enlace personal original conserva la compra');

set local role authenticated;
set local request.jwt.claims = '{"sub":"e8000000-0000-4000-8000-000000000001","app_metadata":{"provider":"google"}}';
select public.manage_gift_list_share('e8000000-0000-4000-8000-000000000003',
  'other', 'e8000000-0000-4000-8000-000000000004', 'replace');
select set_config('test.replacement', share_token::text, true)
from public.gift_lists where id = 'e8000000-0000-4000-8000-000000000003';
set local request.jwt.claims = '{"sub":"e8000000-0000-4000-8000-000000000002","app_metadata":{"provider":"google"}}';
select is(public.saved_gift_lists(), '[]'::jsonb, 'Sustituir el enlace invalida la referencia guardada');
select ok(public.shared_list_gallery('e8000000-0000-4000-8000-000000000004') is null, 'La referencia anterior tampoco abre la galería');
select public.set_saved_gift_list(current_setting('test.replacement')::uuid, true);

set local request.jwt.claims = '{"sub":"e8000000-0000-4000-8000-000000000001","app_metadata":{"provider":"google"}}';
update public.gift_lists set status = 'archived' where id = 'e8000000-0000-4000-8000-000000000003';
set local request.jwt.claims = '{"sub":"e8000000-0000-4000-8000-000000000002","app_metadata":{"provider":"google"}}';
select is(public.saved_gift_lists(), '[]'::jsonb, 'Archivar oculta la lista guardada');
set local request.jwt.claims = '{"sub":"e8000000-0000-4000-8000-000000000001","app_metadata":{"provider":"google"}}';
update public.gift_lists set status = 'active' where id = 'e8000000-0000-4000-8000-000000000003';
select public.manage_gift_list_share('e8000000-0000-4000-8000-000000000003',
  'other', current_setting('test.replacement')::uuid, 'disable');
set local request.jwt.claims = '{"sub":"e8000000-0000-4000-8000-000000000002","app_metadata":{"provider":"google"}}';
select is(public.saved_gift_lists(), '[]'::jsonb, 'Desactivar el enlace invalida la referencia');
set local request.jwt.claims = '{"sub":"e8000000-0000-4000-8000-000000000001","app_metadata":{"provider":"google"}}';
select public.manage_gift_list_share('e8000000-0000-4000-8000-000000000003', 'other', null, 'enable');
select set_config('test.reenabled', share_token::text, true)
from public.gift_lists where id = 'e8000000-0000-4000-8000-000000000003';
set local request.jwt.claims = '{"sub":"e8000000-0000-4000-8000-000000000002","app_metadata":{"provider":"google"}}';
select public.set_saved_gift_list(current_setting('test.reenabled')::uuid, true);
set local request.jwt.claims = '{"sub":"e8000000-0000-4000-8000-000000000001","app_metadata":{"provider":"google"}}';
delete from public.gift_lists where id = 'e8000000-0000-4000-8000-000000000003';
set local request.jwt.claims = '{"sub":"e8000000-0000-4000-8000-000000000002","app_metadata":{"provider":"google"}}';
select is(public.saved_gift_lists(), '[]'::jsonb, 'Eliminar la lista quita el acceso al último enlace guardado');

select * from finish();
rollback;
