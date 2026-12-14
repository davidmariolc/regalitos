begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, raw_app_meta_data) values
  ('00000000-0000-0000-0000-000000000001', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-000000000002', '{"provider":"google"}');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","app_metadata":{"provider":"google"}}';
insert into public.gift_lists (name) values ('Fiesta');
select set_config('test.list', id::text, true) from public.gift_lists where name = 'Fiesta';
update public.gift_lists set cover = 'birthday', welcome = 'Gracias', description = 'En Lima';
select is(public.manage_gift_list_share(current_setting('test.list')::uuid, 'self', null, 'enable'),
  'error', 'El borrador no admite acceso');
update public.gift_lists set status = 'active';
insert into public.gifts (list_id, name, quantity, price, currency, image_id)
  values (current_setting('test.list')::uuid, 'Libro', 2, 45, 'USD', gen_random_uuid());
select set_config('test.gift', id::text, true) from public.gifts;
select throws_ok(
  $$update public.gift_lists set share_token = gen_random_uuid()$$,
  '42501', null, 'El creador no escribe el token directamente'
);
select is(public.manage_gift_list_share(current_setting('test.list')::uuid, 'other', null, 'enable'),
  'changed', 'No fija una modalidad distinta de la que el creador confirmó');
select is(public.manage_gift_list_share(current_setting('test.list')::uuid, 'self', null, 'enable'),
  '', 'El creador activa el acceso');
select set_config('test.original', share_token::text, true) from public.gift_lists;
select ok((select mode_locked from public.gift_lists), 'Compartir fija la modalidad');
select is(public.shared_list_gallery(current_setting('test.original')::uuid) -> 'is_guest',
  'false'::jsonb, 'La sesión del creador se reconoce también con el enlace');
select is(public.shared_list_gallery(current_setting('test.original')::uuid) #> '{gifts,0,units}',
  'null'::jsonb, 'La vista del creador para sí mismo omite los recuentos');
select public.record_shared_list_visit(current_setting('test.original')::uuid);

reset role;
select is_empty('select * from private.gift_list_first_visits', 'Una visita del creador no cuenta');
set local role anon;
set local request.jwt.claims = '{}';
select is(public.shared_list_metadata(current_setting('test.original')::uuid),
  '{"name":"Fiesta","cover":"birthday"}'::jsonb, 'Los metadatos solo incluyen nombre y portada');
select is(public.shared_list_gallery(current_setting('test.original')::uuid) #> '{gifts,0,units}',
  '{"available":2,"reserved":0,"purchased":0}'::jsonb, 'El invitado obtiene los recuentos sin sesión');
select ok(public.shared_list_gallery(current_setting('test.original')::uuid) ? 'welcome',
  'La galería incluye el mensaje de bienvenida');
select ok(not (public.shared_list_gallery(current_setting('test.original')::uuid) ? 'creator_id'),
  'La galería no devuelve la identidad del creador');
select ok(public.shared_gift_image_path(current_setting('test.original')::uuid, current_setting('test.gift')::uuid) is not null,
  'El acceso vigente permite ver la imagen de un regalo de esa lista');
select ok(public.shared_gift_image_path(current_setting('test.original')::uuid, gen_random_uuid()) is null,
  'El acceso vigente solo permite imágenes de sus propios regalos');
select ok(public.shared_list_gallery(current_setting('test.list')::uuid) is null,
  'El id de la lista no sirve como enlace, tampoco al consultar una lista guardada');
select throws_ok(
  $$select public.manage_gift_list_share(current_setting('test.list')::uuid, 'self', null, 'enable')$$,
  '42501', null, 'Un invitado no puede gestionar el acceso'
);

reset role;
select is_empty('select * from private.gift_list_first_visits', 'Consultar el contenido o metadatos no cuenta sin registrar una visita');
set local role anon;
select public.record_shared_list_visit(current_setting('test.original')::uuid);
select public.record_shared_list_visit(current_setting('test.original')::uuid);
reset role;
select is((select count(*) from private.gift_list_first_visits), 1::bigint, 'Las visitas repetidas cuentan una vez por lista');
select set_config('test.visited_at', visited_at::text, true) from private.gift_list_first_visits;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","app_metadata":{"provider":"google"}}';
select is(public.manage_gift_list_share(current_setting('test.list')::uuid, 'self', current_setting('test.original')::uuid, 'replace'),
  'error', 'Otra cuenta no puede sustituir un enlace aunque lo tenga');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","app_metadata":{"provider":"google"}}';
select is(public.manage_gift_list_share(current_setting('test.list')::uuid, 'self', current_setting('test.original')::uuid, 'replace'),
  '', 'Solo el creador puede sustituir el enlace');
select set_config('test.replacement', share_token::text, true) from public.gift_lists;
select isnt(current_setting('test.replacement'), current_setting('test.original'), 'El enlace sustituto es distinto');
select is(public.manage_gift_list_share(current_setting('test.list')::uuid, 'self', current_setting('test.original')::uuid, 'disable'),
  'changed', 'Otra pestaña no revoca el token nuevo con datos desactualizados');
update public.gift_lists set status = 'closed';

set local role anon;
set local request.jwt.claims = '{}';
select ok(public.shared_list_gallery(current_setting('test.original')::uuid) is null,
  'El enlace anterior no abre la lista');
select ok(public.shared_list_metadata(current_setting('test.original')::uuid) is null,
  'El enlace anterior tampoco conserva metadatos');
select ok(public.shared_gift_image_path(current_setting('test.original')::uuid, current_setting('test.gift')::uuid) is null,
  'El enlace anterior revoca el acceso directo a la imagen');
select is(public.shared_list_gallery(current_setting('test.replacement')::uuid) ->> 'status',
  'closed', 'Una lista cerrada sigue visible');
select public.record_shared_list_visit(current_setting('test.replacement')::uuid);

reset role;
select results_eq(
  'select visited_at::text from private.gift_list_first_visits',
  array[current_setting('test.visited_at')], 'Sustituir el enlace mantiene la primera visita original'
);
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","app_metadata":{"provider":"google"}}';
update public.gift_lists set status = 'archived';
select ok(public.shared_list_gallery(current_setting('test.replacement')::uuid) is null,
  'Archivar suspende el acceso');
update public.gift_lists set status = 'closed';
select is(public.manage_gift_list_share(current_setting('test.list')::uuid, 'self', current_setting('test.replacement')::uuid, 'disable'),
  '', 'El creador puede desactivar también una lista cerrada');
select ok(public.shared_list_gallery(current_setting('test.replacement')::uuid) is null,
  'Desactivar invalida el token');
select results_eq('select name from public.gifts', array['Libro'], 'La revocación preserva los regalos');
select ok((select mode_locked from public.gift_lists), 'La revocación conserva la modalidad fija');

select * from finish();
rollback;
