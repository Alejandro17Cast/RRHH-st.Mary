-- Dirección ahora puede ver TODAS las solicitudes de vacaciones/permiso del
-- colegio (no solo las marcadas ESPECIAL), de manera general -- pero solo
-- decide (aprueba/rechaza) las que RRHH le derivó como especiales; sobre el
-- resto únicamente puede marcarlas como "Recibido" (un acuse de enterado,
-- no una decisión). Ese acuse se refleja para todos los involucrados
-- (RRHH, el encargado de área, y el propio colaborador).
--
-- El UPDATE para marcar "Recibido" usa el mismo patrón de función
-- SECURITY DEFINER que `decidir_solicitud_especial` (20261215130000) en vez
-- de una policy de RLS directa, por la misma razón: evitar repetir el
-- comportamiento inconsistente que se observó ahí con policies de UPDATE
-- combinadas en esta tabla.

alter table public.solicitudes
  add column director_recibido boolean not null default false,
  add column director_recibido_en timestamptz;

-- La policy de solo-ESPECIAL (20261215120000) queda redundante: esta nueva
-- ya cubre ese mismo caso (ESPECIAL siempre es VACACIONES o PERMISO) y más.
drop policy if exists "Director ve solicitudes especiales" on public.solicitudes;

-- Dirección ve cualquier solicitud de vacaciones o permiso, de cualquier
-- área y en cualquier estado -- aparte (no en lugar) de lo que ya puede ver
-- por ser encargado de su propia área.
create policy "Director ve todas las solicitudes"
on public.solicitudes
for select
to authenticated
using (
  tipo in ('VACACIONES', 'PERMISO')
  and exists (select 1 from public.colaboradores c where c.id = auth.uid() and c.es_director = true)
);

create or replace function public.marcar_recibido_director(p_solicitud_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.colaboradores where id = auth.uid() and es_director = true
  ) then
    raise exception 'Solo Dirección puede marcar esto como recibido.';
  end if;

  update public.solicitudes
  set director_recibido = true, director_recibido_en = now()
  where id = p_solicitud_id;

  if not found then
    raise exception 'No se encontró la solicitud.';
  end if;
end;
$$;

grant execute on function public.marcar_recibido_director(uuid) to authenticated;
