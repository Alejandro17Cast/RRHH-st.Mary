-- Horario estándar por área, versionado por vigencia (nunca se actualiza en el
-- lugar: para cambiar un horario se cierra la fila vigente con vigencia_hasta
-- y se inserta una nueva con vigencia_desde, así la asistencia de fechas
-- pasadas sigue evaluándose contra el horario que estaba vigente ese día).
create table public.horarios_area (
  id uuid primary key default gen_random_uuid(),
  area_id uuid not null references public.areas(id),
  hora_entrada time not null,
  hora_salida time not null,
  vigencia_desde date not null default current_date,
  vigencia_hasta date,
  creado_por uuid references public.colaboradores(id),
  creado_en timestamptz not null default now(),

  check (vigencia_hasta is null or vigencia_hasta >= vigencia_desde)
);

-- A lo sumo un horario "abierto" (sin fecha de cierre) por área a la vez.
create unique index horarios_area_vigente_unico
  on public.horarios_area (area_id)
  where vigencia_hasta is null;

-- Cierre administrativo explícito de un área completa en un rango de fechas
-- (ej. "Primaria no labora del 10 al 20 de enero"). Independiente de las
-- solicitudes de vacaciones individuales: quien de esa área marcó esos días
-- igual queda registrado, pero nadie de esa área cuenta como ausente.
create table public.cierres_area (
  id uuid primary key default gen_random_uuid(),
  area_id uuid not null references public.areas(id),
  fecha_inicio date not null,
  fecha_fin date not null,
  motivo text,
  creado_por uuid references public.colaboradores(id),
  creado_en timestamptz not null default now(),

  check (fecha_fin >= fecha_inicio)
);

alter table public.horarios_area enable row level security;
alter table public.cierres_area enable row level security;

revoke all on public.horarios_area from anon, authenticated;
revoke all on public.cierres_area from anon, authenticated;

grant select on public.horarios_area to authenticated;
grant select on public.cierres_area to authenticated;
grant insert, update, delete on public.horarios_area to authenticated;
grant insert, update, delete on public.cierres_area to authenticated;

-- Cualquier colaborador autenticado puede consultar horarios y cierres.
create policy "Consultar horarios_area"
on public.horarios_area
for select
to authenticated
using (true);

create policy "Consultar cierres_area"
on public.cierres_area
for select
to authenticated
using (true);

-- Solo RRHH define o modifica horarios y cierres de área.
create policy "RRHH administra horarios_area"
on public.horarios_area
for all
to authenticated
using (public.mi_rol() = 'RRHH')
with check (public.mi_rol() = 'RRHH');

create policy "RRHH administra cierres_area"
on public.cierres_area
for all
to authenticated
using (public.mi_rol() = 'RRHH')
with check (public.mi_rol() = 'RRHH');
