create table public.gift_lists (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null default auth.uid() references public.accounts (id) on delete cascade,
  name text not null default '' check (length(name) <= 120),
  mode text not null default 'self' check (mode in ('self', 'other')),
  mode_locked boolean not null default false,
  occasion text not null default 'birthday' check (occasion in
    ('birthday', 'christmas', 'wedding', 'babyShower', 'housewarming', 'graduation', 'other')),
  description text not null default '' check (length(description) <= 1000),
  event_date date,
  cover text not null default 'none' check (cover in ('none', 'birthday', 'present', 'books', 'camera')),
  welcome text not null default '' check (length(welcome) <= 1000),
  step text not null default 'customize' check (step in ('customize', 'gifts', 'preview')),
  updated_at timestamptz not null default now(),
  archived_from text,
  status text not null default 'draft' check (status in ('draft','active','closed','archived')),
  check (coalesce(archived_from, status) = 'draft' or name ~ '[^[:space:]]')
);

alter table public.gift_lists enable row level security;
revoke all on public.gift_lists from public, anon, authenticated;
grant select, delete, insert (name, status),
  update (name, status, mode, mode_locked, occasion, description, event_date, cover, welcome, step)
  on public.gift_lists to authenticated;

-- La política de accounts exige una sesión de Google de la misma cuenta.
create policy "Solo el creador administra sus listas"
  on public.gift_lists for all to authenticated
  using (creator_id in (select id from public.accounts))
  with check (creator_id in (select id from public.accounts));

create index gift_lists_creator_status on public.gift_lists (creator_id, status);

create function private.guard_gift_list()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  if tg_op = 'UPDATE' and old.mode_locked and (not new.mode_locked or new.mode <> old.mode) then
    raise exception 'mode_locked';
  end if;
  if tg_op = 'INSERT' then
    if new.status not in ('draft', 'active') then
      raise exception 'invalid_transition';
    end if;
  elsif new.status <> old.status then
    if new.status = 'archived' then
      new.archived_from := old.status;
    elsif old.status = 'archived' and new.status = old.archived_from then
      new.archived_from := null;
    elsif not ((old.status in ('draft', 'closed') and new.status = 'active')
            or (old.status = 'active' and new.status = 'closed')) then
      raise exception 'invalid_transition';
    end if;
  end if;

  if new.status = 'active' and (tg_op = 'INSERT' or old.status <> 'active') then
    -- Serializar las activaciones simultáneas de un mismo creador antes de contar.
    perform pg_advisory_xact_lock(hashtextextended(new.creator_id::text, 0));
    if (select count(*) from public.gift_lists
        where creator_id = new.creator_id and status = 'active') >= 20 then
      raise exception 'active_limit';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.guard_gift_list() from public, anon, authenticated;
create trigger guard_gift_list before insert or update on public.gift_lists
  for each row execute function private.guard_gift_list();
