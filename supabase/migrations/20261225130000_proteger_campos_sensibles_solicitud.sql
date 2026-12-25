-- Auditoría de seguridad del 2026-12-25: las políticas RLS de UPDATE sobre
-- `solicitudes` ("Colaborador cancela su propia solicitud", "Encargado de
-- área aprueba primera instancia") solo restringen la fila (colaborador_id /
-- equipo) y el valor final de `estado` -- nunca qué otras columnas vienen en
-- el mismo PATCH, porque RLS no tiene granularidad por columna.
--
-- Esto es explotable: un colaborador con una solicitud de VACACIONES ya
-- APROBADA (con su descuento ya aplicado por registrar_descanso_al_aprobar)
-- puede mandar { estado: "CANCELADA", fecha_fin: "<fecha muy posterior>" }.
-- calcular_dias_solicitud_trigger recalcula dias_solicitados con esa fecha
-- manipulada, y revertir_descanso_al_cancelar le acredita esos días
-- inflados -- más de lo que realmente se le había descontado. Es el mismo
-- patrón de "campos no permitidos" que proteger_campos_sensibles_colaborador
-- ya resuelve para `colaboradores`, aplicado aquí a `solicitudes`.
--
-- Revisé los únicos UPDATE no-RRHH que existen hoy en el código
-- (formulario/api.ts, equipo/api.ts) y ninguno envía más que `estado` y
-- `motivo_rechazo`. `director_recibido`/`director_recibido_en` se dejan
-- aparte porque marcar_recibido_director() (RPC) los cambia legítimamente
-- para quien tenga es_director = true, sin ser necesariamente RRHH.

create or replace function public.proteger_campos_sensibles_solicitud()
returns trigger
language plpgsql
as $$
begin
  if public.mi_rol() <> 'RRHH' then
    if (new.director_recibido is distinct from old.director_recibido
        or new.director_recibido_en is distinct from old.director_recibido_en)
       and not exists (select 1 from public.colaboradores where id = auth.uid() and es_director = true)
    then
      raise exception 'Solo Dirección puede marcar una solicitud como recibida.';
    end if;

    if new.colaborador_id is distinct from old.colaborador_id
       or new.tipo is distinct from old.tipo
       or new.fecha_inicio is distinct from old.fecha_inicio
       or new.fecha_fin is distinct from old.fecha_fin
       or new.dias_solicitados is distinct from old.dias_solicitados
       or new.fecha_permiso is distinct from old.fecha_permiso
       or new.hora_inicio is distinct from old.hora_inicio
       or new.hora_fin is distinct from old.hora_fin
       or new.duracion is distinct from old.duracion
       or new.fecha_regreso is distinct from old.fecha_regreso
       or new.motivo_permiso is distinct from old.motivo_permiso
       or new.motivo_otro is distinct from old.motivo_otro
       or new.observaciones is distinct from old.observaciones
       or new.revisado_por is distinct from old.revisado_por
       or new.fecha_revision is distinct from old.fecha_revision
       or new.comentario_revision is distinct from old.comentario_revision
       or new.creado_en is distinct from old.creado_en
       or new.aprobado_area_por is distinct from old.aprobado_area_por
       or new.fecha_aprobacion_area is distinct from old.fecha_aprobacion_area
       or new.constancia_recibida is distinct from old.constancia_recibida
       or new.email_thread_id is distinct from old.email_thread_id
       or new.email_message_id is distinct from old.email_message_id
       or new.constancia_url is distinct from old.constancia_url
       or new.bloqueada_cancelacion is distinct from old.bloqueada_cancelacion
    then
      raise exception 'Solo puedes cambiar el estado o el motivo de rechazo de una solicitud; el resto de los campos es de solo lectura para tu rol.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists proteger_campos_sensibles_solicitud on public.solicitudes;

create trigger proteger_campos_sensibles_solicitud
before update on public.solicitudes
for each row
execute function public.proteger_campos_sensibles_solicitud();
