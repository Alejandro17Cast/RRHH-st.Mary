# Esquema actual (snapshot manual)

Este archivo documenta las tablas y políticas RLS que existen hoy en el proyecto de
Supabase, tal como las exportó el dashboard. Se agrega porque `esquema_actual.sql`
está vacío y ninguna migración versionada documenta el esquema base (tablas creadas
antes de que se empezara a usar `supabase/migrations/`, además de objetos creados
directo desde el dashboard, como el cron `devengo-mensual-vacaciones`).

**No es un dump de `supabase db dump`** (eso produciría SQL ejecutable/diffable).
Es una descripción en Markdown de columnas y políticas, útil para consulta rápida,
pero no reemplaza correr:

```bash
supabase db dump --schema public -f supabase/esquema_actual_dump.sql
```

cuando se quiera el DDL real (CREATE TABLE, vistas, funciones, triggers) para poder
diffearlo contra las migraciones.

## Nota importante para el módulo de vacaciones

`saldo_vacaciones` **no aparece en la lista de tablas** de abajo -- es porque es una
**vista** (confirmado por el comentario en `src/features/colaboradores/api.ts`:
"saldo_vacaciones ya es una vista liviana"), no una tabla con un trigger que la
mantenga sincronizada con `movimientos_vacaciones`. Esto es buena noticia: el saldo
se recalcula en cada consulta directo desde `movimientos_vacaciones`, así que no
hay riesgo de que quede desincronizado por un trigger que falle o se salte un caso.
Sigue pendiente documentar la definición exacta de esa vista y el cron
`devengo-mensual-vacaciones` (ambos viven solo en el dashboard de Supabase, no en
migraciones).

## Tablas

### `areas`

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | `uuid` | PK |
| `nombre` | `text` | Unique |
| `activo` | `bool` | |
| `minimo_personal` | `int4` | Nullable |
| `incluye_sabado` | `bool` | |

### `colaboradores`

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | `uuid` | PK |
| `codigo` | `text` | Unique |
| `nombre` | `text` | |
| `area_id` | `uuid` | |
| `rol` | `text` | |
| `activo` | `bool` | |
| `creado_en` | `timestamptz` | |
| `correo` | `text` | Unique |
| `jefe_inmediato_id` | `uuid` | Nullable |
| `cargo` | `text` | Nullable |
| `tipo_personal_id` | `uuid` | |
| `foto_url` | `text` | Nullable |
| `categoria_evaluacion_id` | `uuid` | Nullable |
| `es_director` | `bool` | |
| `fecha_ingreso` | `date` | Nullable |
| `fecha_cese` | `date` | Nullable |

### `movimientos_vacaciones`

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | `uuid` | PK |
| `colaborador_id` | `uuid` | |
| `tipo` | `text` | |
| `cantidad` | `numeric` | |
| `fecha` | `date` | |
| `descripcion` | `text` | Nullable |
| `creado_por` | `uuid` | |
| `creado_en` | `timestamptz` | |
| `solicitud_id` | `uuid` | Nullable |

### `solicitudes`

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | `uuid` | PK |
| `colaborador_id` | `uuid` | |
| `tipo` | `text` | |
| `fecha_inicio` | `date` | Nullable |
| `fecha_fin` | `date` | Nullable |
| `dias_solicitados` | `numeric` | Nullable |
| `fecha_permiso` | `date` | Nullable |
| `hora_inicio` | `time` | Nullable |
| `hora_fin` | `time` | Nullable |
| `duracion` | `text` | Nullable |
| `fecha_regreso` | `date` | Nullable |
| `motivo_permiso` | `text` | Nullable |
| `motivo_otro` | `text` | Nullable |
| `observaciones` | `text` | Nullable |
| `estado` | `text` | |
| `revisado_por` | `uuid` | Nullable |
| `fecha_revision` | `timestamptz` | Nullable |
| `comentario_revision` | `text` | Nullable |
| `creado_en` | `timestamptz` | |
| `aprobado_area_por` | `uuid` | Nullable |
| `fecha_aprobacion_area` | `timestamptz` | Nullable |
| `motivo_rechazo` | `text` | Nullable |
| `constancia_recibida` | `bool` | |
| `email_thread_id` | `text` | Nullable |
| `email_message_id` | `text` | Nullable |
| `director_recibido` | `bool` | |
| `director_recibido_en` | `timestamptz` | Nullable |
| `constancia_url` | `text` | Nullable |
| `bloqueada_cancelacion` | `bool` | |

