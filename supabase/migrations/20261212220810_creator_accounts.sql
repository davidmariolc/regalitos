-- El nombre y el correo se mantienen solo en Auth.
create table public.accounts (
  id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.accounts enable row level security;
revoke all on public.accounts from public, anon, authenticated;
grant select on public.accounts to authenticated;

create policy "El creador consulta su cuenta"
  on public.accounts for select to authenticated
  using ((select auth.uid()) = id
    and (select auth.jwt() -> 'app_metadata' ->> 'provider') = 'google');

-- Solo Auth puede dar de alta cuentas. La función no se expone en la API.
create schema if not exists private;
create function private.create_account()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if new.raw_app_meta_data ->> 'provider' is distinct from 'google' then
    raise exception 'Unsupported sign-in provider';
  end if;
  insert into public.accounts (id) values (new.id);
  return new;
end;
$$;
revoke all on function private.create_account() from public, anon, authenticated;

create trigger create_account_after_signup
  after insert on auth.users
  for each row execute function private.create_account();

insert into public.accounts (id, created_at)
select id, coalesce(created_at, now()) from auth.users
where raw_app_meta_data ->> 'provider' = 'google';
