-- Se pidió que el conteo de días de una solicitud de VACACIONES deje de ser
-- "días hábiles" (que excluía domingos, sábados según el área, y feriados)
-- y pase a ser simplemente el rango de fechas tal cual, inclusivo en ambos
-- extremos: del 18 al 19 son 2 días, del 18 al 18 es 1 día, del 18 al 20 son
-- 3 días -- sin excluir fines de semana ni feriados.
--
-- Esto solo cambia VACACIONES (dias_habiles_colaborador() se deja intacta
-- por si algo más la usa; PERMISO y SUBSIDIO calculan sus días aparte y no
-- se tocan aquí).

create or replace function public.calcular_dias_solicitud()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if new.tipo = 'VACACIONES' then
    new.dias_solicitados := new.fecha_fin - new.fecha_inicio + 1;
  end if;
  return new;
end;
$$;

-- Recalcula con la nueva fórmula las solicitudes del calendario 2027 que se
-- sembraron hace unas horas (migración 20261218000000) con el conteo de
-- días hábiles anterior, para que no queden inconsistentes con cualquier
-- solicitud de vacaciones nueva a partir de ahora. No se tocan solicitudes
-- de años anteriores (ya son hechos pasados, no se reescribe su historial).
update public.solicitudes
set dias_solicitados = fecha_fin - fecha_inicio + 1
where tipo = 'VACACIONES'
  and observaciones like 'Vacaciones programadas por Dirección General, calendario 2027%';
