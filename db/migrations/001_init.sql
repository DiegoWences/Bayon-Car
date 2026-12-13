-- BayonCar: esquema inicial. El servidor lo aplica solo al arrancar.

create extension if not exists btree_gist;

create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  name text not null check (char_length(name) between 1 and 40),
  color text not null unique check (color in ('azul', 'naranja')),
  password_hash text not null
);

-- Se guarda la huella del token, no el token: leer la base de datos no permite entrar.
create table sessions (
  token_hash text primary key,
  user_id uuid not null references users (id) on delete cascade,
  expires_at timestamptz not null
);

-- Una única fila: el coche.
create table car (
  id int primary key default 1 check (id = 1),
  model text not null default 'Hyundai Bayon',
  plate text,
  vin text,
  itv_date date,
  insurance_date date,
  next_service_date date,
  next_service_km int check (next_service_km >= 0),
  notes text
);
insert into car default values;

create table events (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('averia', 'revision', 'itv', 'otro')),
  title text not null check (char_length(title) between 1 and 120),
  description text,
  happened_on date not null,
  km int check (km >= 0),
  cost numeric(10, 2) check (cost >= 0),
  workshop text,
  status text not null default 'pendiente' check (status in ('pendiente', 'en_taller', 'resuelta')),
  created_by uuid not null references users (id),
  created_at timestamptz not null default now()
);

create table files (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  mime text not null check (mime in ('image/jpeg', 'application/pdf')),
  size int not null,
  category text not null check (category in ('seguro', 'itv', 'permiso', 'factura', 'manual', 'foto', 'otro')),
  expires_on date,
  event_id uuid references events (id) on delete cascade,
  created_by uuid not null references users (id),
  created_at timestamptz not null default now()
);
create index files_event_idx on files (event_id);

-- El contenido va aparte para que listar archivos sea ligero. Al estar en la base
-- de datos, una sola copia de seguridad lo incluye todo.
create table file_data (
  file_id uuid primary key references files (id) on delete cascade,
  data bytea not null
);
alter table file_data alter column data set storage external; -- JPG y PDF ya vienen comprimidos

create table reservations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  all_day boolean not null default true,
  reason text check (char_length(reason) <= 200),
  created_at timestamptz not null default now(),
  constraint reservations_order check (ends_at > starts_at),
  -- Impide dos reservas solapadas aunque se envíen a la vez.
  -- '[)' permite que una empiece justo cuando acaba la otra.
  constraint reservations_no_overlap exclude using gist (tstzrange(starts_at, ends_at, '[)') with &&)
);

create table car_readings (
  id uuid primary key default gen_random_uuid(),
  read_at timestamptz not null default now(),
  km int not null check (km >= 0),
  fuel_level numeric(5, 2),
  range_km int,
  battery_12v numeric(5, 2),
  warnings jsonb,
  source text not null default 'manual' check (source in ('manual', 'bluelink')),
  raw jsonb,
  created_by uuid references users (id)
);
create index car_readings_read_at_idx on car_readings (read_at desc);
create unique index car_readings_bluelink_once on car_readings (read_at) where source = 'bluelink';
