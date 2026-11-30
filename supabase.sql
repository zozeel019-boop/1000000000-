create extension if not exists pgcrypto;

create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug = lower(slug) and char_length(slug) between 3 and 48),
  name text not null check (char_length(name) between 1 and 100),
  plan text not null default 'starter' check (plan in ('starter', 'pro', 'enterprise')),
  status text not null default 'active' check (status in ('trial', 'active', 'suspended')),
  created_at timestamptz not null default now()
);

insert into public.tenants (id, slug, name)
values ('00000000-0000-4000-8000-000000000001', 'el-zoze', 'EL ZOZE BAGS')
on conflict (id) do nothing;

create table if not exists public.tenant_members (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'manager', 'warehouse', 'accountant', 'courier')),
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id)
);

create or replace function public.is_tenant_member(p_tenant_id uuid, p_roles text[] default null)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.tenant_members as member
    join public.tenants as tenant on tenant.id = member.tenant_id
    where member.tenant_id = p_tenant_id
      and member.user_id = auth.uid()
      and tenant.status in ('trial', 'active')
      and (p_roles is null or member.role = any(p_roles))
  );
$$;

revoke all on function public.is_tenant_member(uuid, text[]) from public;
grant execute on function public.is_tenant_member(uuid, text[]) to anon, authenticated;

create or replace function public.get_public_tenant(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('id', tenant.id, 'slug', tenant.slug, 'name', tenant.name)
  from public.tenants as tenant
  where tenant.slug = lower(trim(p_slug))
    and tenant.status in ('trial', 'active');
$$;

revoke all on function public.get_public_tenant(text) from public;
grant execute on function public.get_public_tenant(text) to anon, authenticated;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default '00000000-0000-4000-8000-000000000001'
    references public.tenants (id),
  name text not null check (char_length(name) between 1 and 80),
  category text not null check (char_length(category) between 1 and 40),
  description text not null default '' check (char_length(description) <= 120),
  image_url text,
  price_per_kg numeric(12, 2) check (price_per_kg is null or price_per_kg > 0),
  price_per_bundle numeric(12, 2) check (price_per_bundle is null or price_per_bundle > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_need_a_price check (
    price_per_kg is not null or price_per_bundle is not null
  )
);

create table if not exists public.orders (
  id uuid primary key,
  tenant_id uuid not null default '00000000-0000-4000-8000-000000000001'
    references public.tenants (id),
  customer_name text not null check (char_length(customer_name) between 1 and 80),
  phone text not null check (char_length(phone) between 8 and 24),
  address text not null check (char_length(address) between 4 and 240),
  payment_method text not null check (payment_method in ('cod', 'wallet')),
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'delivering', 'completed', 'rejected')),
  total numeric(12, 2) not null check (total > 0),
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.products
  add column if not exists tenant_id uuid not null default '00000000-0000-4000-8000-000000000001'
    references public.tenants (id),
  add column if not exists price_per_piece numeric(12, 2),
  add column if not exists wholesale_price_per_kg numeric(12, 2),
  add column if not exists wholesale_price_per_bundle numeric(12, 2),
  add column if not exists wholesale_price_per_piece numeric(12, 2),
  add column if not exists cost_per_kg numeric(12, 2),
  add column if not exists cost_per_bundle numeric(12, 2),
  add column if not exists cost_per_piece numeric(12, 2),
  add column if not exists stock_kg numeric(12, 3) not null default 0,
  add column if not exists stock_bundle integer not null default 0,
  add column if not exists stock_piece integer not null default 0;

alter table public.products drop constraint if exists products_need_a_price;
alter table public.products add constraint products_need_a_price check (
  price_per_kg is not null or price_per_bundle is not null or price_per_piece is not null
);
alter table public.products drop constraint if exists products_stock_nonnegative;
alter table public.products add constraint products_stock_nonnegative check (
  stock_kg >= 0 and stock_bundle >= 0 and stock_piece >= 0
);
alter table public.products drop constraint if exists products_extended_prices_positive;
alter table public.products add constraint products_extended_prices_positive check (
  (price_per_piece is null or price_per_piece > 0)
  and (wholesale_price_per_kg is null or wholesale_price_per_kg > 0)
  and (wholesale_price_per_bundle is null or wholesale_price_per_bundle > 0)
  and (wholesale_price_per_piece is null or wholesale_price_per_piece > 0)
  and (cost_per_kg is null or cost_per_kg > 0)
  and (cost_per_bundle is null or cost_per_bundle > 0)
  and (cost_per_piece is null or cost_per_piece > 0)
);

alter table public.orders
  add column if not exists tenant_id uuid not null default '00000000-0000-4000-8000-000000000001'
    references public.tenants (id),
  add column if not exists customer_id uuid references auth.users (id) on delete set null,
  add column if not exists is_wholesale boolean not null default false,
  add column if not exists cost_total numeric(12, 2) not null default 0,
  add column if not exists discount_total numeric(12, 2) not null default 0;
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('pending', 'accepted', 'delivering', 'completed', 'rejected'));
alter table public.orders drop constraint if exists orders_cost_total_nonnegative;
alter table public.orders add constraint orders_cost_total_nonnegative check (cost_total >= 0);
alter table public.orders drop constraint if exists orders_discount_total_nonnegative;
alter table public.orders add constraint orders_discount_total_nonnegative check (discount_total >= 0);

create table if not exists public.customer_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  customer_type text not null default 'retail' check (customer_type in ('retail', 'dealer')),
  name text not null check (char_length(name) between 1 and 80),
  phone text not null check (char_length(phone) between 8 and 24),
  address text not null default '' check (char_length(address) <= 240),
  created_at timestamptz not null default now()
);

