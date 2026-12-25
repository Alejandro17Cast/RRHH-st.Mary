-- Auditoría de seguridad del 2026-12-25: el trigger
-- proteger_campos_sensibles_colaborador (20261211210625, ampliado en
-- 20261215120000) bloquea rol/activo/area_id/tipo_personal_id/codigo/
-- jefe_inmediato_id/categoria_evaluacion_id/es_director, pero nunca se
-- actualizó cuando se agregaron fecha_ingreso/fecha_cese (20261215170000) ni
-- cubrió correo/nombre/cargo, que tampoco tienen ninguna pantalla legítima
-- de autoedición (MiCuentaPage solo deja cambiar foto_url y la contraseña
-- de Auth).
--
-- Por qué importa cada uno:
-- - correo: notificar-solicitud usa el correo del colaborador para decidir
--   a quién "impersonar" al enviar por Gmail (domain-wide delegation). Si
--   alguien pudiera cambiar su propio correo sin pasar por RRHH, podría
--   hacer que el sistema enviara correos autenticados como la cuenta real
--   de otra persona del dominio (incluida RRHH o Dirección). Este mismo
--   commit corrige además la Edge Function para que deje de confiar en esta
--   columna y use el correo verificado de Supabase Auth -- esto es defensa
--   en profundidad, no la única barrera.
-- - fecha_ingreso: alimenta generar_devengo_mensual() (prorrateo del mes de
--   ingreso). Cambiarla puede alterar cuánto se devenga.
-- - nombre/cargo: no hay flujo legítimo donde un colaborador normal los
--   edite; dejarlos abiertos solo permite que alguien se "renombre" en el
--   directorio o en reportes.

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
       or new.correo is distinct from old.correo
       or new.fecha_ingreso is distinct from old.fecha_ingreso
       or new.fecha_cese is distinct from old.fecha_cese
       or new.nombre is distinct from old.nombre
       or new.cargo is distinct from old.cargo
    then
      raise exception 'Solo RRHH puede modificar rol, estado activo, área, tipo de personal, código, jefe inmediato, categoría de evaluación, la bandera de director, correo, fecha de ingreso/cese, nombre o cargo.';
    end if;
  end if;
  return new;
end;
$$;
