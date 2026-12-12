create table public.gifts (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.gift_lists on delete cascade,
  name text not null check (name ~ '[^[:space:]]' and length(name) <= 250),
  quantity integer not null default 1 check (quantity > 0),
  description text not null default '' check (length(description) <= 2000),
  price numeric(12,2) check (price >= 0 and price <> 'NaN'),
  currency text not null default 'PEN' check (currency in ('PEN','USD')),
  link text not null default '' check (link = '' or (length(link) <= 4096 and link ~ '^https?://[^[:space:]]+$')),
  priority text check (priority in ('love','like','nice')),
  image_id uuid,
  created_at timestamptz not null default now(),
  unique(list_id,image_id)
);

alter table public.gifts enable row level security;
revoke all on public.gifts from public, anon, authenticated;
grant select, delete, insert (list_id,name,quantity,description,price,currency,link,priority,image_id),
  update (name,quantity,description,price,currency,link,priority,image_id)
  on public.gifts to authenticated;
create policy "El creador administra los regalos de sus listas" on public.gifts
  for all to authenticated using (list_id in (select id from public.gift_lists));

create function private.limit_gifts()
returns trigger language plpgsql set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.list_id::text, 1));
  if (select count(*) from public.gifts where list_id = new.list_id) >= 100 then
    raise exception 'gift_limit';
  end if;
  return new;
end;
$$;
revoke all on function private.limit_gifts() from public, anon, authenticated;
create trigger limit_gifts before insert on public.gifts
  for each row execute function private.limit_gifts();

-- Solo el servidor escribe imágenes que ya ha decodificado y convertido.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('gift-images','gift-images',false,5242880,array['image/webp']);
create policy "El creador consulta las imágenes de sus regalos"
  on storage.objects for select to authenticated
  using (bucket_id = 'gift-images' and name in (
    select list_id::text || '/' || image_id::text || '.webp'
    from public.gifts where image_id is not null
  ));
