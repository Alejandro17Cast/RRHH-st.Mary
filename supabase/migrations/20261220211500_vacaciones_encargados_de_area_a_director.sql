-- Hueco encontrado al revisar la migración anterior
-- (20261220210000_vacaciones_docentes_academicos_a_director.sql): cuando un
-- encargado de área pide sus propias VACACIONES, es_mi_equipo() nunca
-- aprueba esa primera instancia -- excluye explícitamente al propio
-- colaborador (miembro.id != yo.id) y, aunque no lo excluyera, Dirección
-- está en el área "Dirección", distinta a la del encargado, así que
-- tampoco calificaría por "misma área". Quedan en PENDIENTE hasta que
-- RRHH las resuelve a mano.
--
-- Se agrega, solo para VACACIONES, la misma aprobación de primera
-- instancia que ya tiene Dirección sobre las de los docentes-académicos.
-- A diferencia de esa migración, aquí no hace falta excluir a nadie de
-- ninguna política existente: nadie tenía hoy esta capacidad sobre la
-- propia solicitud de un encargado de área, así que esto es puramente
-- aditivo. Se excluye explícitamente colaborador_id <> auth.uid() (mismo
-- patrón que ya usa la política "RRHH actualiza solicitudes") para que
-- Dirección nunca pueda aprobarse sus propias vacaciones por esta vía --
-- las suyas quedan, como hasta ahora, a resolver por RRHH.

create or replace function public.es_encargado_de_area(p_colaborador_id uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select exists (
    select 1 from public.colaboradores c
    where c.id = p_colaborador_id
      and c.rol = 'ENCARGADO_AREA'
  );
$$;

revoke all on function public.es_encargado_de_area(uuid) from public;
grant execute on function public.es_encargado_de_area(uuid) to authenticated;

create policy "Director aprueba vacaciones de encargados de área"
on public.solicitudes
for update
to authenticated
using (
  tipo = 'VACACIONES'
  and estado = 'PENDIENTE'
  and es_encargado_de_area(colaborador_id)
  and colaborador_id <> auth.uid()
  and exists (select 1 from public.colaboradores c where c.id = auth.uid() and c.es_director = true)
)
with check (
  tipo = 'VACACIONES'
  and estado = any (array['APROBADA_AREA', 'RECHAZADA'])
  and es_encargado_de_area(colaborador_id)
  and colaborador_id <> auth.uid()
  and exists (select 1 from public.colaboradores c where c.id = auth.uid() and c.es_director = true)
);