### `tipos_personal`

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | `uuid` | PK |
| `nombre` | `text` | Unique |
| `dias_por_anio` | `numeric` | |
| `prefijo_codigo` | `text` | Nullable |
| `activo` | `bool` | |
| `creado_en` | `timestamptz` | |

### `feriados`

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | `uuid` | PK |
| `fecha` | `date` | Unique |
| `nombre` | `text` | |
| `creado_en` | `timestamptz` | |

### `delegaciones_aprobacion`

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | `uuid` | PK |
| `area_id` | `uuid` | |
| `encargado_id` | `uuid` | |
| `delegado_id` | `uuid` | |
| `fecha_inicio` | `date` | |
| `fecha_fin` | `date` | |
| `creado_en` | `timestamptz` | |

### `notificaciones`

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | `uuid` | PK |
| `colaborador_id` | `uuid` | |
| `tipo` | `text` | |
| `mensaje` | `text` | |
| `leida` | `bool` | |
| `creado_en` | `timestamptz` | |
| `referencia_solicitud_id` | `uuid` | Nullable |

### `configuracion_general`

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | `bool` | PK |
| `limite_acumulacion_dias` | `numeric` | Nullable |
| `dias_escalamiento` | `int4` | Nullable |
| `actualizado_en` | `timestamptz` | |

### `notas_internas`

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | `uuid` | PK |
| `colaborador_id` | `uuid` | |
| `nota` | `text` | |
| `creado_por` | `uuid` | |
| `creado_en` | `timestamptz` | |

### `reconocimientos`

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | `uuid` | PK |
| `autor_id` | `uuid` | |
| `destinatario_id` | `uuid` | |
| `mensaje` | `text` | |
| `estado` | `text` | |
| `motivo_rechazo` | `text` | Nullable |
| `revisado_por` | `uuid` | Nullable |
| `fecha_revision` | `timestamptz` | Nullable |
| `creado_en` | `timestamptz` | |
| `color` | `text` | |
| `icono` | `text` | |

### `marcaciones`

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | `uuid` | PK |
| `colaborador_id` | `uuid` | |
| `fecha` | `date` | |
| `hora` | `time` | |
| `tipo` | `text` | |
| `origen` | `text` | |
| `evento_id_dispositivo` | `text` | Unique |
| `creado_en` | `timestamptz` | |

### `configuracion_asistencia`

| Columna | Tipo | Restricciones |
|---|---|---|
| `colaborador_id` | `uuid` | PK |
| `grupo_reporte` | `text` | |
| `id_dispositivo` | `text` | Nullable, Unique |
| `hora_entrada_autorizada` | `time` | Nullable |
| `excluido_de_reporte` | `bool` | |
| `solo_salida_valida` | `bool` | |
| `marcaje_invertido` | `bool` | |
| `activo` | `bool` | |
| `creado_en` | `timestamptz` | |

### `justificaciones_asistencia`

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | `uuid` | PK |
| `colaborador_id` | `uuid` | |
| `fecha` | `date` | |
| `codigo` | `text` | |
| `nota` | `text` | Nullable |
| `creado_por` | `uuid` | Nullable |
| `creado_en` | `timestamptz` | |

### `horarios_area`

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | `uuid` | PK |
| `area_id` | `uuid` | |
| `hora_entrada` | `time` | |
| `hora_salida` | `time` | |
| `vigencia_desde` | `date` | |
| `vigencia_hasta` | `date` | Nullable |
| `creado_por` | `uuid` | Nullable |
| `creado_en` | `timestamptz` | |

### `cierres_area`

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | `uuid` | PK |
| `area_id` | `uuid` | |
| `fecha_inicio` | `date` | |
| `fecha_fin` | `date` | |
| `motivo` | `text` | Nullable |
| `creado_por` | `uuid` | Nullable |
| `creado_en` | `timestamptz` | |