create table if not exists public.wholesale_discount_tiers (
  id uuid primary key default gen_random_uuid(),
  sales_unit text not null check (sales_unit in ('kg', 'bundle', 'piece')),
  minimum_quantity numeric(12, 3) not null check (minimum_quantity > 0),
  discount_percent numeric(5, 2) not null check (discount_percent between 0 and 99.99),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (sales_unit, minimum_quantity)
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  description text not null check (char_length(description) between 1 and 160),
  category text not null check (char_length(category) between 1 and 60),
  amount numeric(12, 2) not null check (amount > 0),
  occurred_at date not null default current_date,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.stock_movements (
  id bigint generated always as identity primary key,
  product_id uuid references public.products (id) on delete set null,
  sales_unit text not null check (sales_unit in ('kg', 'bundle', 'piece')),
  quantity_change numeric(12, 3) not null check (quantity_change <> 0),
  reason text not null,
  order_id uuid references public.orders (id) on delete set null,
  actor_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists orders_created_at_idx on public.orders (created_at desc);
create index if not exists products_active_created_at_idx on public.products (active, created_at desc);
create index if not exists wholesale_discount_tiers_lookup_idx
  on public.wholesale_discount_tiers (sales_unit, minimum_quantity desc)
  where active;
create index if not exists expenses_occurred_at_idx on public.expenses (occurred_at desc);
create index if not exists stock_movements_product_created_idx
  on public.stock_movements (product_id, created_at desc);

create or replace function public.is_el_zoze_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = auth.uid()
  );
$$;

revoke all on function public.is_el_zoze_admin() from public;
grant execute on function public.is_el_zoze_admin() to anon, authenticated;
grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;
grant select on public.orders to authenticated;
grant select, insert, update on public.customer_profiles to authenticated;
grant select on public.wholesale_discount_tiers to anon, authenticated;
grant insert, update, delete on public.wholesale_discount_tiers to authenticated;
grant select, insert, update, delete on public.expenses to authenticated;
grant select on public.stock_movements to authenticated;

alter table public.admin_users enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.customer_profiles enable row level security;
alter table public.wholesale_discount_tiers enable row level security;
alter table public.expenses enable row level security;
alter table public.stock_movements enable row level security;

drop policy if exists "public can read active products" on public.products;
create policy "public can read active products"
  on public.products for select
  to anon, authenticated
  using (active or public.is_el_zoze_admin());

drop policy if exists "admins can add products" on public.products;
create policy "admins can add products"
  on public.products for insert
  to authenticated
  with check (public.is_el_zoze_admin());

drop policy if exists "admins can edit products" on public.products;
create policy "admins can edit products"
  on public.products for update
  to authenticated
  using (public.is_el_zoze_admin())
  with check (public.is_el_zoze_admin());

drop policy if exists "admins can delete products" on public.products;
create policy "admins can delete products"
  on public.products for delete
  to authenticated
  using (public.is_el_zoze_admin());

drop policy if exists "users and admins can read profiles" on public.customer_profiles;
create policy "users and admins can read profiles"
  on public.customer_profiles for select to authenticated
  using (user_id = auth.uid() or public.is_el_zoze_admin());

drop policy if exists "users can create own profile" on public.customer_profiles;
create policy "users can create own profile"
  on public.customer_profiles for insert to authenticated
  with check (user_id = auth.uid() and customer_type = 'retail');

drop policy if exists "users and admins can edit profiles" on public.customer_profiles;
drop policy if exists "admins can edit profiles" on public.customer_profiles;
create policy "admins can edit profiles"
  on public.customer_profiles for update to authenticated
  using (public.is_el_zoze_admin())
  with check (public.is_el_zoze_admin());

drop policy if exists "public can read active wholesale tiers" on public.wholesale_discount_tiers;
create policy "public can read active wholesale tiers"
  on public.wholesale_discount_tiers for select to anon, authenticated
  using (active or public.is_el_zoze_admin());

drop policy if exists "admins can manage wholesale tiers" on public.wholesale_discount_tiers;
create policy "admins can manage wholesale tiers"
  on public.wholesale_discount_tiers for all to authenticated
  using (public.is_el_zoze_admin())
  with check (public.is_el_zoze_admin());

drop policy if exists "admins can manage expenses" on public.expenses;
create policy "admins can manage expenses"
  on public.expenses for all to authenticated
  using (public.is_el_zoze_admin())
  with check (public.is_el_zoze_admin());

drop policy if exists "admins can read stock movements" on public.stock_movements;
create policy "admins can read stock movements"
  on public.stock_movements for select to authenticated
  using (public.is_el_zoze_admin());

drop policy if exists "admins can read orders" on public.orders;
create policy "admins can read orders"
  on public.orders for select
  to authenticated
  using (public.is_el_zoze_admin());

drop policy if exists "admins can update orders" on public.orders;
drop policy if exists "customers can read own orders" on public.orders;
create policy "customers can read own orders"
  on public.orders for select to authenticated
  using (customer_id = auth.uid());

drop function if exists public.create_customer_order(uuid, text, text, text, text, jsonb);
drop function if exists public.create_customer_order(uuid, text, text, text, text, jsonb, boolean);

create or replace function public.create_customer_order(
  p_id uuid,
  p_customer_name text,
  p_phone text,
  p_address text,
  p_payment_method text,
  p_items jsonb,
  p_is_wholesale boolean,
  p_tenant_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  item jsonb;
  product_row public.products%rowtype;
  product_id uuid;
  unit_name text;
  quantity_value numeric;
  list_price numeric;
  discount_percent numeric(5, 2);
  unit_price numeric;
  unit_cost numeric;
  order_items jsonb := '[]'::jsonb;
  order_total numeric(12, 2) := 0;
  cost_total numeric(12, 2) := 0;
  discount_total numeric(12, 2) := 0;
  item_count integer := 0;
begin
  if not exists (
    select 1 from public.tenants
    where id = p_tenant_id and status in ('trial', 'active')
  ) then
    raise exception 'Shop is not available';
  end if;

  if char_length(trim(p_customer_name)) not between 1 and 80
    or char_length(trim(p_phone)) not between 8 and 24
    or char_length(trim(p_address)) not between 4 and 240 then
    raise exception 'Invalid customer details';
  end if;

  if p_payment_method not in ('cod', 'wallet')
    or jsonb_typeof(p_items) <> 'array'
    or jsonb_array_length(p_items) not between 1 and 50 then
    raise exception 'Invalid order';
  end if;

  for item in select value from jsonb_array_elements(p_items)
  loop
    item_count := item_count + 1;
    begin
      product_id := (item->>'productId')::uuid;
      quantity_value := (item->>'quantity')::numeric;
    exception when others then
      raise exception 'Invalid order item';
    end;
    unit_name := item->>'unit';

    if quantity_value <= 0 or quantity_value > 10000
      or (unit_name in ('bundle', 'piece') and quantity_value <> trunc(quantity_value))
      or unit_name not in ('kg', 'bundle', 'piece') then
      raise exception 'Invalid order item quantity or unit';
    end if;

    select *
      into product_row
      from public.products
      where id = product_id and tenant_id = p_tenant_id and active
      for share;

    if not found then
      raise exception 'A product is no longer available';
    end if;

    list_price := case unit_name
      when 'kg' then product_row.price_per_kg
      when 'bundle' then product_row.price_per_bundle
      when 'piece' then product_row.price_per_piece
    end;

    if p_is_wholesale then
      list_price := coalesce(
        case unit_name
          when 'kg' then product_row.wholesale_price_per_kg
          when 'bundle' then product_row.wholesale_price_per_bundle
          when 'piece' then product_row.wholesale_price_per_piece
        end,
        list_price
      );
    end if;

    if list_price is null then
      raise exception 'The selected sales unit is not available';
    end if;
    unit_cost := case unit_name
      when 'kg' then product_row.cost_per_kg
      when 'bundle' then product_row.cost_per_bundle
      when 'piece' then product_row.cost_per_piece
    end;

    discount_percent := 0;
    if p_is_wholesale then
      select tier.discount_percent
        into discount_percent
        from public.wholesale_discount_tiers as tier
        where tier.tenant_id = p_tenant_id
          and tier.sales_unit = unit_name
          and tier.active
          and tier.minimum_quantity <= quantity_value
        order by tier.minimum_quantity desc
        limit 1;
      discount_percent := coalesce(discount_percent, 0);
    end if;

    unit_price := round(list_price * (1 - discount_percent / 100), 2);
    if unit_price <= 0 then
      raise exception 'The discount results in an invalid unit price';
    end if;
    order_total := order_total + (unit_price * quantity_value);
    cost_total := cost_total + (coalesce(unit_cost, 0) * quantity_value);
    discount_total := discount_total + ((list_price - unit_price) * quantity_value);
    order_items := order_items || jsonb_build_array(jsonb_build_object(
      'productId', product_row.id,
      'name', product_row.name,
      'unit', unit_name,
      'quantity', quantity_value,
      'price', unit_price,
      'costPrice', coalesce(unit_cost, 0),
      'listPrice', list_price,
      'discountPercent', discount_percent
    ));
  end loop;

  if item_count = 0 or order_total <= 0 then
    raise exception 'Order must contain at least one priced item';
  end if;

  insert into public.orders (
    id, tenant_id, customer_id, customer_name, phone, address, payment_method,
    is_wholesale, status, total, cost_total, discount_total, items
  ) values (
    p_id, p_tenant_id, auth.uid(), trim(p_customer_name), trim(p_phone), trim(p_address),
    p_payment_method, coalesce(p_is_wholesale, false), 'pending',
    order_total, cost_total, discount_total, order_items
  );

  return p_id;
end;
$$;

revoke all on function public.create_customer_order(uuid, text, text, text, text, jsonb, boolean, uuid) from public;
grant execute on function public.create_customer_order(uuid, text, text, text, text, jsonb, boolean, uuid) to anon, authenticated;

drop function if exists public.track_customer_order(uuid, text);
create or replace function public.track_customer_order(p_order_id uuid, p_phone text, p_tenant_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  order_row public.orders%rowtype;
  phone_digits text;
begin
  phone_digits := translate(
    regexp_replace(p_phone, '[^0-9٠-٩۰-۹]', '', 'g'),
    '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹',
    '01234567890123456789'
  );
  select * into order_row
    from public.orders
    where id = p_order_id
      and tenant_id = p_tenant_id
      and translate(
        regexp_replace(phone, '[^0-9٠-٩۰-۹]', '', 'g'),
        '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹',
        '01234567890123456789'
      ) = phone_digits;
  if not found then
    raise exception 'Order not found or phone number does not match';
  end if;
  return jsonb_build_object(
    'id', order_row.id,
    'status', order_row.status,
    'total', order_row.total,
    'isWholesale', order_row.is_wholesale,
    'courierName', order_row.courier_name,
    'trackingUrl', order_row.tracking_url,
    'createdAt', order_row.created_at
  );
end;
$$;

revoke all on function public.track_customer_order(uuid, text, uuid) from public;
grant execute on function public.track_customer_order(uuid, text, uuid) to anon, authenticated;

create or replace function public.record_stock_movement()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  movement_reason text := coalesce(nullif(current_setting('el_zoze.stock_reason', true), ''), 'manual_adjustment');
  movement_order_id uuid := nullif(current_setting('el_zoze.stock_order_id', true), '')::uuid;
begin
  if tg_op = 'INSERT' then
    if new.stock_kg <> 0 then
      insert into public.stock_movements (tenant_id, product_id, sales_unit, quantity_change, reason, order_id, actor_id)
      values (new.tenant_id, new.id, 'kg', new.stock_kg, 'initial_stock', null, auth.uid());
    end if;
    if new.stock_bundle <> 0 then
      insert into public.stock_movements (tenant_id, product_id, sales_unit, quantity_change, reason, order_id, actor_id)
      values (new.tenant_id, new.id, 'bundle', new.stock_bundle, 'initial_stock', null, auth.uid());
    end if;
    if new.stock_piece <> 0 then
      insert into public.stock_movements (tenant_id, product_id, sales_unit, quantity_change, reason, order_id, actor_id)
      values (new.tenant_id, new.id, 'piece', new.stock_piece, 'initial_stock', null, auth.uid());
    end if;
    return new;
  end if;

  if new.stock_kg is distinct from old.stock_kg then
    insert into public.stock_movements (tenant_id, product_id, sales_unit, quantity_change, reason, order_id, actor_id)
    values (new.tenant_id, new.id, 'kg', new.stock_kg - old.stock_kg, movement_reason, movement_order_id, auth.uid());
  end if;
  if new.stock_bundle is distinct from old.stock_bundle then
    insert into public.stock_movements (tenant_id, product_id, sales_unit, quantity_change, reason, order_id, actor_id)
    values (new.tenant_id, new.id, 'bundle', new.stock_bundle - old.stock_bundle, movement_reason, movement_order_id, auth.uid());
  end if;
  if new.stock_piece is distinct from old.stock_piece then
    insert into public.stock_movements (tenant_id, product_id, sales_unit, quantity_change, reason, order_id, actor_id)
    values (new.tenant_id, new.id, 'piece', new.stock_piece - old.stock_piece, movement_reason, movement_order_id, auth.uid());
  end if;
  return new;
end;
$$;

drop trigger if exists products_record_stock_movement on public.products;
create trigger products_record_stock_movement
  after insert or update of stock_kg, stock_bundle, stock_piece on public.products
  for each row execute function public.record_stock_movement();
revoke all on function public.record_stock_movement() from public;

create or replace function public.set_product_stock(
  p_product_id uuid,
  p_expected_kg numeric,
  p_expected_bundle integer,
  p_expected_piece integer,
  p_stock_kg numeric,
  p_stock_bundle integer,
  p_stock_piece integer
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  current_stock record;
begin
  if p_stock_kg < 0 or p_stock_bundle < 0 or p_stock_piece < 0 then
    raise exception 'Stock values cannot be negative';
  end if;

  select tenant_id, stock_kg, stock_bundle, stock_piece into current_stock
    from public.products
    where id = p_product_id
    for update;
  if not found then
    raise exception 'Product not found';
  end if;
  if not public.is_tenant_member(current_stock.tenant_id, array['owner', 'admin', 'manager', 'warehouse']) then
    raise exception 'Administrator access required';
  end if;
  if current_stock.stock_kg is distinct from p_expected_kg
    or current_stock.stock_bundle is distinct from p_expected_bundle
    or current_stock.stock_piece is distinct from p_expected_piece then
    raise exception 'Stock changed in another session. Refresh and retry';
  end if;

  update public.products
    set stock_kg = p_stock_kg,
        stock_bundle = p_stock_bundle,
        stock_piece = p_stock_piece,
        updated_at = now()
    where id = p_product_id;
  return p_product_id;
end;
$$;

revoke all on function public.set_product_stock(uuid, numeric, integer, integer, numeric, integer, integer) from public;
grant execute on function public.set_product_stock(uuid, numeric, integer, integer, numeric, integer, integer) to authenticated;

create or replace function public.update_order_status(p_order_id uuid, p_status text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  order_row public.orders%rowtype;
  item jsonb;
  item_product_id uuid;
  item_unit text;
  item_quantity numeric;
  changed_rows integer;
begin
  if p_status not in ('accepted', 'delivering', 'completed', 'rejected') then
    raise exception 'Invalid order status';
  end if;

  select * into order_row
    from public.orders
    where id = p_order_id
    for update;
  if not found then
    raise exception 'Order not found';
  end if;
  if not public.is_tenant_member(order_row.tenant_id, array['owner', 'admin', 'manager', 'warehouse', 'courier']) then
    raise exception 'Administrator access required';
  end if;

  if not (
    (order_row.status = 'pending' and p_status in ('accepted', 'rejected'))
    or (order_row.status = 'accepted' and p_status = 'delivering')
    or (order_row.status = 'delivering' and p_status = 'completed')
  ) then
    raise exception 'Invalid order status transition';
  end if;

  if p_status = 'accepted' then
    perform set_config('el_zoze.stock_reason', 'order_fulfillment', true);
    perform set_config('el_zoze.stock_order_id', p_order_id::text, true);
    for item in select value from jsonb_array_elements(order_row.items)
    loop
      item_product_id := (item->>'productId')::uuid;
      item_unit := item->>'unit';
      item_quantity := (item->>'quantity')::numeric;

      if item_unit = 'kg' then
        update public.products
          set stock_kg = stock_kg - item_quantity, updated_at = now()
          where id = item_product_id and tenant_id = order_row.tenant_id and stock_kg >= item_quantity;
      elsif item_unit = 'bundle' then
        update public.products
          set stock_bundle = stock_bundle - item_quantity, updated_at = now()
          where id = item_product_id and tenant_id = order_row.tenant_id and stock_bundle >= item_quantity;
      elsif item_unit = 'piece' then
        update public.products
          set stock_piece = stock_piece - item_quantity, updated_at = now()
          where id = item_product_id and tenant_id = order_row.tenant_id and stock_piece >= item_quantity;
      else
        raise exception 'Invalid order item unit';
      end if;

      get diagnostics changed_rows = row_count;
      if changed_rows = 0 then
        raise exception 'Insufficient stock for product %', item_product_id;
      end if;
    end loop;
  end if;

  update public.orders
    set status = p_status, updated_at = now()
    where id = p_order_id;
  return p_order_id;
end;
$$;

revoke all on function public.update_order_status(uuid, text) from public;
grant execute on function public.update_order_status(uuid, text) to authenticated;
revoke update on public.orders from authenticated;

insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update set public = true;

drop policy if exists "public can view product images" on storage.objects;
create policy "public can view product images"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'product-images');

drop policy if exists "admins can upload product images" on storage.objects;
create policy "admins can upload product images"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'product-images' and public.is_el_zoze_admin());

drop policy if exists "admins can update product images" on storage.objects;
create policy "admins can update product images"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'product-images' and public.is_el_zoze_admin())
  with check (bucket_id = 'product-images' and public.is_el_zoze_admin());

drop policy if exists "admins can delete product images" on storage.objects;
create policy "admins can delete product images"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'product-images' and public.is_el_zoze_admin());

-- After creating the owner in Supabase Auth, add their UUID from auth.users here:
-- insert into public.tenant_members (tenant_id, user_id, role)
-- select '00000000-0000-4000-8000-000000000001'::uuid, id, 'owner'
-- from auth.users where email = 'OWNER_EMAIL'
-- on conflict (tenant_id, user_id) do nothing;

create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (char_length(code) between 1 and 24),
  name text not null check (char_length(name) between 1 and 80),
  address text not null default '' check (char_length(address) <= 240),
  phone text not null default '' check (char_length(phone) <= 24),
  active boolean not null default true,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index if not exists branches_single_default_idx
  on public.branches (is_default) where is_default;

insert into public.branches (code, name, is_default)
values ('MAIN', 'الفرع الرئيسي', true)
on conflict (code) do nothing;

alter table public.products
  add column if not exists barcode text,
  add column if not exists reorder_point_kg numeric(12, 3) not null default 0,
  add column if not exists reorder_point_bundle integer not null default 0,
  add column if not exists reorder_point_piece integer not null default 0;

create unique index if not exists products_barcode_unique_idx
  on public.products (barcode) where barcode is not null;

create table if not exists public.branch_inventory (
  branch_id uuid not null references public.branches (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  stock_kg numeric(12, 3) not null default 0 check (stock_kg >= 0),
  stock_bundle integer not null default 0 check (stock_bundle >= 0),
  stock_piece integer not null default 0 check (stock_piece >= 0),
  updated_at timestamptz not null default now(),
  primary key (branch_id, product_id)
);

insert into public.branch_inventory (branch_id, product_id, stock_kg, stock_bundle, stock_piece)
select branch.id, product.id, product.stock_kg, product.stock_bundle, product.stock_piece
from public.branches as branch
cross join public.products as product
where branch.is_default
on conflict (branch_id, product_id) do nothing;

alter table public.orders
  add column if not exists branch_id uuid references public.branches (id) on delete set null,
  add column if not exists courier_name text,
  add column if not exists courier_phone text,
  add column if not exists tracking_url text,
  add column if not exists delivery_fee numeric(12, 2) not null default 0,
  add column if not exists coupon_code text,
  add column if not exists points_earned integer not null default 0,
  add column if not exists points_redeemed integer not null default 0;

update public.orders
set branch_id = (select id from public.branches where is_default limit 1)
where branch_id is null;

create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  phone text not null default '' check (char_length(phone) <= 24),
  email text not null default '' check (char_length(email) <= 120),
  address text not null default '' check (char_length(address) <= 240),
  notes text not null default '' check (char_length(notes) <= 500),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers (id),
  branch_id uuid not null references public.branches (id),
  invoice_number text not null default '' check (char_length(invoice_number) <= 80),
  status text not null default 'received' check (status in ('draft', 'received', 'cancelled')),
  total numeric(12, 2) not null check (total >= 0),
  amount_paid numeric(12, 2) not null default 0 check (amount_paid >= 0),
  occurred_at date not null default current_date,
  notes text not null default '' check (char_length(notes) <= 500),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint purchases_paid_not_over_total check (amount_paid <= total)
);

create table if not exists public.purchase_items (
  id bigint generated always as identity primary key,
  purchase_id uuid not null references public.purchases (id) on delete cascade,
  product_id uuid not null references public.products (id),
  sales_unit text not null check (sales_unit in ('kg', 'bundle', 'piece')),
  quantity numeric(12, 3) not null check (quantity > 0),
  unit_cost numeric(12, 2) not null check (unit_cost >= 0),
  constraint purchase_items_whole_units check (
    sales_unit = 'kg' or quantity = trunc(quantity)
  )
);

create table if not exists public.cash_transactions (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches (id),
  supplier_id uuid references public.suppliers (id) on delete set null,
  transaction_type text not null check (transaction_type in ('income', 'expense')),
  source_type text not null check (
    source_type in ('manual', 'order', 'purchase', 'supplier_payment', 'refund', 'expense')
  ),
  source_id text,
  description text not null check (char_length(description) between 1 and 180),
  amount numeric(12, 2) not null check (amount > 0),
  occurred_at timestamptz not null default now(),
  recorded_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (source_type, source_id, transaction_type)
);

create table if not exists public.couriers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  phone text not null check (char_length(phone) between 8 and 24),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.courier_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  status text not null check (status in ('assigned', 'picked_up', 'delivering', 'delivered', 'exception')),
  note text not null default '' check (char_length(note) <= 240),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null
);

