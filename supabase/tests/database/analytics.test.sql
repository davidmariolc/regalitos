begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

select is((select percentage from private.shared_list_conversion), null::numeric,
  'Sin visitas, el porcentaje no tiene valor');

insert into auth.users (id, email, raw_app_meta_data)
values ('aa000000-0000-4000-8000-000000000001', 'creator@example.test', '{"provider":"google"}');
insert into public.gift_lists (id, creator_id, name, status, share_token, mode_locked)
values
  ('aa000000-0000-4000-8000-000000000002', 'aa000000-0000-4000-8000-000000000001',
    'Cumpleaños privado', 'active', 'aa000000-0000-4000-8000-000000000102', true),
  ('aa000000-0000-4000-8000-000000000003', 'aa000000-0000-4000-8000-000000000001',
    'Graduación privada', 'active', 'aa000000-0000-4000-8000-000000000103', true),
  ('aa000000-0000-4000-8000-000000000004', 'aa000000-0000-4000-8000-000000000001',
    'Sin visitas', 'active', 'aa000000-0000-4000-8000-000000000104', true);
insert into public.gifts (id, list_id, name, quantity)
values
  ('aa000000-0000-4000-8000-000000000202', 'aa000000-0000-4000-8000-000000000002', 'Libro privado', 2),
  ('aa000000-0000-4000-8000-000000000203', 'aa000000-0000-4000-8000-000000000003', 'Agenda privada', 1);

set local role authenticated;
select set_config('request.jwt.claim.sub', 'aa000000-0000-4000-8000-000000000001', true);
select public.record_shared_list_visit('aa000000-0000-4000-8000-000000000104');
reset role;
select set_config('request.jwt.claim.sub', '', true);

set local role anon;
select public.record_shared_list_visit('aa000000-0000-4000-8000-000000000102');
select public.record_shared_list_visit('aa000000-0000-4000-8000-000000000102');
select public.record_shared_list_visit('aa000000-0000-4000-8000-000000000103');
select public.request_gift_reservation('aa000000-0000-4000-8000-000000000102',
  'aa000000-0000-4000-8000-000000000202', 'Ana', 'ana@example.test', 1, 'es');
select public.request_gift_reservation('aa000000-0000-4000-8000-000000000102',
  'aa000000-0000-4000-8000-000000000202', 'Luis', 'luis@example.test', 1, 'es');
select public.request_gift_reservation('aa000000-0000-4000-8000-000000000103',
  'aa000000-0000-4000-8000-000000000203', 'Eva', 'eva@example.test', 1, 'es');
select throws_ok($$select public.claim_analytics_events(gen_random_uuid())$$,
  '42501', null, 'Un invitado no puede obtener los eventos');
reset role;

select set_config('test.analytics_' || split_part(r.email, '@', 1), e.details ->> 'token', true)
from private.reservation_events as e join private.gift_reservations as r on r.id = e.reservation_id
where e.kind = 'confirmation_requested';

set local role anon;
select public.confirm_gift_reservation(current_setting('test.analytics_ana')::uuid);
select public.confirm_gift_reservation(current_setting('test.analytics_ana')::uuid);
select public.confirm_gift_reservation(current_setting('test.analytics_luis')::uuid);
reset role;

select set_config('test.analytics_purchase', e.details ->> 'token', true)
from private.reservation_events as e join private.gift_reservations as r on r.id = e.reservation_id
where e.kind = 'confirmed' and r.email = 'ana@example.test';
set local role anon;
select is(public.manage_gift_reservation(current_setting('test.analytics_purchase')::uuid, 2, 'buy', 1),
  'ok', 'El invitado declara la compra');
reset role;

select results_eq(
  $$select shared_lists, converted_lists, percentage from private.shared_list_conversion$$,
  $$values (2::bigint, 1::bigint, 50::numeric)$$,
  'Dos listas compartidas, dos confirmaciones en una sola lista y una provisional dan 50 %');

set local role service_role;
select set_config('test.analytics_batch', public.claim_analytics_events('aa000000-0000-4000-8000-000000000301')::text, true);
select is(public.claim_analytics_events(gen_random_uuid()), '[]'::jsonb,
  'Un envío concurrente no recoge los mismos eventos');
select results_eq(
  $$select row ->> 'event', count(*) from jsonb_array_elements(current_setting('test.analytics_batch')::jsonb) as row
    group by 1 order by 1$$,
  $$values ('gift_added', 2::bigint), ('list_created', 3::bigint),
    ('list_first_reservation_confirmed', 1::bigint), ('list_shared', 2::bigint),
    ('purchase_declared', 1::bigint), ('reservation_confirmed', 2::bigint),
    ('user_registered', 1::bigint)$$, 'Se registran todas las acciones y los hitos una sola vez por lista');
select ok(position('example.test' in current_setting('test.analytics_batch')) = 0, 'El lote excluye correos');
select ok(position('privad' in current_setting('test.analytics_batch')) = 0, 'El lote excluye títulos y contenido de los regalos');
select ok(position('aa000000-0000-4000-8000-000000000' in current_setting('test.analytics_batch')) = 0, 'El lote excluye IDs internos y enlaces de acceso');
reset role;
update private.analytics_events set retry_at = '-infinity';
set local role service_role;
select is(public.claim_analytics_events('aa000000-0000-4000-8000-000000000302'),
  current_setting('test.analytics_batch')::jsonb, 'Los reintentos conservan cada ID y fecha');
select public.finish_analytics_events('aa000000-0000-4000-8000-000000000301');
reset role;
select is((select count(*) from private.analytics_events), 12::bigint,
  'Un envío anterior no borra los eventos de otro trabajador');
set local role service_role;
select public.finish_analytics_events('aa000000-0000-4000-8000-000000000302');
select is(public.claim_analytics_events(gen_random_uuid()), '[]'::jsonb,
  'Los eventos confirmados salen de la cola');
reset role;

select * from finish();
rollback;
