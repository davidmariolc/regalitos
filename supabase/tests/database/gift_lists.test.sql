begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, raw_app_meta_data) values
  ('00000000-0000-0000-0000-000000000001', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-000000000002', '{"provider":"google"}');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","app_metadata":{"provider":"google"}}';
insert into public.gift_lists (name) values ('Ana');
select results_eq('select status from public.gift_lists', array['draft'], 'El creador empieza con un borrador');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","app_metadata":{"provider":"google"}}';
select is_empty('select * from public.gift_lists', 'Luis no ve listas ajenas');
select is_empty($$update public.gift_lists set name = 'Luis' returning id$$, 'Luis no edita listas ajenas');
select is_empty('delete from public.gift_lists returning id', 'Luis no elimina listas ajenas');
select throws_ok($$insert into public.gift_lists (creator_id) values ('00000000-0000-0000-0000-000000000001')$$,
  '42501', null, 'Luis no puede crear listas para otra cuenta');
insert into public.gift_lists (name) values ('Luis');

reset role;
select ok(not has_table_privilege('anon', 'public.gift_lists', 'select, insert, update, delete'), 'El invitado no administra listas');
delete from auth.users where id = '00000000-0000-0000-0000-000000000002';
select results_eq('select name from public.gift_lists', array['Ana'], 'Eliminar la cuenta elimina solo sus listas');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","app_metadata":{"provider":"google"}}';
update public.gift_lists set status = 'active', event_date = '2000-01-01' where name = 'Ana';
select results_eq('select status from public.gift_lists', array['active'], 'La fecha pasada no cierra la lista');
update public.gift_lists set status = 'closed';
update public.gift_lists set status = 'archived';
update public.gift_lists set status = 'closed';
select results_eq('select status from public.gift_lists', array['closed'], 'Restaurar conserva el cierre');
update public.gift_lists set status = 'active';
insert into public.gift_lists (name, status) select 'Lista ' || i, 'active' from generate_series(1,19) i;
select throws_ok($$insert into public.gift_lists (name, status) values ('Extra','active')$$, 'P0001', 'active_limit', 'No se crea la lista activa 21');
insert into public.gift_lists (name) values ('Extra');
select throws_ok($$update public.gift_lists set status = 'active' where name = 'Extra'$$, 'P0001', 'active_limit', 'El borrador 21 no se activa');
update public.gift_lists set status = 'closed' where name = 'Ana';
update public.gift_lists set status = 'active' where name = 'Extra';
select throws_ok($$update public.gift_lists set status = 'active' where name = 'Ana'$$, 'P0001', 'active_limit', 'No se reabre si hay 20 activas');
update public.gift_lists set status = 'archived' where name = 'Extra';
update public.gift_lists set status = 'active' where name = 'Ana';
select throws_ok($$update public.gift_lists set status = 'active' where name = 'Extra'$$, 'P0001', 'active_limit', 'No se restaura como activa si hay 20');
select throws_ok($$update public.gift_lists set status = 'draft' where name = 'Ana'$$, 'P0001', 'invalid_transition', 'No se vuelve a borrador');
select is((select count(*) from public.gift_lists where status = 'active'), 20::bigint, 'Se conservan 20 listas activas');

update public.gift_lists set mode = 'other', step = 'preview' where name = 'Ana';
select results_eq($$select mode from public.gift_lists where name = 'Ana'$$, array['other'], 'La vista previa aún permite cambiar de modalidad');
update public.gift_lists set mode_locked = true where name = 'Ana';
update public.gift_lists set status = 'archived' where name = 'Ana';
update public.gift_lists set status = 'active' where name = 'Ana';
select throws_ok($$update public.gift_lists set mode = 'self' where name = 'Ana'$$, 'P0001', 'mode_locked', 'Restaurar no desbloquea la modalidad');
select throws_ok($$update public.gift_lists set mode_locked = false where name = 'Ana'$$, 'P0001', 'mode_locked', 'No se puede quitar el bloqueo');
update public.gift_lists set mode_locked = true where name = 'Lista 1';
select throws_ok($$update public.gift_lists set mode = 'other' where name = 'Lista 1'$$, 'P0001', 'mode_locked', 'Para mí también queda fija al compartir');
select throws_ok($$update public.gift_lists set name = '' where name = 'Ana'$$, '23514', null, 'Una lista activa exige nombre');
select throws_ok($$update public.gift_lists set occasion = 'invalid' where name = 'Ana'$$, '23514', null, 'Solo se admiten ocasiones válidas');
select * from finish();
rollback;
