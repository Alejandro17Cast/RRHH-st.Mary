-- Hueco encontrado al revisar el módulo de vacaciones: cuando una solicitud
-- de tipo VACACIONES pasa a estado APROBADA, nunca se descuenta del saldo.
-- El tipo de movimiento 'DESCANSO' existe en el código (tipado en
-- vacaciones/api.ts, usado en el reporte de ausentismo, listado en la
-- leyenda de VacacionesPage) pero no hay un solo lugar del sistema que
-- inserte uno: el saldo de un colaborador nunca baja aunque tome sus
-- vacaciones. Los permisos sí tienen esto resuelto (deducir_permiso, con un
-- botón manual en Solicitudes), pero vacaciones se quedó sin su equivalente.
--
-- Se automatiza en vez de replicar el botón manual de permisos: a diferencia
-- de un permiso (que RRHH revisa caso a caso), una vacación ya aprobada no
-- necesita una segunda revisión para descontarse, y el pedido explícito fue
-- que el saldo se vaya descontando solo conforme pasan los días.
--
-- generar_descanso_vacaciones() recorre las solicitudes de VACACIONES en
-- estado APROBADA cuyo fecha_fin ya pasó (el periodo ya se disfrutó por
-- completo) y que todavía no tengan su movimiento asociado (se identifica
-- por solicitud_id, igual que deducir_permiso), y registra un DESCANSO por
-- el total de dias_solicitados en fecha_fin. Corre vía pg_cron todos los
-- días a las 07:00 UTC (una hora después del devengo mensual, mismo huso).

alter table public.movimientos_vacaciones
  drop constraint movimientos_vacaciones_tipo_check;

alter table public.movimientos_vacaciones
  add constraint movimientos_vacaciones_tipo_check
  check (tipo = any (array['DEVENGO', 'DESCANSO', 'AJUSTE', 'ANULACION', 'CAMBIO_TIPO', 'PERMISO', 'LIQUIDACION']));

create or replace function public.generar_descanso_vacaciones()
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  insert into public.movimientos_vacaciones (colaborador_id, tipo, cantidad, fecha, descripcion, creado_por, solicitud_id)
  select
    s.colaborador_id,
    'DESCANSO',
    -coalesce(s.dias_solicitados, public.dias_habiles_colaborador(s.colaborador_id, s.fecha_inicio, s.fecha_fin)),
    s.fecha_fin,
    concat(
      'Vacaciones del ', to_char(s.fecha_inicio, 'DD/MM/YYYY'), ' al ', to_char(s.fecha_fin, 'DD/MM/YYYY'),
      ' (', coalesce(s.dias_solicitados, public.dias_habiles_colaborador(s.colaborador_id, s.fecha_inicio, s.fecha_fin)), ' día(s))'
    ),
    s.colaborador_id,
    s.id
  from public.solicitudes s
  where s.tipo = 'VACACIONES'
    and s.estado = 'APROBADA'
    and s.fecha_fin < current_date
    and not exists (
      select 1 from public.movimientos_vacaciones m where m.solicitud_id = s.id
    );
end;
$$;

revoke all on function public.generar_descanso_vacaciones() from public;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'descanso-automatico-vacaciones') then
    perform cron.unschedule('descanso-automatico-vacaciones');
  end if;

  perform cron.schedule(
    'descanso-automatico-vacaciones',
    '0 7 * * *',
    $job$select public.generar_descanso_vacaciones();$job$
  );
end;
$$;