create table if not exists public.promotions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code = upper(code) and char_length(code) between 3 and 32),
  discount_type text not null check (discount_type in ('percent', 'fixed')),
  discount_value numeric(12, 2) not null check (discount_value > 0),
  minimum_order numeric(12, 2) not null default 0 check (minimum_order >= 0),
  starts_at timestamptz,
  ends_at timestamptz,
  usage_limit integer check (usage_limit is null or usage_limit > 0),
  usage_count integer not null default 0 check (usage_count >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint promotions_valid_period check (ends_at is null or starts_at is null or ends_at > starts_at),
  constraint promotions_valid_percent check (discount_type <> 'percent' or discount_value < 100)
);

create table if not exists public.promotion_redemptions (
  id bigint generated always as identity primary key,
  promotion_id uuid not null references public.promotions (id),
  order_id uuid not null unique references public.orders (id) on delete cascade,
  phone text not null check (char_length(phone) between 8 and 24),
  discount_amount numeric(12, 2) not null check (discount_amount > 0),
  redeemed_at timestamptz not null default now()
);

create table if not exists public.loyalty_accounts (
  phone text primary key check (char_length(phone) between 8 and 24),
  customer_name text not null default '' check (char_length(customer_name) <= 80),
  points integer not null default 0 check (points >= 0),
  lifetime_points integer not null default 0 check (lifetime_points >= points),
  updated_at timestamptz not null default now()
);

