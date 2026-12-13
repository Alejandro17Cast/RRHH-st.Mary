-- Config del módulo de asistencia diaria: a qué "grupo de reporte" pertenece cada
-- colaborador (no es el mismo agrupamiento que `areas`: Transporte y Dirección
-- marcan en el archivo de Administración, Secundaria tiene 3 personas que marcan
-- en Primaria, y Seguridad se reporta separado en 24H/12H) y las excepciones
-- puntuales del instructivo (horario propio, excluidos del reporte, guardias
-- nocturnos con solo salida, marcaje invertido).
create table public.configuracion_asistencia (
  colaborador_id uuid primary key references public.colaboradores(id) on delete cascade,
  grupo_reporte text not null check (
    grupo_reporte in (
      'DIRECCION', 'EDUCACION_INICIAL', 'PRIMARIA', 'SECUNDARIA', 'ADMINISTRACION',
      'TRANSPORTE', 'CONSERJERIA', 'MANTENIMIENTO', 'SEGURIDAD_24H', 'SEGURIDAD_12H'
    )
  ),
  -- ID de persona del equipo Hikvision/iVMS-4200 (no es el `codigo` de RH).
  -- Se llena la primera vez que se confirma el cruce y de ahí en adelante se
  -- reconoce solo, tanto si la marcación llega por CSV como por el dispositivo.
  id_dispositivo text unique,
  hora_entrada_autorizada time,
  excluido_de_reporte boolean not null default false,
  solo_salida_valida boolean not null default false,
  marcaje_invertido boolean not null default false,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

alter table public.configuracion_asistencia enable row level security;
revoke all on public.configuracion_asistencia from anon, authenticated;
grant select, insert, update on public.configuracion_asistencia to authenticated;

create policy "RRHH consulta configuracion de asistencia"
on public.configuracion_asistencia
for select
to authenticated
using (
  exists (select 1 from public.colaboradores c where c.id = auth.uid() and c.rol = 'RRHH' and c.activo = true)
);

create policy "RRHH administra configuracion de asistencia"
on public.configuracion_asistencia
for insert
to authenticated
with check (
  exists (select 1 from public.colaboradores c where c.id = auth.uid() and c.rol = 'RRHH' and c.activo = true)
);

create policy "RRHH actualiza configuracion de asistencia"
on public.configuracion_asistencia
for update
to authenticated
using (
  exists (select 1 from public.colaboradores c where c.id = auth.uid() and c.rol = 'RRHH' and c.activo = true)
);

-- Reemplaza la "matriz de control de permisos" en papel para los códigos (AJ)
-- y (J) del instructivo, que no salen de `solicitudes` porque RH los otorga
-- directo (de palabra o con un soporte que no pasa por una solicitud formal).
create table public.justificaciones_asistencia (
  id uuid primary key default gen_random_uuid(),
  colaborador_id uuid not null references public.colaboradores(id),
  fecha date not null,
  codigo text not null check (codigo in ('AJ', 'J')),
  nota text,
  creado_por uuid references public.colaboradores(id) default auth.uid(),
  creado_en timestamptz not null default now(),
  unique (colaborador_id, fecha)
);

alter table public.justificaciones_asistencia enable row level security;
revoke all on public.justificaciones_asistencia from anon, authenticated;
grant select, insert, update, delete on public.justificaciones_asistencia to authenticated;

create policy "RRHH administra justificaciones de asistencia"
on public.justificaciones_asistencia
for all
to authenticated
using (
  exists (select 1 from public.colaboradores c where c.id = auth.uid() and c.rol = 'RRHH' and c.activo = true)
)
with check (
  exists (select 1 from public.colaboradores c where c.id = auth.uid() and c.rol = 'RRHH' and c.activo = true)
);
