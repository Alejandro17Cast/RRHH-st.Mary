-- `current_date` usa la hora universal (UTC) de la base: en Nicaragua (UTC-6)
-- cambia de día a las 6:00 p. m. Por eso un suplente dejaba de ver los saldos
-- del área delegada a esa hora del último día, y empezaba a verlos a esa hora
-- del día anterior al inicio de la delegación.
--
-- Único cambio respecto a 20261211213046: la fecha de "hoy" se calcula con la
-- hora de Managua. No modifica datos, y `create or replace` conserva los
-- permisos ya otorgados a la función.

create or replace function public.saldo_de_mi_equipo()
returns table(colaborador_id uuid, saldo_actual numeric)
language sql
security definer
set search_path = ''
stable
as $$
  select sv.colaborador_id, sv.saldo_actual
  from public.saldo_vacaciones sv
  join public.colaboradores c on c.id = sv.colaborador_id
  where c.area_id in (
    select area_id from public.colaboradores where id = auth.uid()
    union
    select area_id from public.delegaciones_aprobacion
    where delegado_id = auth.uid()
      and (now() at time zone 'America/Managua')::date between fecha_inicio and fecha_fin
  );
$$;
