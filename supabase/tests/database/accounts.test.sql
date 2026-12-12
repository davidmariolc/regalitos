begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

select throws_ok(
  $$insert into auth.users (id, raw_app_meta_data) values (gen_random_uuid(), '{"provider":"email"}')$$,
  'P0001', 'Unsupported sign-in provider', 'Solo se admiten altas con Google'
);

insert into auth.users (id, raw_app_meta_data) values
  ('00000000-0000-0000-0000-000000000001', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-000000000002', '{"provider":"google"}');

select ok(not has_table_privilege('anon', 'public.accounts', 'select'), 'El invitado no puede consultar cuentas');
select ok(not has_table_privilege('authenticated', 'public.accounts', 'insert, update, delete'), 'El creador no modifica cuentas directamente');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","app_metadata":{"provider":"google"}}';
select results_eq('select id from public.accounts', array['00000000-0000-0000-0000-000000000001'::uuid], 'Ana solo ve su cuenta');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","app_metadata":{"provider":"google"}}';
select results_eq('select id from public.accounts', array['00000000-0000-0000-0000-000000000002'::uuid], 'Luis solo ve su cuenta');

reset role;
delete from auth.users where id = '00000000-0000-0000-0000-000000000001';
select is_empty($$select 1 from public.accounts where id = '00000000-0000-0000-0000-000000000001'$$, 'Al eliminar a Ana se elimina su cuenta');
select isnt_empty($$select 1 from public.accounts where id = '00000000-0000-0000-0000-000000000002'$$, 'Luis mantiene su cuenta');
select * from finish();
rollback;