create table if not exists public.loyalty_transactions (
  id bigint generated always as identity primary key,
  phone text not null references public.loyalty_accounts (phone) on delete cascade,
  points_change integer not null check (points_change <> 0),
  reason text not null check (char_length(reason) between 1 and 120),
  order_id uuid references public.orders (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.order_returns (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id),
  status text not null default 'requested' check (status in ('requested', 'approved', 'rejected', 'refunded')),
  reason text not null check (char_length(reason) between 1 and 240),
  refund_amount numeric(12, 2) not null default 0 check (refund_amount >= 0),
  branch_id uuid not null references public.branches (id),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_return_items (
  id bigint generated always as identity primary key,
  return_id uuid not null references public.order_returns (id) on delete cascade,
  product_id uuid not null references public.products (id),
  sales_unit text not null check (sales_unit in ('kg', 'bundle', 'piece')),
  quantity numeric(12, 3) not null check (quantity > 0),
  restock boolean not null default true,
  constraint order_return_items_whole_units check (
    sales_unit = 'kg' or quantity = trunc(quantity)
  )
);

create table if not exists public.marketing_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  message text not null check (char_length(message) between 1 and 500),
  starts_at timestamptz,
  ends_at timestamptz,
  consent_required boolean not null default true,
  active boolean not null default false,
  created_at timestamptz not null default now(),
  constraint marketing_campaigns_valid_period check (ends_at is null or starts_at is null or ends_at > starts_at)
);

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null check (char_length(action) between 1 and 80),
  entity_type text not null check (char_length(entity_type) between 1 and 80),
  entity_id text,
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  created_at timestamptz not null default now()
);

