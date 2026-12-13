create table public.marcaciones (
  id uuid primary key default gen_random_uuid(),
  colaborador_id uuid not null references public.colaboradores(id),
  fecha date not null,
  hora time not null,
  tipo text not null check (tipo in ('ENTRADA', 'SALIDA')),
  origen text not null default 'DISPOSITIVO' check (origen in ('DISPOSITIVO', 'CSV')),
  evento_id_dispositivo text not null unique,
  creado_en timestamptz not null default now()
);

create index marcaciones_colaborador_fecha_idx on public.marcaciones (colaborador_id, fecha);

alter table public.marcaciones enable row level security;
revoke all on public.marcaciones from anon, authenticated;
grant select, insert on public.marcaciones to authenticated;

-- RRHH consulta y carga marcaciones (el insert lo usa tanto el importador de CSV
-- desde el navegador como, a futuro, un cron/edge function con la service role).
create policy "RRHH consulta todas las marcaciones"
on public.marcaciones
for select
to authenticated
using (
  exists (select 1 from public.colaboradores c where c.id = auth.uid() and c.rol = 'RRHH' and c.activo = true)
);

create policy "RRHH carga marcaciones"
on public.marcaciones
for insert
to authenticated
with check (
  exists (select 1 from public.colaboradores c where c.id = auth.uid() and c.rol = 'RRHH' and c.activo = true)
);
