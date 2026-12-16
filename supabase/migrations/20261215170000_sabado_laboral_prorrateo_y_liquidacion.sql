-- Resultado de la auditoría del módulo de vacaciones (sesión con el dueño del
-- sistema). Todo esto aplica desde 2027 en adelante: el saldo con el que cada
-- colaborador cierra 2026 se deja tal cual, sin reconstrucción retroactiva
-- (así lo decidió el dueño del sistema explícitamente).
--
-- 1) Conserjería, Mantenimiento y Seguridad trabajan lunes-sábado (confirmado
--    directamente). dias_habiles() excluía sábado para TODOS por igual, lo
--    que le "regalaba" un día no descontado a quienes sí lo trabajan.
-- 2) Se agregan fecha_ingreso y fecha_cese a colaboradores -- no existía
--    ningún campo de fecha de contratación/cese en todo el sistema. Quedan
--    vacíos para el personal activo actual; se llenan solo para altas y
--    bajas de aquí en adelante.
-- 3) generar_devengo_mensual() prorratea el mes de ingreso cuando
--    fecha_ingreso cae dentro del mes que se está procesando.
-- 4) Liquidación al cese: calcular_liquidacion_sugerida() calcula sin guardar
--    nada (días trabajados del mes incompleto + saldo actual); solo
--    aplicar_liquidacion() inserta el movimiento y marca inactivo al
--    colaborador. RRHH ve el número primero y decide -- nada se aplica solo.

-- =========================================================================
-- 1) Sábado laboral por área
-- =========================================================================

alter table public.areas
  add column incluye_sabado boolean not null default false;

update public.areas
  set incluye_sabado = true
  where nombre in ('Conserjería', 'Mantenimiento', 'Mantenimiento y Conserjería', 'Seguridad');

create or replace function public.dias_habiles_colaborador(p_colaborador_id uuid, p_inicio date, p_fin date)
returns numeric
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_incluye_sabado boolean;
  v_dias numeric := 0;
  v_fecha date := p_inicio;
begin
  select coalesce(a.incluye_sabado, false) into v_incluye_sabado
  from public.colaboradores c
  join public.areas a on a.id = c.area_id
  where c.id = p_colaborador_id;

  v_incluye_sabado := coalesce(v_incluye_sabado, false);

  while v_fecha <= p_fin loop
    if extract(dow from v_fecha) <> 0 -- domingo nunca es laboral
       and (v_incluye_sabado or extract(dow from v_fecha) <> 6) -- sábado, solo si el área lo trabaja
       and not exists (select 1 from public.feriados where fecha = v_fecha) then
      v_dias := v_dias + 1;
    end if;
    v_fecha := v_fecha + 1;
  end loop;

  return v_dias;
end;
$$;

revoke all on function public.dias_habiles_colaborador(uuid, date, date) from public;
grant execute on function public.dias_habiles_colaborador(uuid, date, date) to authenticated;

-- dias_habiles(inicio, fin) de dos argumentos se deja intacta (no se sabe qué
-- más podría depender de ella fuera de este módulo); calcular_dias_solicitud
-- pasa a usar la versión consciente del área.
create or replace function public.calcular_dias_solicitud()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if new.tipo = 'VACACIONES' then
    new.dias_solicitados := public.dias_habiles_colaborador(new.colaborador_id, new.fecha_inicio, new.fecha_fin);
  end if;
  return new;
end;
$$;

-- =========================================================================
-- 2) Fecha de ingreso / cese
-- =========================================================================

alter table public.colaboradores
  add column fecha_ingreso date null,
  add column fecha_cese date null;

-- =========================================================================
-- 3) Devengo mensual: prorratea el mes de ingreso
-- =========================================================================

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
      when c.fecha_ingreso is not null and c.fecha_ingreso > mes_objetivo then
        concat(
          'Devengo de ', to_char(mes_objetivo, 'TMMonth YYYY'),
          ' (prorrateado desde el ', to_char(c.fecha_ingreso, 'DD/MM/YYYY'), ')',
          case when d.dias_subsidio > 0 then
            concat(', ', d.dias_subsidio, ' día(s) de subsidio descontado(s), -', round((d.devengo_base / 30) * d.dias_subsidio, 2))
          else '' end
        )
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
      (tp.dias_por_anio / 12.0)
        * (fin_mes - greatest(mes_objetivo, coalesce(c.fecha_ingreso, mes_objetivo)) + 1)
        / (fin_mes - mes_objetivo + 1) as devengo_base,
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
    and (c.fecha_ingreso is null or c.fecha_ingreso <= fin_mes)
    and not exists (
      select 1 from public.movimientos_vacaciones m
      where m.colaborador_id = c.id
        and m.tipo = 'DEVENGO'
        and date_trunc('month', m.fecha) = mes_objetivo
    );