create index if not exists branch_inventory_product_idx on public.branch_inventory (product_id);
create index if not exists purchases_supplier_date_idx on public.purchases (supplier_id, occurred_at desc);
create index if not exists cash_transactions_branch_date_idx on public.cash_transactions (branch_id, occurred_at desc);
create index if not exists courier_events_order_date_idx on public.courier_events (order_id, created_at desc);
create index if not exists loyalty_transactions_phone_date_idx on public.loyalty_transactions (phone, created_at desc);
create index if not exists order_returns_order_date_idx on public.order_returns (order_id, created_at desc);

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'branches', 'branch_inventory', 'suppliers', 'purchases', 'purchase_items',
    'cash_transactions', 'couriers', 'courier_events', 'promotions',
    'promotion_redemptions', 'loyalty_accounts', 'loyalty_transactions',
    'order_returns', 'order_return_items', 'marketing_campaigns', 'audit_log'
  ]
  loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('drop policy if exists %I on public.%I', 'admins manage ' || table_name, table_name);
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.is_el_zoze_admin()) with check (public.is_el_zoze_admin())',
      'admins manage ' || table_name,
      table_name
    );
    execute format('grant select, insert, update, delete on public.%I to authenticated', table_name);
  end loop;
end;
$$;

grant usage, select on all sequences in schema public to authenticated;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'customer_profiles', 'wholesale_discount_tiers', 'expenses', 'stock_movements',
    'branches', 'branch_inventory', 'suppliers', 'purchases', 'purchase_items',
    'cash_transactions', 'couriers', 'courier_events', 'promotions',
    'promotion_redemptions', 'loyalty_accounts', 'loyalty_transactions',
    'order_returns', 'order_return_items', 'marketing_campaigns', 'audit_log'
  ]
  loop
    execute format(
      'alter table public.%I add column if not exists tenant_id uuid not null default %L::uuid references public.tenants(id)',
      table_name,
      '00000000-0000-4000-8000-000000000001'
    );
  end loop;
