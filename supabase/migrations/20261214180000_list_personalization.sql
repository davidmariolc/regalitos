alter table public.gift_lists
  add column theme text not null default 'occasion' check (theme in
    ('occasion', 'birthday', 'christmas', 'wedding', 'babyShower', 'housewarming', 'graduation', 'other')),
  add column theme_accent text check (theme_accent ~ '^#[0-9a-fA-F]{6}$'),
  add column theme_background text check (theme_background ~ '^#[0-9a-fA-F]{6}$'),
  add column cover_image_id uuid;

grant update (theme, theme_accent, theme_background, cover_image_id)
  on public.gift_lists to authenticated;

create or replace view private.accessible_gift_lists as
select * from public.gift_lists
where share_token is not null and status in ('active', 'closed');

create table private.saved_gift_lists (
  account_id uuid not null references public.accounts on delete cascade,
  list_id uuid not null references public.gift_lists on delete cascade,
  token uuid not null,
  saved_at timestamptz not null default clock_timestamp(),
  primary key (account_id, token)
);

create index saved_gift_lists_list on private.saved_gift_lists (list_id);
alter table private.saved_gift_lists enable row level security;
revoke all on private.saved_gift_lists from public, anon, authenticated;

create function public.set_saved_gift_list(token uuid, saved boolean)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  guest uuid := auth.uid();
begin
  if guest is null or (auth.jwt() -> 'app_metadata' ->> 'provider') is distinct from 'google' then
    return false;
  end if;

  if not saved then
    delete from private.saved_gift_lists as s
    where s.account_id = guest and s.token = set_saved_gift_list.token;
    return true;
  end if;

  insert into private.saved_gift_lists (account_id, list_id, token)
  select guest, l.id, l.share_token
  from private.accessible_gift_lists as l
  join public.accounts as a on a.id = guest
  where l.share_token = set_saved_gift_list.token and l.creator_id <> guest
  for share of l
  on conflict do nothing;

  return exists (
    select 1 from private.saved_gift_lists as s
    join private.accessible_gift_lists as l on l.id = s.list_id and l.share_token = s.token
    where s.account_id = guest and s.token = set_saved_gift_list.token
  );
end;
$$;

create function public.saved_gift_lists()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', l.name, 'token', s.token)
    order by s.saved_at desc, s.token), '[]'::jsonb)
  from private.saved_gift_lists as s
  join private.accessible_gift_lists as l on l.id = s.list_id and l.share_token = s.token
  where s.account_id = (select auth.uid())
    and (select auth.jwt() -> 'app_metadata' ->> 'provider') = 'google';
$$;

revoke all on function public.set_saved_gift_list(uuid, boolean),
  public.saved_gift_lists() from public, anon, authenticated;
grant execute on function public.set_saved_gift_list(uuid, boolean),
  public.saved_gift_lists() to authenticated;

-- El servidor copia las imágenes antes de escribir la lista. Verificamos que
-- las referencias sigan vigentes bajo bloqueo y copiamos solo la lista y los regalos.
create function public.duplicate_gift_list(
  source_id uuid, owner_id uuid, copy_id uuid, copied_cover uuid, copied_images uuid[]
)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  source public.gift_lists;
  current_images uuid[];
begin
  select * into source from public.gift_lists as l
  where l.id = source_id and l.creator_id = owner_id
  for update;

  if not found or source.cover_image_id is distinct from copied_cover then
    return false;
  end if;

  select coalesce(array_agg(locked.image_id order by locked.image_id), '{}'::uuid[])
  into current_images
  from (
    select g.image_id from public.gifts as g
    where g.list_id = source_id
    for share
  ) as locked
  where locked.image_id is not null;

  if current_images is distinct from array(select unnest(copied_images) order by 1) then
    return false;
  end if;

  insert into public.gift_lists (
    id, creator_id, name, mode, occasion, description, cover, cover_image_id,
    welcome, theme, theme_accent, theme_background
  ) values (
    copy_id, owner_id, source.name, source.mode, source.occasion, source.description,
    source.cover, source.cover_image_id, source.welcome, source.theme, source.theme_accent,
    source.theme_background
  );

  insert into public.gifts (
    list_id, name, quantity, description, price, currency, link, priority, image_id, created_at
  )
  select copy_id, g.name, g.quantity, g.description, g.price, g.currency, g.link, g.priority, g.image_id, g.created_at
  from public.gifts as g where g.list_id = source_id;

  return true;
end;
$$;

revoke all on function public.duplicate_gift_list(uuid, uuid, uuid, uuid, uuid[])
  from public, anon, authenticated;
grant execute on function public.duplicate_gift_list(uuid, uuid, uuid, uuid, uuid[]) to service_role;

create or replace function public.shared_list_metadata(token uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('name', l.name, 'cover', l.cover)
    || jsonb_strip_nulls(jsonb_build_object('cover_image_id', l.cover_image_id))
  from private.accessible_gift_lists as l
  where l.share_token = token;
$$;

create function public.shared_list_cover_path(token uuid, image_id uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select l.id::text || '/cover/' || l.cover_image_id::text || '.webp'
  from private.accessible_gift_lists as l
  where l.share_token = token and l.cover_image_id = image_id;
$$;

revoke all on function public.shared_list_cover_path(uuid, uuid) from public, anon, authenticated;
grant execute on function public.shared_list_cover_path(uuid, uuid) to anon, authenticated;

create or replace function public.shared_list_gallery(token uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'name', l.name, 'cover', l.cover, 'occasion', l.occasion,
    'event_date', l.event_date, 'welcome', l.welcome, 'description', l.description,
    'theme', l.theme, 'theme_accent', l.theme_accent, 'theme_background', l.theme_background,
    'cover_image_id', l.cover_image_id,
    'can_save', l.creator_id is distinct from (select auth.uid()) and exists (
      select 1 from public.accounts as a where a.id = (select auth.uid())
        and (select auth.jwt() -> 'app_metadata' ->> 'provider') = 'google'
    ),
    'is_saved', exists (
      select 1 from private.saved_gift_lists as s
      where s.account_id = (select auth.uid()) and s.token = l.share_token and s.list_id = l.id
        and (select auth.jwt() -> 'app_metadata' ->> 'provider') = 'google'
    ),
    'status', l.status,
    'is_guest', (select auth.uid()) is distinct from l.creator_id,
    'show_availability', l.mode = 'other' or l.creator_id is distinct from (select auth.uid()),
    'next_expiry', gallery.next_expiry,
    'gifts', coalesce(gallery.gifts, '[]'::jsonb)
  )
  from private.accessible_gift_lists as l
  cross join lateral (
    select jsonb_agg(jsonb_build_object(
      'id', g.id, 'name', g.name, 'description', g.description, 'price', g.price,
      'currency', g.currency, 'priority', g.priority, 'link', g.link,
      'has_image', g.image_id is not null,
      'units', case when l.mode = 'self' and l.creator_id = (select auth.uid()) then null
                    else jsonb_build_object(
                      'available', greatest(0, g.quantity - c.reserved - c.purchased),
                      'reserved', c.reserved, 'purchased', c.purchased)
               end
    ) order by g.created_at, g.id) as gifts,
      min(c.next_expiry) as next_expiry
    from public.gifts as g
    left join lateral private.gift_commitments(g.id, statement_timestamp()) as c
      on l.mode = 'other' or l.creator_id is distinct from (select auth.uid())
    where g.list_id = l.id
  ) as gallery
  where l.share_token = token;
$$;
