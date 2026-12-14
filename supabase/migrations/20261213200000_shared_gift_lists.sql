alter table public.gift_lists add column share_token uuid;
create unique index gift_lists_share_token on public.gift_lists (share_token)
  where share_token is not null;

create table private.gift_list_first_visits (
  list_id uuid primary key references public.gift_lists (id) on delete cascade,
  visited_at timestamptz not null default clock_timestamp()
);

alter table private.gift_list_first_visits enable row level security;

create function public.manage_gift_list_share(
  list_id uuid, expected_mode text, expected_token uuid, operation text
)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  gift_list public.gift_lists;
begin
  select * into gift_list
  from public.gift_lists as l
  where l.id = list_id
    and l.creator_id = (select auth.uid())
    and (select auth.jwt() -> 'app_metadata' ->> 'provider') = 'google'
  for update;

  if not found or gift_list.status not in ('active', 'closed') then
    return 'error';
  end if;

  if gift_list.mode is distinct from expected_mode
    or gift_list.share_token is distinct from expected_token then
    return 'changed';
  end if;

  if operation = 'enable' and expected_token is null then
    update public.gift_lists set share_token = gen_random_uuid(), mode_locked = true
    where id = list_id;
  elsif operation = 'replace' and expected_token is not null then
    update public.gift_lists set share_token = gen_random_uuid() where id = list_id;
  elsif operation = 'disable' and expected_token is not null then
    update public.gift_lists set share_token = null where id = list_id;
  else
    return 'error';
  end if;
  return '';
end;
$$;
revoke all on function public.manage_gift_list_share(uuid, text, uuid, text)
  from public, anon, authenticated;
grant execute on function public.manage_gift_list_share(uuid, text, uuid, text)
  to authenticated;

-- El token, y no el identificador de la lista, concede acceso. Una lista
-- guardada podrá guardar el token original y consultar esta misma vigencia.
create function private.accessible_gift_list(token uuid)
returns setof public.gift_lists
language sql stable set search_path = ''
as $$
  select * from public.gift_lists
  where share_token = token and status in ('active', 'closed');
$$;
revoke all on function private.accessible_gift_list(uuid)
  from public, anon, authenticated;

create function public.shared_list_metadata(token uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('name', l.name, 'cover', l.cover)
  from private.accessible_gift_list(token) as l;
$$;

create function public.shared_list_gallery(token uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'name', l.name, 'cover', l.cover, 'occasion', l.occasion,
    'event_date', l.event_date, 'welcome', l.welcome, 'description', l.description,
    'status', l.status,
    'is_guest', (select auth.uid()) is distinct from l.creator_id,
    'gifts', coalesce(gallery.gifts, '[]'::jsonb)
  )
  from private.accessible_gift_list(token) as l
  cross join lateral (
    select jsonb_agg(jsonb_build_object(
      'id', g.id, 'name', g.name, 'description', g.description, 'price', g.price,
      'currency', g.currency, 'priority', g.priority, 'link', g.link,
      'has_image', g.image_id is not null,
      'units', case when l.mode = 'self' and l.creator_id = (select auth.uid()) then null
                    else jsonb_build_object('available', g.quantity, 'reserved', 0, 'purchased', 0)
               end
    ) order by g.created_at, g.id) as gifts
    from public.gifts as g where g.list_id = l.id
  ) as gallery;
$$;

create function public.shared_gift_image_path(token uuid, gift_id uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select g.list_id::text || '/' || g.image_id::text || '.webp'
  from private.accessible_gift_list(token) as l
  join public.gifts as g on g.list_id = l.id
  where g.id = gift_id;
$$;

create function public.record_shared_list_visit(token uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  -- Bloquea mientras se registra la visita para que una revocación concurrente
  -- no permita contabilizar el token después de haberlo invalidado.
  insert into private.gift_list_first_visits (list_id)
  select l.id from public.gift_lists as l
  where l.share_token = token and l.status in ('active', 'closed')
    and l.creator_id is distinct from (select auth.uid())
  for share of l
  on conflict do nothing;
end;
$$;

revoke all on function public.shared_list_metadata(uuid),
  public.shared_list_gallery(uuid), public.shared_gift_image_path(uuid, uuid),
  public.record_shared_list_visit(uuid) from public, anon, authenticated;
grant execute on function public.shared_list_metadata(uuid),
  public.shared_list_gallery(uuid), public.shared_gift_image_path(uuid, uuid),
  public.record_shared_list_visit(uuid) to anon, authenticated;