end;
$$;

insert into public.tenant_members (tenant_id, user_id, role)
select '00000000-0000-4000-8000-000000000001'::uuid, user_id, 'owner'
from public.admin_users
on conflict (tenant_id, user_id) do nothing;

alter table public.customer_profiles drop constraint if exists customer_profiles_pkey;
alter table public.customer_profiles add constraint customer_profiles_pkey primary key (tenant_id, user_id);

alter table public.loyalty_transactions drop constraint if exists loyalty_transactions_phone_fkey;
alter table public.loyalty_transactions drop constraint if exists loyalty_transactions_tenant_phone_fkey;
alter table public.loyalty_accounts drop constraint if exists loyalty_accounts_pkey;
alter table public.loyalty_accounts add constraint loyalty_accounts_pkey primary key (tenant_id, phone);
alter table public.loyalty_transactions
  add constraint loyalty_transactions_tenant_phone_fkey
  foreign key (tenant_id, phone)
  references public.loyalty_accounts (tenant_id, phone)
  on delete cascade;

alter table public.branches drop constraint if exists branches_code_key;
drop index if exists public.branches_single_default_idx;
create unique index if not exists branches_tenant_code_idx on public.branches (tenant_id, code);
create unique index if not exists branches_single_default_per_tenant_idx
  on public.branches (tenant_id) where is_default;

alter table public.wholesale_discount_tiers
  drop constraint if exists wholesale_discount_tiers_sales_unit_minimum_quantity_key;
create unique index if not exists wholesale_discount_tiers_tenant_tier_idx
  on public.wholesale_discount_tiers (tenant_id, sales_unit, minimum_quantity);

drop index if exists public.products_barcode_unique_idx;
create unique index if not exists products_tenant_barcode_unique_idx
  on public.products (tenant_id, barcode) where barcode is not null;

alter table public.promotions drop constraint if exists promotions_code_key;
create unique index if not exists promotions_tenant_code_idx on public.promotions (tenant_id, code);

alter table public.cash_transactions
  drop constraint if exists cash_transactions_source_type_source_id_transaction_type_key;
create unique index if not exists cash_transactions_tenant_source_idx
  on public.cash_transactions (tenant_id, source_type, source_id, transaction_type)
  where source_id is not null;

create unique index if not exists products_tenant_id_id_idx on public.products (tenant_id, id);
create unique index if not exists branches_tenant_id_id_idx on public.branches (tenant_id, id);
create unique index if not exists purchases_tenant_id_id_idx on public.purchases (tenant_id, id);
create unique index if not exists suppliers_tenant_id_id_idx on public.suppliers (tenant_id, id);
create unique index if not exists promotions_tenant_id_id_idx on public.promotions (tenant_id, id);
create unique index if not exists order_returns_tenant_id_id_idx on public.order_returns (tenant_id, id);
create unique index if not exists orders_tenant_id_id_idx on public.orders (tenant_id, id);

alter table public.orders drop constraint if exists orders_tenant_branch_fkey;
alter table public.orders add constraint orders_tenant_branch_fkey
  foreign key (tenant_id, branch_id) references public.branches (tenant_id, id);
alter table public.branch_inventory drop constraint if exists branch_inventory_tenant_branch_fkey;
alter table public.branch_inventory add constraint branch_inventory_tenant_branch_fkey
  foreign key (tenant_id, branch_id) references public.branches (tenant_id, id) on delete cascade;
alter table public.branch_inventory drop constraint if exists branch_inventory_tenant_product_fkey;
alter table public.branch_inventory add constraint branch_inventory_tenant_product_fkey
  foreign key (tenant_id, product_id) references public.products (tenant_id, id) on delete cascade;
alter table public.purchases drop constraint if exists purchases_tenant_supplier_fkey;
alter table public.purchases add constraint purchases_tenant_supplier_fkey
  foreign key (tenant_id, supplier_id) references public.suppliers (tenant_id, id);
alter table public.purchases drop constraint if exists purchases_tenant_branch_fkey;
alter table public.purchases add constraint purchases_tenant_branch_fkey
  foreign key (tenant_id, branch_id) references public.branches (tenant_id, id);
