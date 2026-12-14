begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_app_meta_data)
values ('a8000000-0000-4000-8000-000000000001', 'creator@example.test', '{"provider":"google"}');
insert into public.gift_lists (id, creator_id, name, status, share_token, mode_locked)
values ('a8000000-0000-4000-8000-000000000002', 'a8000000-0000-4000-8000-000000000001',
  'Graduación', 'active', 'a8000000-0000-4000-8000-000000000003', true),
  ('a8000000-0000-4000-8000-000000000009', 'a8000000-0000-4000-8000-000000000001',
  'Cumpleaños', 'active', 'a8000000-0000-4000-8000-000000000010', true);
insert into public.gifts (id, list_id, name, quantity)
values ('a8000000-0000-4000-8000-000000000004', 'a8000000-0000-4000-8000-000000000002',
  'Álbum & recuerdos', 6),
  ('a8000000-0000-4000-8000-000000000011', 'a8000000-0000-4000-8000-000000000009', 'Otro regalo', 3);

set local role anon;
select public.request_gift_reservation('a8000000-0000-4000-8000-000000000003',
  'a8000000-0000-4000-8000-000000000004', 'Luz', 'luz@example.test', 2, 'es');
select public.request_gift_reservation('a8000000-0000-4000-8000-000000000003',
  'a8000000-0000-4000-8000-000000000004', 'Ariel', 'ariel@example.test', 2, 'en');
select public.request_gift_reservation('a8000000-0000-4000-8000-000000000003',
  'a8000000-0000-4000-8000-000000000004', 'Sam', 'sam@example.test', 1, 'en');
select public.request_gift_reservation('a8000000-0000-4000-8000-000000000010',
  'a8000000-0000-4000-8000-000000000011', 'Luz', 'luz@example.test', 1, 'en');

reset role;
select set_config('test.confirmations', jsonb_agg(e.details ->> 'token')::text, true)
from private.reservation_events e join private.gift_reservations r on r.id = e.reservation_id
where e.kind = 'confirmation_requested' and r.list_id in (
  'a8000000-0000-4000-8000-000000000002', 'a8000000-0000-4000-8000-000000000009');
set local role anon;
select public.confirm_gift_reservation(code::uuid)
from jsonb_array_elements_text(current_setting('test.confirmations')::jsonb) as codes(code);

select is(
  public.recover_reservation_links('a8000000-0000-4000-8000-000000000003', ' LUZ@example.test ')::text,
  public.recover_reservation_links('a8000000-0000-4000-8000-000000000003', 'nobody@example.test')::text,
  'La respuesta de recuperación es idéntica con y sin reserva');
select public.recover_reservation_links('a8000000-0000-4000-8000-000000000003', 'luz@example.test');

reset role;
create temporary view test_emails as
select r.id as reservation_id, r.email, r.list_id, e.kind, e.id, e.details
from private.reservation_events e join private.gift_reservations r on r.id = e.reservation_id
where r.list_id in ('a8000000-0000-4000-8000-000000000002', 'a8000000-0000-4000-8000-000000000009');
select is((select count(*) from test_emails where kind = 'personal_link_recovered'), 1::bigint,
  'Una solicitud repetida en cinco minutos no duplica el correo ni alcanza otras listas');
select set_config('test.recovery', (select id::text from test_emails where kind = 'personal_link_recovered'), true);
set local role service_role;
select set_config('test.recovered', public.claim_reservation_email(current_setting('test.recovery')::uuid)::text, true);
select is(current_setting('test.recovered')::jsonb - 'id' - 'lease' - 'token',
  '{"kind":"personal_link_recovered","email":"luz@example.test","locale":"es","gift":"Álbum & recuerdos"}',
  'El correo de recuperación conserva el idioma y el nombre original del regalo');
set local role anon;
select is(public.personal_gift_reservation((current_setting('test.recovered')::jsonb ->> 'token')::uuid) - 'version',
  '{"gift":"Álbum & recuerdos","quantity":2,"status":"reserved"}',
  'El enlace recuperado solo autoriza su reserva en la lista solicitada');

reset role;
select set_config('test.manage_ariel', details ->> 'token', true)
from test_emails where kind = 'confirmed' and email = 'ariel@example.test';
select set_config('test.manage_sam', details ->> 'token', true)
from test_emails where kind = 'confirmed' and email = 'sam@example.test';
set local role anon;
select is(public.manage_gift_reservation(current_setting('test.manage_ariel')::uuid, 2, 'buy', 2),
  'ok', 'Se completa la compra de Ariel');
