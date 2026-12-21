-- Corrige el error encontrado en la auditoría del módulo de vacaciones: el
-- conteo de "días calendario" introducido por la migración
-- 20261218120000_vacaciones_dias_calendario_simple.sql incluye, sin querer,
-- los feriados nacionales que caen DENTRO de un bloque de vacaciones. El
-- propio "Calendario de Vacaciones Colaboradores STM 2027" (aprobado
-- 31/7/2026) resalta esos feriados en verde claro, separado de los días de
-- vacaciones en amarillo, y declara 59 días programados para Personal
-- Académico y 30 para Personal Administrativo -- el sistema había cargado
-- 65 y (con el error de fechas corregido abajo) habría cargado un total
-- distinto a 30 para Administrativo.
--
-- Regla de negocio confirmada contra el PDF: un bloque de vacaciones cuenta
-- TODOS sus días calendario (incluye sábados y domingos: por ejemplo el
-- bloque de marzo de Académico incluye el sábado 27 y domingo 28 como
-- vacación), EXCEPTO los feriados nacionales que caigan dentro del rango,
-- que no se cuentan como vacación (el colegio habría cerrado ese día de
-- todos modos). Esto solo cambia VACACIONES: PERMISO y SUBSIDIO calculan sus
-- días aparte y no se tocan aquí (igual que en la migración anterior).
--
-- También se corrige un error de transcripción de fechas encontrado al
-- comparar contra el PDF: el bloque de diciembre de Personal Administrativo
-- se cargó como 2027-12-20..2027-12-29; el PDF resalta en amarillo
-- 2027-12-22..2027-12-31 (con el 25 de diciembre, Navidad, en verde). La
-- coincidencia casual en el total (9 días con la fórmula vieja) ocultaba
-- que eran los días equivocados -- se corrige la fecha antes de recalcular
-- dias_solicitados, para que el recálculo use el rango correcto.
--
-- Nada de esto toca saldo histórico: todas las fechas afectadas son de 2027
-- (futuro respecto a hoy), así que ninguna de estas solicitudes ha generado
-- todavía su movimiento DESCANSO (eso solo ocurre cuando fecha_fin ya pasó).

-- =========================================================================
-- 1) Fórmula de dias_solicitados para VACACIONES: días calendario del rango,
--    menos los feriados que caigan dentro de ese rango.
-- =========================================================================

create or replace function public.calcular_dias_solicitud()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if new.tipo = 'VACACIONES' then
    new.dias_solicitados := (new.fecha_fin - new.fecha_inicio + 1) - (
      select count(*)
      from public.feriados f
      where f.fecha between new.fecha_inicio and new.fecha_fin
    );
  end if;
  return new;
end;
$$;

-- =========================================================================
-- 2) Corrige el rango de fechas mal transcrito del bloque de diciembre de
--    Personal Administrativo (antes de recalcular días, para que el
--    recálculo de la sección 3 ya parta de las fechas correctas).
-- =========================================================================

update public.solicitudes
set fecha_inicio = date '2027-12-22',
    fecha_fin = date '2027-12-31'
where tipo = 'VACACIONES'
  and fecha_inicio = date '2027-12-20'
  and fecha_fin = date '2027-12-29'
  and observaciones like 'Vacaciones programadas por Dirección General, calendario 2027%';

-- =========================================================================
-- 3) Recalcula con la fórmula nueva (y, para el bloque de diciembre de
--    Administrativo, con la fecha ya corregida) todas las solicitudes del
--    calendario institucional 2027 sembradas por la migración
--    20261218000000_vacaciones_programadas_2027.sql.
-- =========================================================================

update public.solicitudes
set dias_solicitados = (fecha_fin - fecha_inicio + 1) - (
  select count(*)
  from public.feriados f
  where f.fecha between solicitudes.fecha_inicio and solicitudes.fecha_fin
)
where tipo = 'VACACIONES'
  and observaciones like 'Vacaciones programadas por Dirección General, calendario 2027%';
