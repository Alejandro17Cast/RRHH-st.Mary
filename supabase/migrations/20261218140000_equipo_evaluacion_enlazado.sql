-- "Mi equipo" (vacaciones) ya se arregló para incluir a quien tenga a uno
-- como responsable inmediato, además de quien comparte área (migración
-- 20261218130000). La pestaña de evaluaciones de "Mi equipo" seguía
-- consultando `colaboradores` directo filtrando SOLO por jefe_inmediato_id,
-- así que alguien que aparece en el equipo general por compartir área podía
-- no aparecer aquí para evaluarlo -- quedaban desenlazados.
--
-- Se resuelve con una función security definer que reproduce exactamente el
-- mismo criterio de "mi equipo" que ya usa saldo_de_mi_equipo() (mismo área
-- o delegada, unido con jefe_inmediato_id = quien llama), para que ambas
-- pantallas muestren siempre al mismo grupo de gente.

create or replace function public.obtener_mi_equipo_evaluacion()
returns table(
  colaborador_id uuid,
  nombre text,
  codigo text,
  categoria_evaluacion_id uuid,
  categoria_nombre text
)
language sql
security definer
set search_path = ''
stable
as $$
  select c.id, c.nombre, c.codigo, c.categoria_evaluacion_id, ce.nombre
  from public.colaboradores c
  left join public.categorias_evaluacion ce on ce.id = c.categoria_evaluacion_id
  where c.activo = true
    and c.id <> auth.uid()
    and (
      c.area_id in (
        select area_id from public.colaboradores where id = auth.uid()
        union
        select area_id from public.delegaciones_aprobacion
        where delegado_id = auth.uid()
          and current_date between fecha_inicio and fecha_fin
      )
      or c.jefe_inmediato_id = auth.uid()
    )
  order by c.nombre;
$$;

revoke all on function public.obtener_mi_equipo_evaluacion() from public;
grant execute on function public.obtener_mi_equipo_evaluacion() to authenticated;
