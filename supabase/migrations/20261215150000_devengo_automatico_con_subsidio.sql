-- RRHH pedía manualmente, cada mes, en "Ajuste de saldo > Cierre mensual de
-- vacaciones": registrar el devengo de todos los colaboradores activos,
-- descontando proporcionalmente los días de subsidio (reposo médico INSS)
-- aprobados que cayeron dentro de ese mes. Esa pantalla llamaba a
-- calcularCierreMensual/ejecutarCierreMensual (src/features/rrhh/api.ts) y
-- fue retirada de la app en esta misma sesión: se pidió que todo el flujo,
-- subsidio incluido, quedara automático.
--
-- El job de pg_cron "devengo-mensual-vacaciones" (creado desde el dashboard,
-- no hay migración previa que lo documente) ya corría generar_devengo_mensual()
-- el día 1 de cada mes a las 06:00 UTC, pero esa versión no conocía los
-- subsidios: devengaba dias_por_anio/12 a secas. Se reemplaza su cuerpo para
-- portar exactamente la fórmula que usaba la pantalla manual.
--
-- Importante: se cambia el mes que se devenga. La pantalla manual cerraba
-- por defecto el MES ANTERIOR (no el actual) porque al día 1 del mes en
-- curso casi ningún subsidio de ese mes existe todavía en el sistema. Esta
-- función hace lo mismo: sigue disparando el día 1, pero calcula y devenga
-- el mes que acaba de terminar, cuando sus subsidios ya están aprobados y
-- con fecha_fin conocida. El cron (cron.job, jobid 1) no cambia de horario,
-- solo cambia qué mes calcula la función que invoca.
--
-- No se tocan los meses ya devengados por la versión anterior de esta misma
-- función (incluido el devengo de diciembre 2026, registrado el 1 de
-- diciembre sin descuento de subsidio): a esa fecha nadie tenía un subsidio
-- aprobado que se solapara con diciembre, así que no hay saldo que corregir.

create or replace function public.generar_devengo_mensual()
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  mes_objetivo date := date_trunc('month', current_date - interval '1 month')::date;
  fin_mes date := (date_trunc('month', current_date) - interval '1 day')::date;
begin
  insert into public.movimientos_vacaciones (colaborador_id, tipo, cantidad, fecha, descripcion, creado_por)
  select
    c.id,
    'DEVENGO',
    greatest(0, round(d.devengo_base - (d.devengo_base / 30) * d.dias_subsidio, 2)),
    fin_mes,
    case
      when d.dias_subsidio > 0 then
        concat(
          'Devengo de ', to_char(mes_objetivo, 'TMMonth YYYY'),
          ' (', d.dias_subsidio, ' día(s) de subsidio descontado(s), -',
          round((d.devengo_base / 30) * d.dias_subsidio, 2), ')'
        )
      else
        concat('Devengo de ', to_char(mes_objetivo, 'TMMonth YYYY'))
    end,
    c.id
  from public.colaboradores c
  join public.tipos_personal tp on tp.id = c.tipo_personal_id
  cross join lateral (
    select
      tp.dias_por_anio / 12.0 as devengo_base,
      coalesce((
        select sum(least(s.fecha_fin, fin_mes) - greatest(s.fecha_inicio, mes_objetivo) + 1)
        from public.solicitudes s
        where s.colaborador_id = c.id
          and s.tipo = 'SUBSIDIO'
          and s.estado = 'APROBADA'
          and s.fecha_inicio <= fin_mes
          and s.fecha_fin >= mes_objetivo
      ), 0) as dias_subsidio
  ) d
  where c.activo = true
    and not exists (
      select 1 from public.movimientos_vacaciones m
      where m.colaborador_id = c.id
        and m.tipo = 'DEVENGO'
        and date_trunc('month', m.fecha) = mes_objetivo
    );
end;
$function$;