alter table public.purchase_items drop constraint if exists purchase_items_tenant_purchase_fkey;
alter table public.purchase_items add constraint purchase_items_tenant_purchase_fkey
  foreign key (tenant_id, purchase_id) references public.purchases (tenant_id, id) on delete cascade;
alter table public.purchase_items drop constraint if exists purchase_items_tenant_product_fkey;
alter table public.purchase_items add constraint purchase_items_tenant_product_fkey
  foreign key (tenant_id, product_id) references public.products (tenant_id, id);
alter table public.cash_transactions drop constraint if exists cash_transactions_tenant_branch_fkey;
alter table public.cash_transactions add constraint cash_transactions_tenant_branch_fkey
  foreign key (tenant_id, branch_id) references public.branches (tenant_id, id);
alter table public.cash_transactions drop constraint if exists cash_transactions_tenant_supplier_fkey;
alter table public.cash_transactions add constraint cash_transactions_tenant_supplier_fkey
  foreign key (tenant_id, supplier_id) references public.suppliers (tenant_id, id);
alter table public.courier_events drop constraint if exists courier_events_tenant_order_fkey;
alter table public.courier_events add constraint courier_events_tenant_order_fkey
  foreign key (tenant_id, order_id) references public.orders (tenant_id, id) on delete cascade;
alter table public.promotion_redemptions drop constraint if exists promotion_redemptions_tenant_promotion_fkey;
alter table public.promotion_redemptions add constraint promotion_redemptions_tenant_promotion_fkey
  foreign key (tenant_id, promotion_id) references public.promotions (tenant_id, id);
alter table public.promotion_redemptions drop constraint if exists promotion_redemptions_tenant_order_fkey;
alter table public.promotion_redemptions add constraint promotion_redemptions_tenant_order_fkey
  foreign key (tenant_id, order_id) references public.orders (tenant_id, id) on delete cascade;
alter table public.loyalty_transactions drop constraint if exists loyalty_transactions_tenant_order_fkey;
alter table public.loyalty_transactions add constraint loyalty_transactions_tenant_order_fkey
  foreign key (tenant_id, order_id) references public.orders (tenant_id, id);
alter table public.order_returns drop constraint if exists order_returns_tenant_order_fkey;
alter table public.order_returns add constraint order_returns_tenant_order_fkey
  foreign key (tenant_id, order_id) references public.orders (tenant_id, id);
alter table public.order_returns drop constraint if exists order_returns_tenant_branch_fkey;
alter table public.order_returns add constraint order_returns_tenant_branch_fkey
  foreign key (tenant_id, branch_id) references public.branches (tenant_id, id);
alter table public.order_return_items drop constraint if exists order_return_items_tenant_return_fkey;
alter table public.order_return_items add constraint order_return_items_tenant_return_fkey
  foreign key (tenant_id, return_id) references public.order_returns (tenant_id, id) on delete cascade;
alter table public.order_return_items drop constraint if exists order_return_items_tenant_product_fkey;
alter table public.order_return_items add constraint order_return_items_tenant_product_fkey
  foreign key (tenant_id, product_id) references public.products (tenant_id, id);

create or replace function public.get_public_wholesale_tiers(p_tenant_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    jsonb_agg(jsonb_build_object(
      'id', tier.id,
      'sales_unit', tier.sales_unit,
      'minimum_quantity', tier.minimum_quantity,
      'discount_percent', tier.discount_percent
    ) order by tier.sales_unit, tier.minimum_quantity),
    '[]'::jsonb
  )
  from public.wholesale_discount_tiers as tier
  join public.tenants as tenant on tenant.id = tier.tenant_id
  where tier.tenant_id = p_tenant_id
    and tier.active
    and tenant.status in ('trial', 'active');
$$;

revoke all on function public.get_public_wholesale_tiers(uuid) from public;
grant execute on function public.get_public_wholesale_tiers(uuid) to anon, authenticated;

alter table public.tenants enable row level security;
alter table public.tenant_members enable row level security;

drop policy if exists "public can read active products" on public.products;
create policy "public can read active products"
  on public.products for select to anon, authenticated
  using (active or public.is_tenant_member(tenant_id));
drop policy if exists "admins can add products" on public.products;
create policy "tenant managers can add products"
  on public.products for insert to authenticated
  with check (public.is_tenant_member(tenant_id, array['owner', 'admin', 'manager']));
drop policy if exists "admins can edit products" on public.products;
create policy "tenant managers can edit products"
  on public.products for update to authenticated
  using (public.is_tenant_member(tenant_id, array['owner', 'admin', 'manager']))
  with check (public.is_tenant_member(tenant_id, array['owner', 'admin', 'manager']));
drop policy if exists "admins can delete products" on public.products;
create policy "tenant managers can delete products"
  on public.products for delete to authenticated
  using (public.is_tenant_member(tenant_id, array['owner', 'admin', 'manager']));

drop policy if exists "admins can read orders" on public.orders;
create policy "tenant staff can read orders"
  on public.orders for select to authenticated
  using (public.is_tenant_member(tenant_id, array['owner', 'admin', 'manager', 'warehouse', 'accountant', 'courier']));
drop policy if exists "customers can read own orders" on public.orders;
create policy "customers can read own tenant orders"
  on public.orders for select to authenticated
  using (customer_id = auth.uid());

drop policy if exists "users and admins can read profiles" on public.customer_profiles;
create policy "users and tenant staff can read profiles"
  on public.customer_profiles for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_tenant_member(tenant_id, array['owner', 'admin', 'manager', 'accountant'])
  );
drop policy if exists "users can create own profile" on public.customer_profiles;
create policy "tenant staff can create profiles"
  on public.customer_profiles for insert to authenticated
  with check (public.is_tenant_member(tenant_id, array['owner', 'admin', 'manager']));
drop policy if exists "admins can edit profiles" on public.customer_profiles;
create policy "tenant staff can edit profiles"
  on public.customer_profiles for update to authenticated
  using (public.is_tenant_member(tenant_id, array['owner', 'admin', 'manager']))
  with check (public.is_tenant_member(tenant_id, array['owner', 'admin', 'manager']));

drop policy if exists "public can read active wholesale tiers" on public.wholesale_discount_tiers;
drop policy if exists "admins can manage wholesale tiers" on public.wholesale_discount_tiers;
create policy "tenant staff can read wholesale tiers"
  on public.wholesale_discount_tiers for select to authenticated
  using (public.is_tenant_member(tenant_id));
