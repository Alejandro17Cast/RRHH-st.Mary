create table public.areas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique
);

insert into public.areas (nombre) values
  ('Educación Inicial'), ('Primaria'), ('Secundaria'), ('Dirección'),
  ('Admisión'), ('Comunicaciones'), ('Finanzas/Administración'), ('Operaciones'),
  ('Seguridad'), ('Mantenimiento'), ('Jardinería y Conserjería'), ('Transporte'), ('IT');

create table public.colaboradores (
  id uuid primary key references auth.users(id) on delete cascade,
  codigo text not null unique
    check (codigo ~ '^(AC|AD)[0-9]{3,4}$'),
  nombre text not null,
  tipo_personal text not null
    check (tipo_personal in ('ACADEMICO', 'ADMINISTRATIVO')),
  area_id uuid not null references public.areas(id),
  rol text not null default 'PERSONAL'
    check (rol in ('RRHH', 'ENCARGADO_AREA', 'PERSONAL')),
  activo boolean not null default true,
  creado_en timestamptz not null default now(),

  -- El prefijo del código debe coincidir con el tipo de personal (regla confirmada).
  check (
    (codigo like 'AC%' and tipo_personal = 'ACADEMICO')
    or
    (codigo like 'AD%' and tipo_personal = 'ADMINISTRATIVO')
  )
);

alter table public.areas enable row level security;
alter table public.colaboradores enable row level security;

revoke all on public.areas from anon, authenticated;
revoke all on public.colaboradores from anon, authenticated;

grant select on public.areas to authenticated;
grant select on public.colaboradores to authenticated;

-- Cualquier colaborador autenticado puede ver el catálogo de áreas.
create policy "Consultar areas"
on public.areas
for select
to authenticated
using (true);

-- Cada colaborador consulta su propio registro.
create policy "Consultar colaborador propio"
on public.colaboradores
for select
to authenticated
using (id = (select auth.uid()));

-- RRHH consulta a todos.
create policy "RRHH consulta todos los colaboradores"
on public.colaboradores
for select
to authenticated
using (
  exists (
    select 1 from public.colaboradores yo
    where yo.id = (select auth.uid())
      and yo.rol = 'RRHH'
      and yo.activo = true
  )
);