### `historial_colaborador`

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | `uuid` | PK |
| `colaborador_id` | `uuid` | |
| `campo` | `text` | |
| `valor_anterior` | `text` | |
| `valor_nuevo` | `text` | |
| `cambiado_en` | `timestamptz` | |

### `categorias_evaluacion`

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | `uuid` | PK |
| `nombre` | `text` | Unique |
| `activo` | `bool` | |
| `creado_en` | `timestamptz` | |

### `periodos_evaluacion`

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | `uuid` | PK |
| `nombre` | `text` | |
| `fecha_inicio` | `date` | |
| `fecha_fin` | `date` | |
| `activo` | `bool` | |
| `creado_en` | `timestamptz` | |

### `formularios_evaluacion`

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | `uuid` | PK |
| `categoria_evaluacion_id` | `uuid` | Nullable |
| `modo` | `text` | |
| `titulo` | `text` | |
| `introduccion` | `text` | Nullable |
| `escala` | `jsonb` | |
| `activo` | `bool` | |
| `creado_en` | `timestamptz` | |

### `formulario_secciones`

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | `uuid` | PK |
| `formulario_id` | `uuid` | |
| `orden` | `int4` | |
| `nombre` | `text` | |

### `formulario_preguntas`

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | `uuid` | PK |
| `seccion_id` | `uuid` | |
| `orden` | `int4` | |
| `texto` | `text` | |
| `tipo_respuesta` | `text` | |

### `respuestas_evaluacion`

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | `uuid` | PK |
| `periodo_id` | `uuid` | |
| `formulario_id` | `uuid` | |
| `colaborador_evaluado_id` | `uuid` | |
| `colaborador_evaluador_id` | `uuid` | |
| `comentario` | `text` | Nullable |
| `enviado_en` | `timestamptz` | |

### `respuestas_evaluacion_detalle`

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | `uuid` | PK |
| `respuesta_id` | `uuid` | |
| `pregunta_id` | `uuid` | |
| `valor_escala` | `int4` | Nullable |
| `valor_si_no` | `bool` | Nullable |

## Políticas RLS

### `historial_colaborador`

| Política | Comando | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| `RRHH consulta historial de colaborador` | SELECT | authenticated | `mi_rol() = 'RRHH'` | — |

### `categorias_evaluacion`

| Política | Comando | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| `Consultar categorias de evaluacion` | SELECT | authenticated | `true` | — |
| `RRHH administra categorias de evaluacion` | ALL | authenticated | `mi_rol() = 'RRHH'` | `mi_rol() = 'RRHH'` |

### `formularios_evaluacion`

| Política | Comando | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| `Consultar formularios de evaluacion` | SELECT | authenticated | `true` | — |

### `areas`

| Política | Comando | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| `Consultar areas` | SELECT | authenticated | `true` | — |
| `RRHH administra areas` | ALL | authenticated | `mi_rol() = 'RRHH'` | `mi_rol() = 'RRHH'` |

### `tipos_personal`

| Política | Comando | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| `Consultar tipos de personal` | SELECT | authenticated | `true` | — |
| `RRHH administra tipos de personal` | ALL | authenticated | `mi_rol() = 'RRHH'` | `mi_rol() = 'RRHH'` |

### `colaboradores`

| Política | Comando | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| `Actualizar mi propia foto de perfil` | UPDATE | authenticated | `id = auth.uid()` | `id = auth.uid()` |
| `Consultar a mi jefe inmediato` | SELECT | authenticated | `id = mi_jefe_id()` | — |
| `Consultar colaborador propio` | SELECT | authenticated | `id = auth.uid()` | — |
| `Encargado de área consulta a su equipo` | SELECT | authenticated | `es_mi_equipo(id) OR es_mi_equipo_por_delegacion(id)` | — |
| `RRHH actualiza colaboradores` | UPDATE | authenticated | `mi_rol() = 'RRHH'` | `mi_rol() = 'RRHH'` |
| `RRHH consulta todos los colaboradores` | SELECT | authenticated | `mi_rol() = 'RRHH'` | — |
| `RRHH crea colaboradores` | INSERT | authenticated | — | `mi_rol() = 'RRHH'` |

### `feriados`

| Política | Comando | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| `Consultar feriados` | SELECT | authenticated | `true` | — |
| `RRHH administra feriados` | ALL | authenticated | `mi_rol() = 'RRHH'` | `mi_rol() = 'RRHH'` |