create policy "tenant managers can manage wholesale tiers"
  on public.wholesale_discount_tiers for all to authenticated
  using (public.is_tenant_member(tenant_id, array['owner', 'admin', 'manager']))
  with check (public.is_tenant_member(tenant_id, array['owner', 'admin', 'manager']));

drop policy if exists "admins can manage expenses" on public.expenses;
create policy "tenant accountants can manage expenses"
  on public.expenses for all to authenticated
  using (public.is_tenant_member(tenant_id, array['owner', 'admin', 'accountant']))
  with check (public.is_tenant_member(tenant_id, array['owner', 'admin', 'accountant']));
drop policy if exists "admins can read stock movements" on public.stock_movements;
create policy "tenant staff can read stock movements"
  on public.stock_movements for select to authenticated
  using (public.is_tenant_member(tenant_id, array['owner', 'admin', 'manager', 'warehouse', 'accountant']));

drop policy if exists "tenant members can read tenant" on public.tenants;
create policy "tenant members can read tenant"
  on public.tenants for select to authenticated
  using (public.is_tenant_member(id));
drop policy if exists "tenant owners can update tenant" on public.tenants;
create policy "tenant owners can update tenant"
  on public.tenants for update to authenticated
  using (public.is_tenant_member(id, array['owner']))
  with check (public.is_tenant_member(id, array['owner']));
drop policy if exists "members can read own tenant memberships" on public.tenant_members;
create policy "members can read own tenant memberships"
  on public.tenant_members for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_tenant_member(tenant_id, array['owner', 'admin'])
  );
drop policy if exists "owners can manage tenant memberships" on public.tenant_members;
create policy "owners can manage tenant memberships"
  on public.tenant_members for all to authenticated
  using (public.is_tenant_member(tenant_id, array['owner', 'admin']))
  with check (public.is_tenant_member(tenant_id, array['owner', 'admin']));
grant select on public.tenants to authenticated;
grant select, insert, update, delete on public.tenant_members to authenticated;

create or replace function public.get_public_products(p_tenant_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    jsonb_agg(jsonb_build_object(
      'id', product.id,
      'name', product.name,
      'category', product.category,
      'description', product.description,
      'image_url', product.image_url,
      'price_per_kg', product.price_per_kg,
      'price_per_bundle', product.price_per_bundle,
      'price_per_piece', product.price_per_piece,
      'wholesale_price_per_kg', product.wholesale_price_per_kg,
      'wholesale_price_per_bundle', product.wholesale_price_per_bundle,
      'wholesale_price_per_piece', product.wholesale_price_per_piece,
      'active', product.active
    ) order by product.created_at desc),
    '[]'::jsonb
  )
  from public.products as product
  join public.tenants as tenant on tenant.id = product.tenant_id
  where product.tenant_id = p_tenant_id
    and product.active
    and tenant.status in ('trial', 'active');
$$;

revoke all on function public.get_public_products(uuid) from public;
grant execute on function public.get_public_products(uuid) to anon, authenticated;

drop policy if exists "public can read active products" on public.products;
drop policy if exists "tenant members can read products" on public.products;
create policy "tenant members can read products"
  on public.products for select to authenticated
  using (public.is_tenant_member(tenant_id));

drop policy if exists "admins can upload product images" on storage.objects;
drop policy if exists "admins can update product images" on storage.objects;
drop policy if exists "admins can delete product images" on storage.objects;
drop policy if exists "tenant members can upload product images" on storage.objects;
create policy "tenant members can upload product images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'product-images'
    and exists (
      select 1
      from public.tenant_members as member
      where member.user_id = auth.uid()
        and member.tenant_id::text = (storage.foldername(name))[1]
        and member.role in ('owner', 'admin', 'manager')
    )
  );
drop policy if exists "tenant members can update product images" on storage.objects;
create policy "tenant members can update product images"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'product-images'
    and exists (
      select 1
      from public.tenant_members as member
      where member.user_id = auth.uid()
        and member.tenant_id::text = (storage.foldername(name))[1]
        and member.role in ('owner', 'admin', 'manager')
    )
  )
  with check (
    bucket_id = 'product-images'
    and exists (
      select 1
      from public.tenant_members as member
      where member.user_id = auth.uid()
        and member.tenant_id::text = (storage.foldername(name))[1]
        and member.role in ('owner', 'admin', 'manager')
    )
  );
drop policy if exists "tenant members can delete product images" on storage.objects;
create policy "tenant members can delete product images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'product-images'
    and exists (
      select 1
      from public.tenant_members as member
      where member.user_id = auth.uid()
        and member.tenant_id::text = (storage.foldername(name))[1]
        and member.role in ('owner', 'admin', 'manager')
    )
  );

do $$
declare
  table_name text;
  allowed_roles text[];
begin
  foreach table_name in array array[
    'branches', 'branch_inventory', 'suppliers', 'purchases', 'purchase_items',
    'cash_transactions', 'couriers', 'courier_events', 'promotions',
    'promotion_redemptions', 'loyalty_accounts', 'loyalty_transactions',
    'order_returns', 'order_return_items', 'marketing_campaigns', 'audit_log'
  ]
  loop
    allowed_roles := case
      when table_name in ('branch_inventory', 'purchase_items', 'order_return_items')
        then array['owner', 'admin', 'manager', 'warehouse']
      when table_name in ('cash_transactions', 'purchases', 'suppliers')
        then array['owner', 'admin', 'manager', 'accountant']
      when table_name in ('couriers', 'courier_events')
        then array['owner', 'admin', 'manager', 'courier']
      when table_name in ('audit_log')
        then array['owner', 'admin']
      else array['owner', 'admin', 'manager']
    end;
    execute format('drop policy if exists %I on public.%I', 'admins manage ' || table_name, table_name);
    execute format('drop policy if exists %I on public.%I', 'tenant members manage ' || table_name, table_name);
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.is_tenant_member(tenant_id, %L::text[])) with check (public.is_tenant_member(tenant_id, %L::text[]))',
      'tenant members manage ' || table_name,
      table_name,
      allowed_roles,
      allowed_roles
    );
  end loop;
end;
$$;

revoke all on function public.get_public_wholesale_tiers(uuid) from public;
grant execute on function public.get_public_wholesale_tiers(uuid) to anon, authenticated;
