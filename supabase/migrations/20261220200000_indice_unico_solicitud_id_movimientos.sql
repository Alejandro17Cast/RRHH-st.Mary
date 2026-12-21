-- Encontrado en la auditoría del módulo de vacaciones: deducir_permiso()
-- verifica "¿ya existe un movimiento para esta solicitud?" y, si no, inserta
-- uno -- pero esas dos sentencias no son atómicas entre sí. Si dos llamadas
-- a deducir_permiso para la misma solicitud se ejecutan casi al mismo tiempo
-- (dos personas de RRHH, o un doble clic antes de que la UI deshabilite el
-- botón), ambas pueden pasar el "exists" antes de que cualquiera inserte, y
-- el permiso se descuenta dos veces. El índice que ya existe sobre
-- solicitud_id no es único, así que hoy no hay nada a nivel de base de
-- datos que lo impida.
--
-- Antes de aplicar este índice, confirma que no exista ya un duplicado real
-- (si lo hubiera, el CREATE UNIQUE INDEX fallará en vez de dañar nada, y
-- habría que investigar ese caso primero):
--
--   select solicitud_id, count(*)
--   from movimientos_vacaciones
--   where solicitud_id is not null
--   group by solicitud_id
--   having count(*) > 1;

drop index if exists public.movimientos_vacaciones_solicitud_id_idx;

create unique index if not exists movimientos_vacaciones_solicitud_id_unq
  on public.movimientos_vacaciones (solicitud_id)
  where solicitud_id is not null;

-- deducir_permiso() se redefine para traducir la violación de unicidad (si
-- la segunda llamada concurrente alcanza a insertar) al mismo mensaje de
-- error que ya daba el chequeo manual, en vez de dejar pasar el error crudo
-- de Postgres. El resto de la función no cambia.
create or replace function public.deducir_permiso(p_solicitud_id uuid)
returns uuid
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_solicitud public.solicitudes%rowtype;
  v_dias_por_anio numeric;
  v_devengo_base numeric;
  v_dias_equivalentes numeric;
  v_descuento numeric;
  v_movimiento_id uuid;
begin
  if public.mi_rol() <> 'RRHH' then
    raise exception 'Solo RRHH puede deducir un permiso del saldo de vacaciones.';
  end if;

  select * into v_solicitud from public.solicitudes where id = p_solicitud_id;
  if not found then
    raise exception 'No se encontró la solicitud.';
  end if;
  if v_solicitud.tipo is distinct from 'PERMISO' then
    raise exception 'Esta solicitud no es un permiso.';
  end if;
  if v_solicitud.estado is distinct from 'APROBADA' then
    raise exception 'El permiso debe estar aprobado antes de deducirlo.';
  end if;
  if exists (select 1 from public.movimientos_vacaciones where solicitud_id = p_solicitud_id) then
    raise exception 'Este permiso ya fue deducido del saldo.';
  end if;

  v_dias_equivalentes := case v_solicitud.duracion
    when 'DIA_COMPLETO' then 1
    when 'MEDIO_DIA' then 0.5
    when 'VARIOS_DIAS' then greatest(0, coalesce(v_solicitud.fecha_regreso - v_solicitud.fecha_permiso, 0))
    else 0
  end;

  if v_dias_equivalentes <= 0 then
    raise exception 'Este permiso no tiene días equivalentes que deducir.';
  end if;

  select tp.dias_por_anio into v_dias_por_anio
  from public.colaboradores c
  join public.tipos_personal tp on tp.id = c.tipo_personal_id
  where c.id = v_solicitud.colaborador_id;

  v_devengo_base := coalesce(v_dias_por_anio, 0) / 12;
  v_descuento := round((v_devengo_base / 30) * v_dias_equivalentes, 2);

  begin
    insert into public.movimientos_vacaciones (colaborador_id, tipo, cantidad, fecha, descripcion, creado_por, solicitud_id)
    values (
      v_solicitud.colaborador_id,
      'PERMISO',
      -v_descuento,
      coalesce(v_solicitud.fecha_permiso, current_date),
      concat(
        'Permiso del ', to_char(v_solicitud.fecha_permiso, 'DD/MM/YYYY'),
        ' (', v_dias_equivalentes, ' día(s) equivalentes, -', v_descuento, ')'
      ),
      auth.uid(),
      p_solicitud_id
    )
    returning id into v_movimiento_id;
  exception
    when unique_violation then
      raise exception 'Este permiso ya fue deducido del saldo.';
  end;

  return v_movimiento_id;
end;
$$;

revoke all on function public.deducir_permiso(uuid) from public;
grant execute on function public.deducir_permiso(uuid) to authenticated;
