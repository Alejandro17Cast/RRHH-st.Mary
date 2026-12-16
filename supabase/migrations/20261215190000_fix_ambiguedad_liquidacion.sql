-- calcular_liquidacion_sugerida() fallaba en vivo con "column reference
-- saldo_actual is ambiguous": el nombre de columna de salida de la función
-- (saldo_actual, parte del returns table) choca con la columna del mismo
-- nombre en la vista saldo_vacaciones -- PL/pgSQL declara las columnas de
-- returns table como variables implícitas del cuerpo de la función. Se
-- corrige calificando la columna de la vista con un alias.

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

  select coalesce(sv.saldo_actual, 0) into v_saldo_actual
  from public.saldo_vacaciones sv where sv.colaborador_id = p_colaborador_id;
  v_saldo_actual := coalesce(v_saldo_actual, 0);

  return query select v_dias_trabajados, v_dias_en_mes, v_devengo_base, v_saldo_actual, v_saldo_actual + v_devengo_base;
end;
$$;