### `delegaciones_aprobacion`

| Política | Comando | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| `Consultar delegaciones relevantes` | SELECT | authenticated | `encargado_id = auth.uid() OR delegado_id = auth.uid() OR mi_rol() = 'RRHH'` | — |
| `Encargado de área crea su propia delegación` | INSERT | authenticated | — | `encargado_id = auth.uid() AND mi_rol() = 'ENCARGADO_AREA'` |
| `RRHH administra delegaciones` | ALL | authenticated | `mi_rol() = 'RRHH'` | `mi_rol() = 'RRHH'` |

### `movimientos_vacaciones`

| Política | Comando | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| `Consultar mis movimientos de vacaciones` | SELECT | authenticated | `colaborador_id = auth.uid()` | — |
| `Encargado de área consulta movimientos de su equipo` | SELECT | authenticated | `es_mi_equipo(colaborador_id) OR es_mi_equipo_por_delegacion(colaborador_id)` | — |
| `RRHH consulta todos los movimientos` | SELECT | authenticated | `mi_rol() = 'RRHH'` | — |
| `Solo RRHH elimina movimientos de vacaciones` | DELETE | authenticated | `mi_rol() = 'RRHH'` | — |
| `Solo RRHH registra movimientos de vacaciones` | INSERT | authenticated | — | `mi_rol() = 'RRHH'` |

### `formulario_secciones`

| Política | Comando | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| `Consultar secciones de evaluacion` | SELECT | authenticated | `true` | — |

### `solicitudes`

| Política | Comando | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| `Colaborador cancela su propia solicitud` | UPDATE | authenticated | `colaborador_id = auth.uid() AND estado IN ('PENDIENTE','APROBADA_AREA','APROBADA')` | `colaborador_id = auth.uid() AND estado = 'CANCELADA'` |
| `Colaborador registra su propio subsidio` | INSERT | authenticated | — | `tipo = 'SUBSIDIO' AND colaborador_id = auth.uid() AND estado = 'PENDIENTE'` |
| `Consultar mis solicitudes` | SELECT | authenticated | `colaborador_id = auth.uid()` | — |
| `Crear mi propia solicitud` | INSERT | authenticated | — | `colaborador_id = auth.uid() AND estado = 'PENDIENTE'` |
| `Director ve todas las solicitudes` | SELECT | authenticated | `tipo IN ('VACACIONES','PERMISO') AND EXISTS (colaboradores c WHERE c.id = auth.uid() AND c.es_director)` | — |
| `Encargado de área aprueba primera instancia` | UPDATE | authenticated | `(es_mi_equipo(colaborador_id) OR es_mi_equipo_por_delegacion(colaborador_id)) AND estado = 'PENDIENTE'` | `(es_mi_equipo(colaborador_id) OR es_mi_equipo_por_delegacion(colaborador_id)) AND estado IN ('APROBADA_AREA','RECHAZADA')` |
| `Encargado de área consulta solicitudes de su equipo` | SELECT | authenticated | `es_mi_equipo(colaborador_id) OR es_mi_equipo_por_delegacion(colaborador_id)` | — |
| `RRHH actualiza solicitudes` | UPDATE | authenticated | `mi_rol() = 'RRHH'` | `mi_rol() = 'RRHH' AND colaborador_id <> auth.uid()` |
| `RRHH consulta todas las solicitudes` | SELECT | authenticated | `mi_rol() = 'RRHH'` | — |
| `RRHH registra subsidios` | INSERT | authenticated | — | `tipo = 'SUBSIDIO' AND mi_rol() = 'RRHH'` |
| `Solo RRHH elimina subsidios` | DELETE | authenticated | `tipo = 'SUBSIDIO' AND mi_rol() = 'RRHH'` | — |

### `formulario_preguntas`

| Política | Comando | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| `Consultar preguntas de evaluacion` | SELECT | authenticated | `true` | — |

### `notas_internas`

| Política | Comando | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| `RRHH administra notas internas` | ALL | authenticated | `mi_rol() = 'RRHH'` | `mi_rol() = 'RRHH'` |

### `reconocimientos`

