-- "Mi equipo" solo mostraba a quienes comparten área con quien lo ve (o un
-- área delegada). Eso deja vacío el equipo de Dirección: los encargados de
-- área están repartidos en sus propias áreas (Primaria, Secundaria, etc.),
-- no en el área "Dirección", aunque su responsable inmediato sea el
-- director.
--
-- Se generaliza en vez de poner un caso especial para el director: el
-- equipo de cualquiera pasa a ser "mismo área (o delegada)" UNIDO con
-- "jefe_inmediato_id = quien llama". Para un encargado de área normal esto
-- no cambia nada en la práctica (sus subordinados ya comparten su área); para
-- el director, suma a quien tenga jefe_inmediato_id apuntando a él aunque
-- esté en otra área -- que es exactamente el caso de los encargados de área.

create or replace view public.colaboradores_directorio as
select
  c.id,
  c.nombre,
  a.nombre as area_nombre,
  c.foto_url,
  c.codigo,
  tp.nombre as tipo_personal_nombre,
  c.jefe_inmediato_id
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
  )
  or c.jefe_inmediato_id = auth.uid();
$$;
