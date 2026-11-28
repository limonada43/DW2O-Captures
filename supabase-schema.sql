-- Esquema para DW2O Captures (Supabase)
-- Ejecutar en el SQL Editor de Supabase

-- Items de captura (juguetes)
create table if not exists public.items_captura (
  clase text primary key,
  valor integer not null check (valor > 0),
  nombre text
);

-- Entradas de Digimon por nivel
create table if not exists public.digimon_entries (
  id uuid primary key default gen_random_uuid(),
  nivel integer not null check (nivel >= 1),
  nombre text not null,
  felicidad_por_corazon integer not null check (felicidad_por_corazon > 0),
  felicidad_total integer generated always as (felicidad_por_corazon * 3) stored,
  nivel_maximo integer,
  sprite_url text,
  notas text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Perfiles de usuario (para marcar admin)
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  is_admin boolean default false
);

-- Trigger para updated_at
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_digimon_updated on public.digimon_entries;
create trigger trg_digimon_updated
before update on public.digimon_entries
for each row execute function public.set_updated_at();

-- Permisos para los roles de Supabase (necesario si las tablas se crean por SQL)
grant usage on schema public to anon, authenticated;
grant select on public.items_captura to anon, authenticated;
grant select on public.digimon_entries to anon, authenticated;
grant insert, update, delete on public.items_captura to authenticated;
grant insert, update, delete on public.digimon_entries to authenticated;
grant select on public.profiles to authenticated;

-- RLS
alter table public.items_captura enable row level security;
alter table public.digimon_entries enable row level security;
alter table public.profiles enable row level security;

-- Lectura publica
create policy "items_read_all" on public.items_captura for select using (true);
create policy "digimon_read_all" on public.digimon_entries for select using (true);
create policy "profiles_read_own" on public.profiles for select using (auth.uid() = user_id);

-- Escritura solo admin
create policy "items_write_admin" on public.items_captura for all
  using (exists (select 1 from public.profiles p where p.user_id = auth.uid() and p.is_admin))
  with check (exists (select 1 from public.profiles p where p.user_id = auth.uid() and p.is_admin));

create policy "digimon_write_admin" on public.digimon_entries for all
  using (exists (select 1 from public.profiles p where p.user_id = auth.uid() and p.is_admin))
  with check (exists (select 1 from public.profiles p where p.user_id = auth.uid() and p.is_admin));

-- Marcar admin manualmente despues de crear el usuario:
-- insert into public.profiles (user_id, is_admin) values ('<UUID_DEL_USUARIO>', true)
-- on conflict (user_id) do update set is_admin = true;