| Política | Comando | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| `Consultar mis reconocimientos enviados` | SELECT | authenticated | `autor_id = auth.uid()` | — |
| `Consultar reconocimientos aprobados` | SELECT | authenticated | `estado = 'APROBADO'` | — |
| `Consultar reconocimientos que recibí` | SELECT | authenticated | `destinatario_id = auth.uid()` | — |
| `Crear mi propio reconocimiento` | INSERT | authenticated | — | `autor_id = auth.uid() AND estado = 'PENDIENTE'` |
| `RRHH aprueba o rechaza reconocimientos` | UPDATE | authenticated | `mi_rol() = 'RRHH'` | `mi_rol() = 'RRHH'` |
| `RRHH consulta todos los reconocimientos` | SELECT | authenticated | `mi_rol() = 'RRHH'` | — |

### `configuracion_general`

| Política | Comando | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| `Solo RRHH actualiza configuracion` | UPDATE | authenticated | `mi_rol() = 'RRHH'` | `mi_rol() = 'RRHH'` |
| `Solo RRHH consulta configuracion` | SELECT | authenticated | `mi_rol() = 'RRHH'` | — |

### `notificaciones`

| Política | Comando | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| `Consultar mis notificaciones` | SELECT | authenticated | `colaborador_id = auth.uid()` | — |
| `Marcar mis notificaciones como leidas` | UPDATE | authenticated | `colaborador_id = auth.uid()` | `colaborador_id = auth.uid()` |

### `marcaciones`

| Política | Comando | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| `RRHH carga marcaciones` | INSERT | authenticated | — | `EXISTS (colaboradores c WHERE c.id = auth.uid() AND c.rol = 'RRHH' AND c.activo)` |
| `RRHH consulta todas las marcaciones` | SELECT | authenticated | `EXISTS (colaboradores c WHERE c.id = auth.uid() AND c.rol = 'RRHH' AND c.activo)` | — |

### `configuracion_asistencia`

| Política | Comando | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| `RRHH actualiza configuracion de asistencia` | UPDATE | authenticated | `EXISTS (colaboradores c WHERE c.id = auth.uid() AND c.rol = 'RRHH' AND c.activo)` | — |
| `RRHH administra configuracion de asistencia` | INSERT | authenticated | — | `EXISTS (colaboradores c WHERE c.id = auth.uid() AND c.rol = 'RRHH' AND c.activo)` |
| `RRHH consulta configuracion de asistencia` | SELECT | authenticated | `EXISTS (colaboradores c WHERE c.id = auth.uid() AND c.rol = 'RRHH' AND c.activo)` | — |

### `respuestas_evaluacion`

| Política | Comando | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| `Consultar mis respuestas de evaluacion` | SELECT | authenticated | ver condición completa en el dashboard (evaluador, autoevaluación propia, jefe directo, o RRHH) | — |

### `horarios_area`

| Política | Comando | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| `Consultar horarios_area` | SELECT | authenticated | `true` | — |
| `RRHH administra horarios_area` | ALL | authenticated | `mi_rol() = 'RRHH'` | `mi_rol() = 'RRHH'` |

### `cierres_area`

| Política | Comando | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| `Consultar cierres_area` | SELECT | authenticated | `true` | — |
| `RRHH administra cierres_area` | ALL | authenticated | `mi_rol() = 'RRHH'` | `mi_rol() = 'RRHH'` |

### `justificaciones_asistencia`

| Política | Comando | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| `RRHH administra justificaciones de asistencia` | ALL | authenticated | `EXISTS (colaboradores c WHERE c.id = auth.uid() AND c.rol = 'RRHH' AND c.activo)` | `EXISTS (colaboradores c WHERE c.id = auth.uid() AND c.rol = 'RRHH' AND c.activo)` |

### `periodos_evaluacion`

| Política | Comando | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| `Consultar periodos de evaluacion` | SELECT | authenticated | `true` | — |
| `RRHH administra periodos de evaluacion` | ALL | authenticated | `mi_rol() = 'RRHH'` | `mi_rol() = 'RRHH'` |

### `respuestas_evaluacion_detalle`

| Política | Comando | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| `Consultar detalle de mis respuestas de evaluacion` | SELECT | authenticated | ver condición completa en el dashboard (misma lógica que `respuestas_evaluacion`, vía join) | — |