end;
$function$;

-- =========================================================================
-- 4) Liquidación al cese
-- =========================================================================

alter table public.movimientos_vacaciones
  drop constraint movimientos_vacaciones_tipo_check;

alter table public.movimientos_vacaciones
  add constraint movimientos_vacaciones_tipo_check
  check (tipo = any (array['DEVENGO', 'DESCANSO', 'AJUSTE', 'ANULACION', 'CAMBIO_TIPO', 'PERMISO', 'LIQUIDACION']));

create or replace function public.calcular_liquidacion_sugerida(p_colaborador_id uuid, p_fecha_cese date)
returns table(
  dias_trabajados_mes_final numeric,
  dias_en_mes_final numeric,
  devengo_prorrateado numeric,
  saldo_actual numeric,
  saldo_final_sugerido numeric
)
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_dias_por_anio numeric;
  v_mes_cese date := date_trunc('month', p_fecha_cese)::date;
  v_fin_mes date := (date_trunc('month', p_fecha_cese) + interval '1 month' - interval '1 day')::date;
  v_dias_en_mes numeric;
  v_dias_trabajados numeric;
  v_devengo_base numeric;
  v_ya_devengado boolean;
  v_saldo_actual numeric;
begin
  if public.mi_rol() <> 'RRHH' then
    raise exception 'Solo RRHH puede calcular una liquidación.';
  end if;

  select tp.dias_por_anio into v_dias_por_anio
  from public.colaboradores c
  join public.tipos_personal tp on tp.id = c.tipo_personal_id
  where c.id = p_colaborador_id;

  if v_dias_por_anio is null then
    raise exception 'No se encontró el colaborador o su tipo de personal.';
  end if;

  v_dias_en_mes := v_fin_mes - v_mes_cese + 1;
  v_dias_trabajados := p_fecha_cese - v_mes_cese + 1;

  select exists(
    select 1 from public.movimientos_vacaciones
    where colaborador_id = p_colaborador_id
      and tipo in ('DEVENGO', 'LIQUIDACION')
      and date_trunc('month', fecha) = v_mes_cese
  ) into v_ya_devengado;

  if v_ya_devengado then
    v_devengo_base := 0;
  else
    v_devengo_base := round((v_dias_por_anio / 12.0) * (v_dias_trabajados / v_dias_en_mes), 2);
  end if;

  select coalesce(saldo_actual, 0) into v_saldo_actual
  from public.saldo_vacaciones where colaborador_id = p_colaborador_id;
  v_saldo_actual := coalesce(v_saldo_actual, 0);

  return query select v_dias_trabajados, v_dias_en_mes, v_devengo_base, v_saldo_actual, v_saldo_actual + v_devengo_base;
end;
$$;

revoke all on function public.calcular_liquidacion_sugerida(uuid, date) from public;
grant execute on function public.calcular_liquidacion_sugerida(uuid, date) to authenticated;

create or replace function public.aplicar_liquidacion(p_colaborador_id uuid, p_fecha_cese date)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_calculo record;
begin
  if public.mi_rol() <> 'RRHH' then
    raise exception 'Solo RRHH puede aplicar una liquidación.';
  end if;

  if exists (select 1 from public.colaboradores where id = p_colaborador_id and activo = false) then
    raise exception 'Este colaborador ya está inactivo.';
  end if;

  select * into v_calculo from public.calcular_liquidacion_sugerida(p_colaborador_id, p_fecha_cese);

  if v_calculo.devengo_prorrateado > 0 then
    insert into public.movimientos_vacaciones (colaborador_id, tipo, cantidad, fecha, descripcion, creado_por)
    values (
      p_colaborador_id,
      'LIQUIDACION',
      v_calculo.devengo_prorrateado,
      p_fecha_cese,
      concat(
        'Liquidación al cese del ', to_char(p_fecha_cese, 'DD/MM/YYYY'),
        ' (', v_calculo.dias_trabajados_mes_final, ' de ', v_calculo.dias_en_mes_final, ' días del mes)'
      ),
      auth.uid()
    );
  end if;

  update public.colaboradores set fecha_cese = p_fecha_cese, activo = false where id = p_colaborador_id;
end;
$$;

revoke all on function public.aplicar_liquidacion(uuid, date) from public;
grant execute on function public.aplicar_liquidacion(uuid, date) to authenticated;
