-- Se pidió que los permisos también descuenten saldo de vacaciones con la
-- misma fórmula proporcional que el subsidio (devengo_base/30 × días
-- equivalentes), pero a diferencia del subsidio (automático, vía
-- generar_devengo_mensual) esto debe quedar manual: cuando un permiso se
-- aprueba, RRHH debe revisarlo y presionar un botón "Deducir" en la pestaña
-- Solicitudes para que el descuento se registre.
--
-- Los "días equivalentes" de un permiso reutilizan exactamente la misma
-- convención que ya existía en el reporte de ausentismo
-- (src/features/reportes/api.ts: diasEquivalentesPermiso), para no inventar
-- una segunda regla de negocio: día completo = 1, medio día = 0.5, varios
-- días = fecha_regreso menos fecha_permiso (el día de regreso ya es
-- laboral, no se cuenta), horas = 0 (no hay jornada laboral de referencia
-- configurada, así que un permiso por horas no tiene nada que deducir).
--
-- Para saber si un permiso ya fue deducido (y permitir deshacerlo con el
-- mismo mecanismo genérico que ya usa el resto de la app --
-- eliminarMovimientosVacaciones por id) se agrega solicitud_id a
-- movimientos_vacaciones: "ya deducido" es simplemente que exista un
-- movimiento con ese solicitud_id, y "deshacer" es borrar ese movimiento.

alter table public.movimientos_vacaciones
  add column solicitud_id uuid references public.solicitudes(id) on delete set null;

create index movimientos_vacaciones_solicitud_id_idx
  on public.movimientos_vacaciones (solicitud_id)
  where solicitud_id is not null;

alter table public.movimientos_vacaciones
  drop constraint movimientos_vacaciones_tipo_check;

alter table public.movimientos_vacaciones
  add constraint movimientos_vacaciones_tipo_check
  check (tipo = any (array['DEVENGO', 'DESCANSO', 'AJUSTE', 'ANULACION', 'CAMBIO_TIPO', 'PERMISO']));

create or replace function public.deducir_permiso(p_solicitud_id uuid)
returns uuid
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_solicitud public.solicitudes%rowtype;
  v_dias_por_anio numeric;
  v_devengo_base numeric;
  v_dias_equivalentes numeric;
  v_descuento numeric;
  v_movimiento_id uuid;
begin
  if public.mi_rol() <> 'RRHH' then
    raise exception 'Solo RRHH puede deducir un permiso del saldo de vacaciones.';
  end if;

  select * into v_solicitud from public.solicitudes where id = p_solicitud_id;
  if not found then
    raise exception 'No se encontró la solicitud.';
  end if;
  if v_solicitud.tipo is distinct from 'PERMISO' then
    raise exception 'Esta solicitud no es un permiso.';
  end if;
  if v_solicitud.estado is distinct from 'APROBADA' then
    raise exception 'El permiso debe estar aprobado antes de deducirlo.';
  end if;
  if exists (select 1 from public.movimientos_vacaciones where solicitud_id = p_solicitud_id) then
    raise exception 'Este permiso ya fue deducido del saldo.';
  end if;

  v_dias_equivalentes := case v_solicitud.duracion
    when 'DIA_COMPLETO' then 1
    when 'MEDIO_DIA' then 0.5
    when 'VARIOS_DIAS' then greatest(0, coalesce(v_solicitud.fecha_regreso - v_solicitud.fecha_permiso, 0))
    else 0
  end;

  if v_dias_equivalentes <= 0 then
    raise exception 'Este permiso no tiene días equivalentes que deducir.';
  end if;

  select tp.dias_por_anio into v_dias_por_anio
  from public.colaboradores c
  join public.tipos_personal tp on tp.id = c.tipo_personal_id
  where c.id = v_solicitud.colaborador_id;

  v_devengo_base := coalesce(v_dias_por_anio, 0) / 12;
  v_descuento := round((v_devengo_base / 30) * v_dias_equivalentes, 2);

  insert into public.movimientos_vacaciones (colaborador_id, tipo, cantidad, fecha, descripcion, creado_por, solicitud_id)
  values (
    v_solicitud.colaborador_id,
    'PERMISO',
    -v_descuento,
    coalesce(v_solicitud.fecha_permiso, current_date),
    concat(
      'Permiso del ', to_char(v_solicitud.fecha_permiso, 'DD/MM/YYYY'),
      ' (', v_dias_equivalentes, ' día(s) equivalentes, -', v_descuento, ')'
    ),
    auth.uid(),
    p_solicitud_id
  )
  returning id into v_movimiento_id;

  return v_movimiento_id;
end;
$$;

revoke all on function public.deducir_permiso(uuid) from public;
grant execute on function public.deducir_permiso(uuid) to authenticated;
