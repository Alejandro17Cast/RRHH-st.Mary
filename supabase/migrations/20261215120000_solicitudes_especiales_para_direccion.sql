-- "Solicitud especial": RRHH puede derivar una solicitud (vacaciones o
-- permiso) directo a Dirección en vez de resolverla ella misma. Anula
-- cualquier aprobación previa del encargado de área -- queda en espera de
-- la decisión de Dirección, que es definitiva (no vuelve a pasar por RRHH).
--
-- "Dirección" aquí es Wilfredo (ya está en el área "Dirección"), marcado
-- con la bandera `es_director`: sigue siendo Encargado de área de su propio
-- equipo (eso no cambia), pero además puede ver y decidir las solicitudes
-- especiales de cualquier área del colegio.

-- =========================================================================
-- 1) Bandera es_director en colaboradores -- campo sensible, solo RRHH lo
--    cambia (se suma a la protección ya existente).
-- =========================================================================

alter table public.colaboradores
  add column es_director boolean not null default false;

create or replace function public.proteger_campos_sensibles_colaborador()
returns trigger
language plpgsql
as $$
begin
  if public.mi_rol() <> 'RRHH' then
    if new.rol is distinct from old.rol
       or new.activo is distinct from old.activo
       or new.area_id is distinct from old.area_id
       or new.tipo_personal_id is distinct from old.tipo_personal_id
       or new.codigo is distinct from old.codigo
       or new.jefe_inmediato_id is distinct from old.jefe_inmediato_id
       or new.categoria_evaluacion_id is distinct from old.categoria_evaluacion_id
       or new.es_director is distinct from old.es_director
    then
      raise exception 'Solo RRHH puede modificar rol, estado activo, área, tipo de personal, código, jefe inmediato, categoría de evaluación o la bandera de director.';
    end if;
  end if;
  return new;
end;
$$;

update public.colaboradores set es_director = true where id = 'bbd94929-4ddd-4542-bc41-79c093e81073';

-- =========================================================================
-- 2) Nuevo estado 'ESPECIAL' para solicitudes.
-- =========================================================================

alter table public.solicitudes drop constraint solicitudes_estado_check;
alter table public.solicitudes add constraint solicitudes_estado_check
  check (estado in ('PENDIENTE', 'APROBADA_AREA', 'APROBADA', 'RECHAZADA', 'CANCELADA', 'DISFRUTADA', 'ESPECIAL'));

-- =========================================================================
-- 3) RLS adicional (permisiva, no reemplaza lo que ya existía): quien tiene
--    es_director = true puede ver y decidir cualquier solicitud marcada
--    ESPECIAL, sin importar el área de quien la pidió.
-- =========================================================================

create policy "Director ve solicitudes especiales"
on public.solicitudes
for select
to authenticated
using (
  estado = 'ESPECIAL'
  and exists (select 1 from public.colaboradores c where c.id = auth.uid() and c.es_director = true)
);

create policy "Director decide solicitudes especiales"
on public.solicitudes
for update
to authenticated
using (
  estado = 'ESPECIAL'
  and exists (select 1 from public.colaboradores c where c.id = auth.uid() and c.es_director = true)
)
with check (
  estado in ('APROBADA', 'RECHAZADA')
  and exists (select 1 from public.colaboradores c where c.id = auth.uid() and c.es_director = true)
);
