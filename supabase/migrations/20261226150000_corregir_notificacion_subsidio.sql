-- Hallazgo de la Fase 3 de la simulación de QA (Mes 1): aprobar o rechazar
-- un SUBSIDIO autorregistrado por el propio colaborador fallaba siempre con
-- "null value in column mensaje violates not-null constraint".
--
-- notificar_resultado_solicitud() arma la descripción de la fecha asumiendo
-- que cualquier solicitud que no sea VACACIONES es un PERMISO (usa
-- new.fecha_permiso), pero un SUBSIDIO usa fecha_inicio/fecha_fin igual que
-- VACACIONES -- fecha_permiso es NULL para un subsidio, lo que dejaba
-- v_descripcion_fecha en NULL y, con eso, el mensaje completo en NULL.
--
-- No se detectó en el Bloque 2 de la auditoría porque esa prueba usó el
-- otro camino (RRHH carga el subsidio directo como APROBADA desde
-- crearSolicitudSubsidio en rrhh/api.ts, un INSERT que no dispara este
-- trigger AFTER UPDATE). Se reprodujo de forma 100% consistente durante
-- toda la Fase 3 en el camino real: empleado se autorregistra un subsidio
-- (PENDIENTE) y alguien intenta aprobarlo o rechazarlo después -- quedaron
-- 21 solicitudes acumuladas sin poder decidirse en un año simulado.

create or replace function public.notificar_resultado_solicitud()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_descripcion_fecha text;
begin
  v_descripcion_fecha := case
    when new.tipo in ('VACACIONES', 'SUBSIDIO') then 'del ' || new.fecha_inicio || ' al ' || new.fecha_fin
    else 'del ' || new.fecha_permiso
  end;

  if new.estado = 'APROBADA' and old.estado is distinct from 'APROBADA' then
    insert into public.notificaciones (colaborador_id, tipo, mensaje, referencia_solicitud_id)
    values (new.colaborador_id, 'SOLICITUD_APROBADA', 'Tu solicitud ' || v_descripcion_fecha || ' fue aprobada.', new.id);
  elsif new.estado = 'RECHAZADA' and old.estado is distinct from 'RECHAZADA' then
    insert into public.notificaciones (colaborador_id, tipo, mensaje, referencia_solicitud_id)
    values (new.colaborador_id, 'SOLICITUD_RECHAZADA', 'Tu solicitud ' || v_descripcion_fecha || ' fue rechazada: ' || coalesce(new.motivo_rechazo, ''), new.id);
  end if;
  return new;
end;
$$;
