begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, raw_app_meta_data) values
  ('00000000-0000-0000-0000-000000000001', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-000000000002', '{"provider":"google"}');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","app_metadata":{"provider":"google"}}';
insert into public.gift_lists (name) values ('Ana');
insert into public.gifts (list_id,name) select id,'Viaje' from public.gift_lists;
select results_eq('select quantity from public.gifts', array[1], 'Una unidad por defecto');
update public.gifts set image_id = gen_random_uuid();
reset role;
select is((select public from storage.buckets where id='gift-images'),false,'El bucket es privado');
insert into storage.objects(bucket_id,name) select 'gift-images',list_id::text||'/'||image_id::text||'.webp' from public.gifts;
set local role authenticated;
select is((select count(*) from storage.objects where bucket_id='gift-images'),1::bigint,'El creador puede firmar la imagen');
select throws_ok($$insert into storage.objects(bucket_id,name) values ('gift-images','falso.webp')$$,'42501',null,'No se omite la validación del servidor');
select throws_ok($$update public.gifts set quantity=0$$,'23514',null,'Cantidad positiva');
select throws_ok($$update public.gifts set name='  '$$,'23514',null,'Nombre obligatorio');
insert into public.gifts (list_id,name) select id,'Libro '||i from public.gift_lists, generate_series(2,100) i;
select throws_ok($$insert into public.gifts(list_id,name) select id,'Extra' from public.gift_lists$$,'P0001','gift_limit','Se rechaza el regalo 101');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","app_metadata":{"provider":"google"}}';
select is_empty($$select * from storage.objects where bucket_id='gift-images'$$,'Luis no accede a imágenes ajenas');
select is_empty('select * from public.gifts','Luis no ve regalos ajenos');
select is_empty($$update public.gifts set name='Otro' returning id$$,'Luis no edita regalos ajenos');
select is_empty('delete from public.gifts returning id','Luis no elimina regalos ajenos');
reset role;
select is((select count(*) from public.gifts),100::bigint,'Se conservan los 100 regalos');
delete from public.gift_lists;
select is_empty('select * from public.gifts','Eliminar la lista elimina sus regalos');
select * from finish();
rollback;
