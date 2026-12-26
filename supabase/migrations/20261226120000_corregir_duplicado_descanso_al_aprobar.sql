-- Auditoría de QA del 2026-12-26: registrar_descanso_al_aprobar() (dispara
-- al aprobar una solicitud de VACACIONES) descuenta el saldo de inmediato,
-- pero nunca guardaba `solicitud_id` en el movimiento que crea. La tarea
-- programada diaria generar_descanso_vacaciones() usa justo esa columna
-- para no volver a descontar una vacación ya procesada
-- (`not exists (... where solicitud_id = s.id)`); como siempre estaba en
-- NULL, esa verificación nunca encontraba el movimiento ya creado y, el
-- primer día en que la fecha_fin de una vacación aprobada quedaba en el
-- pasado, la tarea diaria volvía a descontarla -- doble descuento del saldo
-- real de cualquier colaborador.
--
-- Reproducido y confirmado en un entorno de prueba aislado (nunca en
-- producción): aprobar una vacación de 3 días descontaba -3 de inmediato y
-- la tarea diaria, al correr, descontaba otros -3 por la misma solicitud.
--
-- Se confirmó por separado (solo lectura, sin modificar nada) que ningún
-- colaborador real ha sido afectado todavía: la tarea diaria nunca ha
-- insertado un movimiento en producción hasta ahora (ninguna vacación
-- individual aprobada había llegado a su fecha_fin). No hace falta
-- corregir saldos históricos, solo cerrar el hueco antes de que ocurra.
--
-- El índice único ya existente sobre movimientos_vacaciones.solicitud_id
-- (migración 20261220200000) queda como red de seguridad adicional una vez
-- que esta columna se llena correctamente aquí.

create or replace function public.registrar_descanso_al_aprobar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.tipo = 'VACACIONES' and new.estado = 'APROBADA' and old.estado is distinct from 'APROBADA' then
    insert into public.movimientos_vacaciones (colaborador_id, tipo, cantidad, fecha, descripcion, creado_por, solicitud_id)
    values (
      new.colaborador_id,
      'DESCANSO',
      -new.dias_solicitados,
      new.fecha_inicio,
      'Solicitud aprobada: ' || new.fecha_inicio || ' a ' || new.fecha_fin,
      coalesce(auth.uid(), new.colaborador_id),
      new.id
    );
  end if;
  return new;
end;
$$;
