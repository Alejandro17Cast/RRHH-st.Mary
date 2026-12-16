-- La policy de UPDATE para que Dirección decida una solicitud ESPECIAL
-- (20261215120000) se comportó de forma inconsistente en pruebas en vivo:
-- fallaba con "new row violates row-level security policy" incluso con
-- `using (true) with check (true)`, mientras que la misma sesión simulada
-- sí podía actualizar su propia fila en `colaboradores` sin problema. No se
-- logró aislar la causa exacta (se descartaron: la lógica de la policy, los
-- triggers con SECURITY DEFINER de solicitudes -- bypasean RLS igual para
-- cualquier actor --, y la simulación de auth.uid()/rol).
--
-- En vez de seguir depurando una policy frágil, se usa el mismo patrón que
-- ya tiene éxito en este proyecto para otra transición de estado sensible
-- (`registrar_respuesta_evaluacion`): una función SECURITY DEFINER que
-- valida el permiso explícitamente y hace el UPDATE como dueña de la tabla,
-- sin depender de la combinación de múltiples policies de RLS.

drop policy if exists "Director decide solicitudes especiales" on public.solicitudes;

create or replace function public.decidir_solicitud_especial(
  p_solicitud_id uuid,
  p_aprobada boolean,
  p_motivo_rechazo text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_estado_actual text;
begin
  if not exists (
    select 1 from public.colaboradores where id = auth.uid() and es_director = true
  ) then
    raise exception 'Solo Dirección puede decidir solicitudes especiales.';
  end if;

  select estado into v_estado_actual from public.solicitudes where id = p_solicitud_id;
  if v_estado_actual is null then
    raise exception 'No se encontró la solicitud.';
  end if;
  if v_estado_actual is distinct from 'ESPECIAL' then
    raise exception 'Esta solicitud ya no está en espera de Dirección.';
  end if;

  if p_aprobada then
    update public.solicitudes set estado = 'APROBADA' where id = p_solicitud_id;
  else
    if p_motivo_rechazo is null or btrim(p_motivo_rechazo) = '' then
      raise exception 'El motivo del rechazo no puede estar vacío.';
    end if;
    update public.solicitudes set estado = 'RECHAZADA', motivo_rechazo = btrim(p_motivo_rechazo) where id = p_solicitud_id;
  end if;
end;
$$;

grant execute on function public.decidir_solicitud_especial(uuid, boolean, text) to authenticated;
