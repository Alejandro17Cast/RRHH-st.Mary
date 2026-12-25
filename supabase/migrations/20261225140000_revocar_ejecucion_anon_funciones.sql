-- Auditoría de seguridad del 2026-12-25: `supabase db advisors` detectó que
-- casi todas las funciones SECURITY DEFINER del proyecto son ejecutables por
-- el rol `anon` (sin ninguna sesión, con solo la clave pública del bundle).
--
-- Causa raíz: Supabase otorga EXECUTE a `anon` y `authenticated` POR NOMBRE
-- cuando se crea una función nueva -- no a través de PUBLIC. Las migraciones
-- anteriores que intentaron cerrar esto (ej. 20261215170000) solo hicieron
-- `revoke all ... from public`, que nunca tocó esos permisos nombrados.
--
-- Impacto real confirmado: aplicar_liquidacion() y calcular_liquidacion_sugerida()
-- solo se protegen con `if public.mi_rol() <> 'RRHH' then raise exception`.
-- Para un llamador sin sesión, mi_rol() es NULL, y `NULL <> 'RRHH'` es NULL,
-- que en un IF de PL/pgSQL se trata como falso -- el candado no se activa.
-- Cualquiera sin iniciar sesión podía desactivar a cualquier colaborador e
-- insertar un movimiento de LIQUIDACIÓN falso. decidir_solicitud_especial()
-- y marcar_recibido_director() usan `not exists(...)`, que sí bloquea a
-- anon correctamente -- quedaban expuestas pero no eran explotables; se
-- cierran igual, por buena práctica.
--
-- Grupo A: funciones que SÍ necesita invocar un usuario con sesión (RPCs que
-- llama el frontend por .rpc(), y funciones auxiliares que usan las
-- políticas RLS) -- se les quita anon, se confirma authenticated.
--
-- Grupo B: funciones que nadie necesita ejecutar directamente (triggers que
-- Postgres dispara solo, y los dos cron jobs) -- se les quita el acceso
-- directo a todo el mundo; disparar un trigger no requiere EXECUTE sobre su
-- función, y los cron corren como un rol interno aparte.
--
-- No se tocan `rls_auto_enable` ni `dias_habiles` (además de
-- dias_habiles_colaborador, que sí se incluye) por no tener certeza de su
-- origen/uso fuera de este listado -- quedan para revisión manual.

do $$
declare
  nombres text[] := array[
    'mi_rol','es_mi_equipo','es_mi_equipo_por_delegacion','mi_jefe_id',
    'es_docente_academico','es_encargado_de_area','dias_habiles_colaborador',
    'aplicar_liquidacion','calcular_liquidacion_sugerida','decidir_solicitud_especial',
    'deducir_permiso','marcar_recibido_director','obtener_mi_equipo_evaluacion',
    'registrar_respuesta_evaluacion','saldo_de_mi_equipo'
  ];
  r record;
begin
  for r in
    select p.oid, p.proname, pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = any(nombres)
  loop
    execute format('revoke all on function public.%I(%s) from public, anon', r.proname, r.args);
    execute format('grant execute on function public.%I(%s) to authenticated', r.proname, r.args);
  end loop;
end $$;

do $$
declare
  nombres text[] := array[
    'calcular_dias_solicitud','impedir_cancelar_vacacion_institucional',
    'notificar_reconocimiento_aprobado','notificar_resultado_solicitud',
    'registrar_aprobacion_area','registrar_cambio_tipo_personal',
    'registrar_descanso_al_aprobar','registrar_historial_colaborador',
    'revertir_descanso_al_cancelar','sincronizar_bloqueo_colaborador',
    'validar_prefijo_codigo','generar_devengo_mensual','generar_descanso_vacaciones',
    'proteger_campos_sensibles_colaborador','proteger_campos_sensibles_solicitud'
  ];
  r record;
begin
  for r in
    select p.oid, p.proname, pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = any(nombres)
  loop
    execute format('revoke all on function public.%I(%s) from public, anon, authenticated', r.proname, r.args);
  end loop;
end $$;

-- El mismo advisor marcó proteger_campos_sensibles_colaborador y
-- proteger_campos_sensibles_solicitud con "search_path mutable" (ya lo
-- traía la función original de colaboradores desde el 2026-12-11; la de
-- solicitudes, nueva hoy, copió el mismo patrón). Ambas ya califican todo
-- con public.*, así que fijar el search_path no les cambia el comportamiento.
alter function public.proteger_campos_sensibles_colaborador() set search_path = '';
alter function public.proteger_campos_sensibles_solicitud() set search_path = '';