select is(public.manage_gift_reservation(current_setting('test.manage_sam')::uuid, 2, 'cancel'),
  'ok', 'Sam cancela su reserva');

reset role;
update private.gift_reservations set confirmed_at = '2026-12-07 12:00:00+00'
where id in (select reservation_id from test_emails);
select private.queue_reservation_reminders('2026-12-14 11:59:59+00');
select is((select count(*) from test_emails where kind = 'reminder'), 0::bigint,
  'No se programa un recordatorio antes de siete días');
update public.gift_lists set status = 'archived' where id = 'a8000000-0000-4000-8000-000000000009';
select private.queue_reservation_reminders('2026-12-14 12:00:00+00');
select private.queue_reservation_reminders('2026-12-14 12:00:01+00');
select is((select array_agg(list_id) from test_emails where kind = 'reminder'),
  array['a8000000-0000-4000-8000-000000000002'::uuid],
  'Al día siete se programa una vez y se omiten compras, cancelaciones y listas archivadas');
select set_config('test.reminder', (select id::text from test_emails where kind = 'reminder'), true);
update public.gift_lists set status = 'archived' where id = 'a8000000-0000-4000-8000-000000000002';
set local role service_role;
select ok(public.claim_reservation_email(current_setting('test.reminder')::uuid) is null,
  'Archivar después de programar también suspende el envío');
reset role;
update public.gift_lists set status = 'active' where id = 'a8000000-0000-4000-8000-000000000002';
set local role service_role;
select set_config('test.reminder_claim', public.claim_reservation_email(current_setting('test.reminder')::uuid)::text, true);
select is(current_setting('test.reminder_claim')::jsonb ->> 'kind',
  'reminder', 'Restaurar reanuda el recordatorio pendiente');
reset role;
update public.gift_lists set status = 'archived' where id = 'a8000000-0000-4000-8000-000000000002';
set local role service_role;
select is(public.authorize_reservation_reminder(current_setting('test.reminder')::uuid,
    (current_setting('test.reminder_claim')::jsonb ->> 'lease')::uuid), false,
  'Archivar entre reclamo y despacho impide enviar el recordatorio');
reset role;
select ok((select mail_first_attempt_at is null from private.reservation_events
  where id = current_setting('test.reminder')::uuid), 'Un recordatorio suspendido antes del envío conserva su ventana de reintentos');
update public.gift_lists set status = 'active' where id = 'a8000000-0000-4000-8000-000000000002';
set local role service_role;
select set_config('test.reminder_claim', public.claim_reservation_email(current_setting('test.reminder')::uuid)::text, true);
select is(public.authorize_reservation_reminder(current_setting('test.reminder')::uuid,
    (current_setting('test.reminder_claim')::jsonb ->> 'lease')::uuid), true,
  'Una reserva pendiente en una lista restaurada vuelve a autorizar el despacho');
reset role;

update public.gifts set quantity = 2 where id = 'a8000000-0000-4000-8000-000000000004';
select is((select array_agg(email order by email) from test_emails where kind = 'quantity_reduced'),
  array['ariel@example.test','luz@example.test'], 'La reducción avisa a quienes aún tienen unidades comprometidas');
delete from public.gifts where id = 'a8000000-0000-4000-8000-000000000004';
select is((select count(*) from test_emails where kind = 'gift_deleted'), 2::bigint,
  'Eliminar el regalo conserva un aviso para cada reserva afectada');
delete from auth.users where id = 'a8000000-0000-4000-8000-000000000001';
select set_config('test.deleted', (select id::text from test_emails where kind = 'list_deleted'), true);
set local role service_role;
select is(public.claim_reservation_email(current_setting('test.deleted')::uuid) - 'id' - 'lease',
  '{"kind":"list_deleted","email":"luz@example.test","locale":"en","gift":"Otro regalo","token":null}',
  'Eliminar la cuenta conserva el aviso bilingüe de su lista sin datos del creador');
reset role;
select is((select schedule from cron.job where jobname = 'regalitos-reservation-mail'),
  '* * * * *', 'Supabase Cron ejecuta el trabajo cada minuto');

select * from finish();
rollback;
