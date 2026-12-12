-- Encontrado durante esta sesión: la pantalla "Equipo" de un encargado de área
-- consulta `colaboradores` directo filtrando por área — pero la policy de
-- SELECT de esa tabla solo deja ver la fila propia o (si eres RRHH) todas, así
-- que para un encargado real que no es RRHH, su propio equipo sale vacío.
--
-- Se amplía colaboradores_directorio (ya es la vista "segura" para esto) con
-- código y tipo de personal, y se agrega una función para el saldo del
-- equipo — en vez de tocar `saldo_vacaciones` (es una vista GROUP BY cuya
-- fórmula exacta no conozco, y replicarla mal corrompería el saldo mostrado a
-- todos), se envuelve esa misma vista con una función security definer que
-- solo devuelve las filas del área (o áreas delegadas) de quien la llama.

create or replace view public.colaboradores_directorio as
select
  c.id,
  c.nombre,
  a.nombre as area_nombre,
  c.foto_url,
  c.codigo,
  tp.nombre as tipo_personal_nombre
from public.colaboradores c
join public.areas a on a.id = c.area_id
left join public.tipos_personal tp on tp.id = c.tipo_personal_id
where c.activo = true;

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
      and current_date between fecha_inicio and fecha_fin
  );
$$;

revoke all on function public.saldo_de_mi_equipo() from public;
grant execute on function public.saldo_de_mi_equipo() to authenticated;
