-- Módulo de Evaluaciones de desempeño: autoevaluación, evaluación del
-- encargado al colaborador, y evaluación del responsable inmediato por el
-- colaborador (confidencial, solo para RRHH). Las preguntas se transcriben
-- literal de los formatos en Excel que usaba RRHH en papel/correo; no hay
-- editor de preguntas en la app todavía, solo RRHH administra periodos y la
-- categoría de evaluación de cada colaborador.

-- =========================================================================
-- 1) Catálogos: categorías de evaluación (puesto) y periodos
-- =========================================================================

create table public.categorias_evaluacion (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

alter table public.categorias_evaluacion enable row level security;
revoke all on public.categorias_evaluacion from anon, authenticated;
grant select, insert, update on public.categorias_evaluacion to authenticated;

create policy "Consultar categorias de evaluacion"
on public.categorias_evaluacion
for select
to authenticated
using (true);

create policy "RRHH administra categorias de evaluacion"
on public.categorias_evaluacion
for all
to authenticated
using (public.mi_rol() = 'RRHH')
with check (public.mi_rol() = 'RRHH');

insert into public.categorias_evaluacion (nombre) values
  ('Administrativo'),
  ('Homeroom Teacher'),
  ('Coteacher');

create table public.periodos_evaluacion (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  fecha_inicio date not null,
  fecha_fin date not null,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  check (fecha_fin >= fecha_inicio)
);

alter table public.periodos_evaluacion enable row level security;
revoke all on public.periodos_evaluacion from anon, authenticated;
grant select, insert, update on public.periodos_evaluacion to authenticated;

create policy "Consultar periodos de evaluacion"
on public.periodos_evaluacion
for select
to authenticated
using (true);

create policy "RRHH administra periodos de evaluacion"
on public.periodos_evaluacion
for all
to authenticated
using (public.mi_rol() = 'RRHH')
with check (public.mi_rol() = 'RRHH');

-- =========================================================================
-- 2) Formularios: cabecera + secciones + preguntas. Sin grants de
--    insert/update para `authenticated` -- el contenido se siembra abajo
--    directo en esta migración, no hay UI para editarlo todavía.
-- =========================================================================

create table public.formularios_evaluacion (
  id uuid primary key default gen_random_uuid(),
  categoria_evaluacion_id uuid references public.categorias_evaluacion(id),
  modo text not null check (modo in ('AUTOEVALUACION', 'EVALUACION_ENCARGADO', 'EVALUACION_JEFE')),
  titulo text not null,
  introduccion text,
  escala jsonb not null,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

-- EVALUACION_JEFE es universal (categoria_evaluacion_id nulo); las otras dos
-- modalidades son una por categoría.
create unique index formularios_evaluacion_categoria_modo_idx
  on public.formularios_evaluacion (categoria_evaluacion_id, modo)
  where categoria_evaluacion_id is not null;

create unique index formularios_evaluacion_universal_idx
  on public.formularios_evaluacion (modo)
  where categoria_evaluacion_id is null;

alter table public.formularios_evaluacion enable row level security;
revoke all on public.formularios_evaluacion from anon, authenticated;
grant select on public.formularios_evaluacion to authenticated;

create policy "Consultar formularios de evaluacion"
on public.formularios_evaluacion
for select
to authenticated
using (true);

create table public.formulario_secciones (
  id uuid primary key default gen_random_uuid(),
  formulario_id uuid not null references public.formularios_evaluacion(id) on delete cascade,
  orden int not null,
  nombre text not null
);

alter table public.formulario_secciones enable row level security;
revoke all on public.formulario_secciones from anon, authenticated;
grant select on public.formulario_secciones to authenticated;

create policy "Consultar secciones de evaluacion"
on public.formulario_secciones
for select
to authenticated
using (true);

create table public.formulario_preguntas (
  id uuid primary key default gen_random_uuid(),
  seccion_id uuid not null references public.formulario_secciones(id) on delete cascade,
  orden int not null,
  texto text not null,
  tipo_respuesta text not null default 'ESCALA' check (tipo_respuesta in ('ESCALA', 'SI_NO'))
);

alter table public.formulario_preguntas enable row level security;
revoke all on public.formulario_preguntas from anon, authenticated;
grant select on public.formulario_preguntas to authenticated;

create policy "Consultar preguntas de evaluacion"
on public.formulario_preguntas
for select
to authenticated
using (true);

-- =========================================================================
-- 3) Respuestas: una fila por "quién evaluó a quién, con qué formulario, en
--    qué periodo" + el detalle por pregunta. No tienen policies de insert
--    para `authenticated`: todo pasa por la función
--    `registrar_respuesta_evaluacion` (más abajo), que valida permisos y
--    hace ambos inserts en una sola transacción. Así queda inmutable desde
--    la app -- no hay edición ni borrado de una respuesta ya enviada.
-- =========================================================================

create table public.respuestas_evaluacion (
  id uuid primary key default gen_random_uuid(),
  periodo_id uuid not null references public.periodos_evaluacion(id),
  formulario_id uuid not null references public.formularios_evaluacion(id),
  colaborador_evaluado_id uuid not null references public.colaboradores(id),
  colaborador_evaluador_id uuid not null references public.colaboradores(id),
  comentario text,
  enviado_en timestamptz not null default now(),
  unique (periodo_id, formulario_id, colaborador_evaluado_id, colaborador_evaluador_id)
);

alter table public.respuestas_evaluacion enable row level security;
revoke all on public.respuestas_evaluacion from anon, authenticated;
grant select on public.respuestas_evaluacion to authenticated;

-- Cada quien ve lo que llenó; el evaluado solo ve de vuelta su propia
-- autoevaluación (nunca lo que su jefe o sus colaboradores opinaron de él);
-- RRHH ve todo.
create policy "Consultar mis respuestas de evaluacion"
on public.respuestas_evaluacion
for select
to authenticated
using (
  colaborador_evaluador_id = auth.uid()
  or (
    colaborador_evaluado_id = auth.uid()
    and exists (
      select 1 from public.formularios_evaluacion f
      where f.id = formulario_id and f.modo = 'AUTOEVALUACION'
    )
  )
  or public.mi_rol() = 'RRHH'
);

create table public.respuestas_evaluacion_detalle (
  id uuid primary key default gen_random_uuid(),
  respuesta_id uuid not null references public.respuestas_evaluacion(id) on delete cascade,
  pregunta_id uuid not null references public.formulario_preguntas(id),
  valor_escala int,
  valor_si_no boolean,
  unique (respuesta_id, pregunta_id),
  check (
    (valor_escala is not null and valor_si_no is null)
    or (valor_escala is null and valor_si_no is not null)
  )
);

alter table public.respuestas_evaluacion_detalle enable row level security;
revoke all on public.respuestas_evaluacion_detalle from anon, authenticated;
grant select on public.respuestas_evaluacion_detalle to authenticated;

create policy "Consultar detalle de mis respuestas de evaluacion"
on public.respuestas_evaluacion_detalle
for select
to authenticated
using (
  exists (
    select 1 from public.respuestas_evaluacion r
    where r.id = respuesta_id
      and (
        r.colaborador_evaluador_id = auth.uid()
        or (
          r.colaborador_evaluado_id = auth.uid()
          and exists (
            select 1 from public.formularios_evaluacion f
            where f.id = r.formulario_id and f.modo = 'AUTOEVALUACION'
          )
        )
        or public.mi_rol() = 'RRHH'
      )
  )
);

-- =========================================================================
-- 4) Categoría de evaluación del colaborador (quién usa qué formulario) --
--    campo sensible, se agrega a la protección ya existente.
-- =========================================================================

alter table public.colaboradores
  add column categoria_evaluacion_id uuid references public.categorias_evaluacion(id);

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
    then
      raise exception 'Solo RRHH puede modificar rol, estado activo, área, tipo de personal, código, jefe inmediato o categoría de evaluación.';
    end if;
  end if;
  return new;
end;
$$;

-- =========================================================================
-- 5) Único camino de escritura: valida permisos según el `modo` del
--    formulario y hace el insert de cabecera + detalle en una transacción.
--    - AUTOEVALUACION: solo puedo evaluarme a mí mismo.
--    - EVALUACION_ENCARGADO: solo puedo evaluar a alguien cuyo
--      jefe_inmediato_id sea yo.
--    - EVALUACION_JEFE: solo puedo evaluar a mi propio jefe_inmediato_id.
--    - RRHH puede registrar cualquiera de las tres, como respaldo para
--      quien no tenga jefe inmediato asignado.
-- =========================================================================

create or replace function public.registrar_respuesta_evaluacion(
  p_periodo_id uuid,
  p_formulario_id uuid,
  p_evaluado_id uuid,
  p_comentario text,
  p_respuestas jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_modo text;
  v_autorizado boolean;
  v_respuesta_id uuid;
  v_item jsonb;
begin
  select modo into v_modo from public.formularios_evaluacion where id = p_formulario_id;
  if v_modo is null then
    raise exception 'Formulario de evaluación no encontrado.';
  end if;

  v_autorizado := public.mi_rol() = 'RRHH';

  if not v_autorizado and v_modo = 'AUTOEVALUACION' then
    v_autorizado := p_evaluado_id = auth.uid();
  elsif not v_autorizado and v_modo = 'EVALUACION_ENCARGADO' then
    v_autorizado := exists (
      select 1 from public.colaboradores c
      where c.id = p_evaluado_id and c.jefe_inmediato_id = auth.uid()
    );
  elsif not v_autorizado and v_modo = 'EVALUACION_JEFE' then
    v_autorizado := exists (
      select 1 from public.colaboradores c
      where c.id = auth.uid() and c.jefe_inmediato_id = p_evaluado_id
    );
  end if;

  if not v_autorizado then
    raise exception 'No tienes permiso para registrar esta evaluación.';
  end if;

  insert into public.respuestas_evaluacion
    (periodo_id, formulario_id, colaborador_evaluado_id, colaborador_evaluador_id, comentario)
  values
    (p_periodo_id, p_formulario_id, p_evaluado_id, auth.uid(), nullif(trim(p_comentario), ''))
  returning id into v_respuesta_id;

  for v_item in select jsonb_array_elements(p_respuestas)
  loop
    insert into public.respuestas_evaluacion_detalle (respuesta_id, pregunta_id, valor_escala, valor_si_no)
    values (
      v_respuesta_id,
      (v_item ->> 'preguntaId')::uuid,
      (v_item ->> 'valorEscala')::int,
      (v_item ->> 'valorSiNo')::boolean
    );
  end loop;

  return v_respuesta_id;
end;
$$;

revoke all on function public.registrar_respuesta_evaluacion(uuid, uuid, uuid, text, jsonb) from public;
grant execute on function public.registrar_respuesta_evaluacion(uuid, uuid, uuid, text, jsonb) to authenticated;

-- =========================================================================
-- 6) Contenido de los formularios, transcrito de los formatos en Excel.
-- =========================================================================

-- --- Administrativo · Autoevaluación -------------------------------------
do $$
declare
  v_formulario_id uuid;
  v_seccion_id uuid;
begin
  insert into public.formularios_evaluacion (categoria_evaluacion_id, modo, titulo, introduccion, escala)
  values (
    (select id from public.categorias_evaluacion where nombre = 'Administrativo'),
    'AUTOEVALUACION',
    'Autoevaluación al desempeño laboral',
    'El propósito del presente instrumento es obtener información confidencial del análisis interno sobre el desempeño del colaborador/a durante el período transcurrido del curso escolar. Esta información servirá como referencia sobre las habilidades y oportunidades de mejora del/la evaluado/a, razón por la cual agradecemos la mayor objetividad al momento de realizar su aplicación.',
    '[{"valor":4,"etiqueta":"Excelente (E)"},{"valor":3,"etiqueta":"Muy bueno (MB)"},{"valor":2,"etiqueta":"Bueno (B)"},{"valor":1,"etiqueta":"Deficiente (D)"}]'::jsonb
  )
  returning id into v_formulario_id;

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 1, 'Iniciativa') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Anticipo situaciones nuevas a partir de eventos actuales vinculados en mi área.'),
    (v_seccion_id, 2, 'Emprendo búsqueda de oportunidades nuevas para las situaciones actuales.'),
    (v_seccion_id, 3, 'Propongo y llevo a cabo ideas sobre la solución a algún problema.'),
    (v_seccion_id, 4, 'Muestro tenacidad, no abandono fácilmente un asunto cuando este se complica.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 2, 'Entusiasmo profesional') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Tengo una actitud positiva y optimista hacia mi trabajo.'),
    (v_seccion_id, 2, 'Muestro compromiso y entusiasmo por las actividades que realizo.'),
    (v_seccion_id, 3, 'Me identifico con la misión y visión del colegio y el trabajo que realizo.'),
    (v_seccion_id, 4, 'Pongo todo mi empeño para obtener mayores conocimientos y actualizarme profesionalmente.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 3, 'Trabajo en equipo') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Participo con gusto en las actividades dentro del área y apoyo en las decisiones.'),
    (v_seccion_id, 2, 'Uno esfuerzos para lograr los objetivos del área.'),
    (v_seccion_id, 3, 'Respeto las normas del equipo.'),
    (v_seccion_id, 4, 'Solicito opiniones e ideas antes de tomar decisiones o realizar alguna tarea.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 4, 'Orientación al logro') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Actúo frente a situaciones y retos presentados.'),
    (v_seccion_id, 2, 'Aplico mis conocimientos profesionales en el trabajo que realizo.'),
    (v_seccion_id, 3, 'Trato de mejorar mi propio rendimiento.'),
    (v_seccion_id, 4, 'Solicito ayuda, consejo y guía para aprender u obtener ideas que garanticen un mejor desempeño.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 5, 'Comunicación efectiva') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Demuestro precisión, respeto y claridad al momento de expresar pensamientos e ideas.'),
    (v_seccion_id, 2, 'Poseo un vocabulario asertivo al momento de comunicarme.'),
    (v_seccion_id, 3, 'Tengo facilidad de expresión.'),
    (v_seccion_id, 4, 'Aplico la escucha activa.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 6, 'Disciplina y responsabilidad') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Sigo orientaciones y atiendo las responsabilidades que se me asignan.'),
    (v_seccion_id, 2, 'Realizo mi trabajo de forma independiente sin requerir supervisión continua.'),
    (v_seccion_id, 3, 'Pongo en práctica la puntualidad y buena asistencia.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 7, 'Hacia el trabajo') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Cumplo con el trabajo de manera oportuna y precisa.'),
    (v_seccion_id, 2, 'Tengo calidad de trabajo: orden, precisión, presentación, etc.'),
    (v_seccion_id, 3, 'Muestro creatividad en mis actividades.'),
    (v_seccion_id, 4, 'Mantengo dedicación al trabajo.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 8, 'Confianza en sí mismo') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Actúo con independencia y tomo decisiones.'),
    (v_seccion_id, 2, 'Reconozco con objetividad mi potencial, admitiendo mis fortalezas y oportunidades de mejora.'),
    (v_seccion_id, 3, 'Manifiesto seguridad en mis puntos de vista y opiniones.');
end $$;

-- --- Administrativo · Evaluación del encargado ---------------------------
do $$
declare
  v_formulario_id uuid;
  v_seccion_id uuid;
begin
  insert into public.formularios_evaluacion (categoria_evaluacion_id, modo, titulo, introduccion, escala)
  values (
    (select id from public.categorias_evaluacion where nombre = 'Administrativo'),
    'EVALUACION_ENCARGADO',
    'Evaluación de desempeño al personal',
    'El propósito del presente instrumento es obtener información confidencial del desempeño del colaborador/a durante el período transcurrido del curso escolar. Esta información servirá como referencia sobre las habilidades y oportunidades de mejora del/la evaluado/a, razón por la cual agradecemos la mayor objetividad al momento de realizar su aplicación.',
    '[{"valor":4,"etiqueta":"Excelente (E)"},{"valor":3,"etiqueta":"Muy bueno (MB)"},{"valor":2,"etiqueta":"Bueno (B)"},{"valor":1,"etiqueta":"Deficiente (D)"}]'::jsonb
  )
  returning id into v_formulario_id;

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 1, 'Iniciativa') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Prevé situaciones nuevas a partir de eventos actuales vinculados en su área.'),
    (v_seccion_id, 2, 'Emprende búsqueda de oportunidades nuevas para las situaciones actuales.'),
    (v_seccion_id, 3, 'Propone y lleva a cabo ideas sobre la solución a algún problema.'),
    (v_seccion_id, 4, 'Muestra tenacidad, no abandona fácilmente un asunto cuando este se complica.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 2, 'Entusiasmo profesional') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Manifiesta una actitud positiva y optimista hacia su trabajo.'),
    (v_seccion_id, 2, 'Muestra compromiso y entusiasmo por las actividades que realiza.'),
    (v_seccion_id, 3, 'Se identifica con la misión y visión del colegio y el trabajo que realiza.'),
    (v_seccion_id, 4, 'Pone todo su empeño en obtener mayores conocimientos.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 3, 'Trabajo en equipo') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Participa con gusto en las actividades dentro del área y apoya en las decisiones.'),
    (v_seccion_id, 2, 'Une los esfuerzos para lograr los objetivos del área.'),
    (v_seccion_id, 3, 'Respeta las normas del equipo.'),
    (v_seccion_id, 4, 'Solicita opiniones e ideas antes de tomar decisiones o realizar alguna tarea.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 4, 'Orientación al logro') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Actúa frente a situaciones presentadas en el ambiente escolar.'),
    (v_seccion_id, 2, 'Aplica sus conocimientos profesionales en el trabajo que realiza.'),
    (v_seccion_id, 3, 'Trata de mejorar su propio rendimiento.'),
    (v_seccion_id, 4, 'Solicita ayuda, consejo y guía para aprender u obtener ideas que garanticen un mejor desempeño.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 5, 'Comunicación efectiva') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Demuestra precisión, respeto y claridad al momento de expresar pensamientos e ideas.'),
    (v_seccion_id, 2, 'Posee un vocabulario asertivo al momento de comunicarse.'),
    (v_seccion_id, 3, 'Tiene facilidad de expresión.'),
    (v_seccion_id, 4, 'Sabe escuchar.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 6, 'Disciplina y responsabilidad') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Cumple con las órdenes y responsabilidades que se le brindan.'),
    (v_seccion_id, 2, 'No requiere supervisión continua.'),
    (v_seccion_id, 3, 'Pone en práctica la puntualidad y posee buena asistencia.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 7, 'Hacia el trabajo') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Cumple con el trabajo de manera oportuna y precisa.'),
    (v_seccion_id, 2, 'Calidad de trabajo: orden, precisión, presentación, etc.'),
    (v_seccion_id, 3, 'Muestra creatividad en sus actividades.'),
    (v_seccion_id, 4, 'Mantiene su dedicación al trabajo.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 8, 'Confianza en sí mismo') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Actúa con independencia y toma decisiones.'),
    (v_seccion_id, 2, 'Reconoce con objetividad su potencial, admitiendo sus fortalezas y limitaciones.'),
    (v_seccion_id, 3, 'Manifiesta seguridad en sus puntos de vista y opiniones.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 9, 'Recomendación') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto, tipo_respuesta) values
    (v_seccion_id, 1, '¿Recomienda que la persona evaluada continúe con su proceso de contratación y/o contrato laboral?', 'SI_NO');
end $$;

-- --- Coteacher · Autoevaluación -------------------------------------------
do $$
declare
  v_formulario_id uuid;
  v_seccion_id uuid;
begin
  insert into public.formularios_evaluacion (categoria_evaluacion_id, modo, titulo, introduccion, escala)
  values (
    (select id from public.categorias_evaluacion where nombre = 'Coteacher'),
    'AUTOEVALUACION',
    'Autoevaluación al desempeño',
    'Estimados colaboradores, presentamos a ustedes este instrumento de autoevaluación con el propósito de que sirva como herramienta para mejorar los resultados en la práctica docente, identificar las fortalezas y oportunidades de mejora, mejorar la comunicación interna, definir planes de capacitación y crecimiento, y favorecer las relaciones interpersonales. Lea detenidamente cada ítem o afirmación. Responda con honestidad y sinceridad.',
    '[{"valor":4,"etiqueta":"Muy satisfactorio","peso":1},{"valor":3,"etiqueta":"Satisfactorio","peso":0.8},{"valor":2,"etiqueta":"Poco satisfactorio","peso":0.6},{"valor":1,"etiqueta":"No satisfactorio","peso":0.4}]'::jsonb
  )
  returning id into v_formulario_id;

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 1, 'Acompañamiento pedagógico') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Favorezco el desarrollo socioemocional de los niños dentro de la clase.'),
    (v_seccion_id, 2, 'Apoyo al docente en la implementación de las adecuaciones curriculares necesarias.'),
    (v_seccion_id, 3, 'Brindo acompañamiento a los estudiantes que solicitan aclaración o instrucciones secuenciales.'),
    (v_seccion_id, 4, 'Colaboro con el docente en la ejecución de actividades, materiales o evaluaciones cuando corresponde.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 2, 'Instrucción y calidad') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Comparto instrucciones claras a los/as estudiantes.'),
    (v_seccion_id, 2, 'Realizo mi trabajo de acuerdo con los requerimientos, con exactitud y atención.'),
    (v_seccion_id, 3, 'Evalúo periódicamente las estrategias educativas para desarrollar mejores aprendizajes.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 3, 'Ambiente de trabajo') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Relaciones interpersonales: establezco y mantengo comunicación con coordinadores, acompañantes pedagógicos, educadores, personal de servicios generales y administrativos, poniendo en práctica un ambiente de respeto.'),
    (v_seccion_id, 2, 'Pongo en práctica la observación, escucha, cordialidad y empatía con los demás. Me comunico de forma asertiva, manteniendo el respeto hacia los demás.'),
    (v_seccion_id, 3, 'Utilizo el diálogo como herramienta indispensable para la gestión de conflictos.'),
    (v_seccion_id, 4, 'Confidencialidad de la información: manejo la información suministrada por la Dirección, estudiantes y/o padres de familia con el debido sigilo y confidencialidad.'),
    (v_seccion_id, 5, 'Hago uso responsable de las redes sociales, protegiendo la información e identidad de los estudiantes.'),
    (v_seccion_id, 6, 'Responsabilidad: realizo mis funciones y deberes, y entrego informes, valoraciones y reportes en tiempo y forma a mi responsable inmediato.'),
    (v_seccion_id, 7, 'Participo en cursos de formación para mantenerme en educación continua.'),
    (v_seccion_id, 8, 'Colaboro con la cultura de ahorro promovida por el colegio a través del uso responsable de los recursos en las instalaciones.'),
    (v_seccion_id, 9, 'Asisto a mis labores puntualmente.'),
    (v_seccion_id, 10, 'Porto adecuadamente el uniforme establecido.'),
    (v_seccion_id, 11, 'Coopero y trabajo en equipo con mis compañeros en las labores, con el fin de desarrollar un mejor trabajo.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 4, 'Interacción con padres de familia') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Establezco una buena comunicación con los padres de familia.'),
    (v_seccion_id, 2, 'Envío correos, comunicaciones y avisos de manera constante a padres de familia.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 5, 'Formación continua') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Participo en cursos, webinars y talleres para mantenerme actualizado.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 6, 'Inteligencia emocional') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Considero que soy una persona que gestiona adecuadamente sus emociones.'),
    (v_seccion_id, 2, 'Demuestro resiliencia y empatía ante los retos y situaciones adversas.');
end $$;

-- --- Coteacher · Evaluación del encargado ---------------------------------
do $$
declare
  v_formulario_id uuid;
  v_seccion_id uuid;
begin
  insert into public.formularios_evaluacion (categoria_evaluacion_id, modo, titulo, introduccion, escala)
  values (
    (select id from public.categorias_evaluacion where nombre = 'Coteacher'),
    'EVALUACION_ENCARGADO',
    'Evaluación al desempeño',
    'Presentamos a ustedes este instrumento de evaluación con el propósito de que sirva como herramienta para mejorar los resultados en la práctica docente, identificar las fortalezas y oportunidades de mejora, mejorar la comunicación interna, definir planes de capacitación y crecimiento, y favorecer las relaciones interpersonales. Lea detenidamente cada ítem o afirmación.',
    '[{"valor":4,"etiqueta":"Muy satisfactorio","peso":1},{"valor":3,"etiqueta":"Satisfactorio","peso":0.8},{"valor":2,"etiqueta":"Poco satisfactorio","peso":0.6},{"valor":1,"etiqueta":"No satisfactorio","peso":0.4}]'::jsonb
  )
  returning id into v_formulario_id;

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 1, 'Acompañamiento pedagógico') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Favorece el desarrollo socioemocional de los niños dentro de la clase.'),
    (v_seccion_id, 2, 'Apoya al docente en la implementación de las adecuaciones curriculares necesarias.'),
    (v_seccion_id, 3, 'Brinda acompañamiento a los estudiantes que solicitan aclaración o instrucciones secuenciales.'),
    (v_seccion_id, 4, 'Colabora con el docente en la ejecución de actividades, materiales o evaluaciones cuando corresponde.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 2, 'Instrucción y calidad') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Comparte instrucciones claras a los/as estudiantes.'),
    (v_seccion_id, 2, 'Realiza su trabajo de acuerdo con los requerimientos, con exactitud y atención.'),
    (v_seccion_id, 3, 'Evalúa periódicamente las estrategias educativas para desarrollar mejores aprendizajes.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 3, 'Ambiente de trabajo') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Relaciones interpersonales: establece y mantiene comunicación con coordinadores, acompañantes pedagógicos, educadores, personal de servicios generales y administrativos, poniendo en práctica un ambiente de respeto.'),
    (v_seccion_id, 2, 'Pone en práctica la observación, escucha, cordialidad y empatía con los demás. Se comunica de forma asertiva, manteniendo el respeto hacia los demás.'),
    (v_seccion_id, 3, 'Utiliza el diálogo como herramienta indispensable para la gestión de conflictos.'),
    (v_seccion_id, 4, 'Confidencialidad de la información: maneja la información suministrada por la Dirección, estudiantes y/o padres de familia con el debido sigilo y confidencialidad.'),
    (v_seccion_id, 5, 'Hace uso responsable de las redes sociales, protegiendo la información e identidad de los estudiantes.'),
    (v_seccion_id, 6, 'Responsabilidad: realiza sus funciones y deberes, y entrega informes, valoraciones y reportes en tiempo y forma a su responsable inmediato.'),
    (v_seccion_id, 7, 'Participa en cursos de formación para mantenerse en educación continua.'),
    (v_seccion_id, 8, 'Colabora con la cultura de ahorro promovida por el colegio a través del uso responsable de los recursos en las instalaciones.'),
    (v_seccion_id, 9, 'Asiste a sus labores puntualmente.'),
    (v_seccion_id, 10, 'Porta adecuadamente el uniforme establecido.'),
    (v_seccion_id, 11, 'Coopera y trabaja en equipo con sus compañeros en las labores, con el fin de desarrollar un mejor trabajo.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 4, 'Interacción con padres de familia') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Establece una buena comunicación con los padres de familia.'),
    (v_seccion_id, 2, 'Envía correos, comunicaciones y avisos de manera constante a padres de familia.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 5, 'Formación continua') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Participa en cursos, webinars y talleres para mantenerse actualizado.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 6, 'Inteligencia emocional') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Es una persona que gestiona adecuadamente sus emociones.'),
    (v_seccion_id, 2, 'Demuestra resiliencia y empatía ante los retos y situaciones adversas.');
end $$;

-- --- Homeroom Teacher · Autoevaluación -------------------------------------
do $$
declare
  v_formulario_id uuid;
  v_seccion_id uuid;
begin
  insert into public.formularios_evaluacion (categoria_evaluacion_id, modo, titulo, introduccion, escala)
  values (
    (select id from public.categorias_evaluacion where nombre = 'Homeroom Teacher'),
    'AUTOEVALUACION',
    'Autoevaluación al desempeño — Homeroom Teacher',
    'Con el propósito de identificar los aciertos y oportunidades de mejora que hemos de asumir de cara a favorecer un desempeño laboral con mayor y mejor calidad, presentamos a ustedes este instrumento de autoevaluación que pedimos sea respondido detenidamente; permitirá el espacio necesario para hacer una reflexión y valoración personal del trabajo realizado durante este periodo, y pueda ser compartido con su responsable inmediato y el área de Talento Humano.',
    '[{"valor":4,"etiqueta":"Muy satisfactorio","peso":1},{"valor":3,"etiqueta":"Satisfactorio","peso":0.8},{"valor":2,"etiqueta":"Poco satisfactorio","peso":0.6},{"valor":1,"etiqueta":"No satisfactorio","peso":0.4}]'::jsonb
  )
  returning id into v_formulario_id;

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 1, 'Competencias de planificación y organización') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Planifico eficazmente las clases, considerando las adecuaciones curriculares necesarias.'),
    (v_seccion_id, 2, 'Planifico con anticipación de acuerdo con la dosificación de mis unidades.'),
    (v_seccion_id, 3, 'Entrego los planes anuales, mensuales y diarios en tiempo y forma a mi responsable inmediato.'),
    (v_seccion_id, 4, 'Preparo material didáctico con anticipación.'),
    (v_seccion_id, 5, 'Comunico de forma asertiva los propósitos de mi clase.'),
    (v_seccion_id, 6, 'Realizo modificaciones de actividades, materiales o evaluaciones cuando corresponde.'),
    (v_seccion_id, 7, 'Domino el tema que imparto.'),
    (v_seccion_id, 8, 'Establezco los objetivos al inicio de la sesión de clases.'),
    (v_seccion_id, 9, 'Ejecuto las actividades de mi plan de clase, con el fin de desarrollar habilidades en mis estudiantes.'),
    (v_seccion_id, 10, 'Defino y alcanzo eficazmente las metas, áreas de proyectos, los plazos y los recursos requeridos para alcanzar los aprendizajes.'),
    (v_seccion_id, 11, 'Monitoreo el aprendizaje de mis estudiantes acorde con lo establecido en la planificación y adecuación curricular correspondiente.'),
    (v_seccion_id, 12, 'Promuevo la creatividad y la innovación en la práctica docente y en los estudiantes.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 2, 'Competencias socioemocionales') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Demuestro inteligencia emocional en situaciones estresantes.'),
    (v_seccion_id, 2, 'Demuestro resiliencia y empatía ante los retos y situaciones adversas.'),
    (v_seccion_id, 3, 'Promuevo el respeto y la inclusión en las relaciones de los estudiantes.'),
    (v_seccion_id, 4, 'Promuevo el trabajo individual y colaborativo.'),
    (v_seccion_id, 5, 'Promuevo la práctica de empatía en las relaciones entre los estudiantes.'),
    (v_seccion_id, 6, 'Utilizo las herramientas de la resolución pacífica de conflictos entre los estudiantes.'),
    (v_seccion_id, 7, 'Promuevo la autoestima en los estudiantes.'),
    (v_seccion_id, 8, 'Mantengo una comunicación afectiva y efectiva con los niños y niñas.'),
    (v_seccion_id, 9, 'Demuestro control y dominio de grupo.'),
    (v_seccion_id, 10, 'Fomento el orden y la limpieza en el salón de clases.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 3, 'Competencias técnicas: uso de recursos y estrategias') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Comparto instrucciones claras a los/as estudiantes.'),
    (v_seccion_id, 2, 'Modelo las actividades para que los niños y niñas comprendan lo que hay que hacer.'),
    (v_seccion_id, 3, 'Realizo mi trabajo de acuerdo con los requerimientos, con exactitud y atención.'),
    (v_seccion_id, 4, 'Evalúo periódicamente las estrategias educativas para desarrollar mejores aprendizajes.'),
    (v_seccion_id, 5, 'Aplico estrategias y técnicas de enseñanza y aprendizaje: cantos, juegos, adivinanzas, cuentos, rimas, dinámicas, entre otros.'),
    (v_seccion_id, 6, 'Utilizo variedad de técnicas para comprobar el aprendizaje en los niños y niñas.'),
    (v_seccion_id, 7, 'Inicio puntualmente mi clase, haciendo actividades para activar conocimientos previos o repaso la clase anterior.'),
    (v_seccion_id, 8, 'Proporciono ayuda individual, en caso de ser necesario.'),
    (v_seccion_id, 9, 'Llevo registro de la asistencia de mis estudiantes. Mantengo el cuaderno anecdótico/cancionero actualizado.'),
    (v_seccion_id, 10, 'Mantengo decorado el salón de clases con los temas de estudio correspondientes.'),
    (v_seccion_id, 11, 'Arreglo las sillas y mesas de tal manera que todos los estudiantes tengan visibilidad y movilidad.'),
    (v_seccion_id, 12, 'Promuevo el cumplimiento de las reglas de comportamiento en el salón de clases.'),
    (v_seccion_id, 13, 'Mantengo vivos los rincones de aprendizaje con material seleccionado, acorde a los temas de aprendizaje.'),
    (v_seccion_id, 14, 'Manejo y utilizo las TIC para mejorar la comunicación y los aprendizajes en los estudiantes.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 4, 'Ambiente de trabajo') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Relaciones interpersonales: establezco y mantengo comunicación con coordinadores, acompañantes pedagógicos, educadores, personal de servicios generales y administrativos, poniendo en práctica un ambiente de respeto.'),
    (v_seccion_id, 2, 'Pongo en práctica la observación, escucha, cordialidad y empatía con los demás. Me comunico de forma asertiva, manteniendo el respeto hacia los demás.'),
    (v_seccion_id, 3, 'Utilizo el diálogo como herramienta indispensable para la gestión de conflictos.'),
    (v_seccion_id, 4, 'Confidencialidad de la información: manejo la información suministrada por la Dirección, estudiantes y/o padres de familia con el debido sigilo y confidencialidad.'),
    (v_seccion_id, 5, 'Hago uso responsable de las redes sociales, protegiendo la información e identidad de los estudiantes.'),
    (v_seccion_id, 6, 'Responsabilidad: realizo mis funciones y deberes, y entrego informes, valoraciones y reportes en tiempo y forma a mi responsable inmediato.'),
    (v_seccion_id, 7, 'Resguardo y protejo adecuadamente el equipo que me fue asignado para el desempeño de mis funciones.'),
    (v_seccion_id, 8, 'Colaboro con la cultura de ahorro promovida por el colegio a través del uso responsable de los recursos en las instalaciones.'),
    (v_seccion_id, 9, 'Asisto a mis labores puntualmente.'),
    (v_seccion_id, 10, 'Porto adecuadamente el uniforme establecido.'),
    (v_seccion_id, 11, 'Coopero y trabajo en equipo con mis compañeros en las labores, con el fin de desarrollar un mejor trabajo.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 5, 'Interacción con padres de familia') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Establezco una buena comunicación con los padres de familia.'),
    (v_seccion_id, 2, 'Envío correos, comunicaciones y avisos de manera constante a padres de familia.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 6, 'Desarrollo y capacitación') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Recibo retroalimentación de mi actitud con apertura.'),
    (v_seccion_id, 2, 'Tomo en cuenta las recomendaciones de la Coordinación dirigidas al fortalecimiento de mis habilidades como docente.'),
    (v_seccion_id, 3, 'Tomo en cuenta las recomendaciones de la Coordinación de cara al desarrollo de una actitud positiva y proactiva en mis funciones como educador/a.'),
    (v_seccion_id, 4, 'Participo en cursos, webinars y talleres para mantenerme actualizado/a.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 7, 'Identidad institucional') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Me identifico con la misión de la institución.'),
    (v_seccion_id, 2, 'Me identifico con la visión de la institución.'),
    (v_seccion_id, 3, 'Me identifico con los valores institucionales como: alegría, lealtad, justicia, perseverancia, cooperación, respeto, liderazgo, solidaridad, servicio, patriotismo.'),
    (v_seccion_id, 4, 'El servicio educativo que brindo cumple con lo establecido en el manual de convivencia y reglamento interno.');
end $$;

-- --- Homeroom Teacher · Evaluación del encargado ---------------------------
do $$
declare
  v_formulario_id uuid;
  v_seccion_id uuid;
begin
  insert into public.formularios_evaluacion (categoria_evaluacion_id, modo, titulo, introduccion, escala)
  values (
    (select id from public.categorias_evaluacion where nombre = 'Homeroom Teacher'),
    'EVALUACION_ENCARGADO',
    'Evaluación al desempeño — Homeroom Teacher',
    'Con el propósito de identificar los aciertos y oportunidades de mejora de cara a favorecer un desempeño laboral con mayor y mejor calidad, presentamos este instrumento de evaluación que pedimos sea respondido detenidamente; permitirá hacer una valoración del trabajo realizado durante este periodo, y pueda ser compartido con el área de Talento Humano.',
    '[{"valor":4,"etiqueta":"Muy satisfactorio","peso":1},{"valor":3,"etiqueta":"Satisfactorio","peso":0.8},{"valor":2,"etiqueta":"Poco satisfactorio","peso":0.6},{"valor":1,"etiqueta":"No satisfactorio","peso":0.4}]'::jsonb
  )
  returning id into v_formulario_id;

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 1, 'Competencias de planificación y organización') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Planifica eficazmente las clases, considerando las adecuaciones curriculares necesarias.'),
    (v_seccion_id, 2, 'Planifica con anticipación de acuerdo con la dosificación de sus unidades.'),
    (v_seccion_id, 3, 'Entrega los planes anuales, mensuales y diarios en tiempo y forma a su responsable inmediato.'),
    (v_seccion_id, 4, 'Prepara material didáctico con anticipación.'),
    (v_seccion_id, 5, 'Comunica de forma asertiva los propósitos de su clase.'),
    (v_seccion_id, 6, 'Realiza modificaciones de actividades, materiales o evaluaciones cuando corresponde.'),
    (v_seccion_id, 7, 'Domina el tema que imparte.'),
    (v_seccion_id, 8, 'Establece los objetivos al inicio de la sesión de clases.'),
    (v_seccion_id, 9, 'Ejecuta las actividades de su plan de clase, con el fin de desarrollar habilidades en sus estudiantes.'),
    (v_seccion_id, 10, 'Define y alcanza eficazmente las metas, áreas de proyectos, los plazos y los recursos requeridos para alcanzar los aprendizajes.'),
    (v_seccion_id, 11, 'Monitorea el aprendizaje de los estudiantes acorde con lo establecido en la planificación y adecuación curricular correspondiente.'),
    (v_seccion_id, 12, 'Promueve la creatividad y la innovación en la práctica docente y en los estudiantes.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 2, 'Competencias socioemocionales') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Demuestra inteligencia emocional en situaciones estresantes.'),
    (v_seccion_id, 2, 'Demuestra resiliencia y empatía ante los retos y situaciones adversas.'),
    (v_seccion_id, 3, 'Promueve el respeto y la inclusión en las relaciones de los estudiantes.'),
    (v_seccion_id, 4, 'Promueve el trabajo individual y colaborativo.'),
    (v_seccion_id, 5, 'Promueve la práctica de empatía en las relaciones entre los estudiantes.'),
    (v_seccion_id, 6, 'Utiliza las herramientas de la resolución pacífica de conflictos entre los estudiantes.'),
    (v_seccion_id, 7, 'Promueve la autoestima en los estudiantes.'),
    (v_seccion_id, 8, 'Mantiene una comunicación afectiva y efectiva con los niños y niñas.'),
    (v_seccion_id, 9, 'Demuestra control y dominio de grupo.'),
    (v_seccion_id, 10, 'Fomenta el orden y la limpieza en el salón de clases.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 3, 'Competencias técnicas: uso de recursos y estrategias') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Comparte instrucciones claras a los/as estudiantes.'),
    (v_seccion_id, 2, 'Modela las actividades para que los niños y niñas comprendan lo que hay que hacer.'),
    (v_seccion_id, 3, 'Realiza el trabajo de acuerdo con los requerimientos, con exactitud y atención.'),
    (v_seccion_id, 4, 'Evalúa periódicamente las estrategias educativas para desarrollar mejores aprendizajes.'),
    (v_seccion_id, 5, 'Aplica estrategias y técnicas de enseñanza y aprendizaje: cantos, juegos, adivinanzas, cuentos, rimas, dinámicas, entre otros.'),
    (v_seccion_id, 6, 'Utiliza variedad de técnicas para comprobar el aprendizaje en los niños y niñas.'),
    (v_seccion_id, 7, 'Inicia puntualmente la clase, haciendo actividades para activar conocimientos previos o repasa la clase anterior.'),
    (v_seccion_id, 8, 'Proporciona ayuda individual, en caso de ser necesario.'),
    (v_seccion_id, 9, 'Lleva registro de la asistencia de los estudiantes. Mantiene el cuaderno anecdótico/cancionero actualizado.'),
    (v_seccion_id, 10, 'Mantiene decorado el salón de clases con los temas de estudio correspondientes.'),
    (v_seccion_id, 11, 'Arregla las sillas y mesas de tal manera que todos los estudiantes tengan visibilidad y movilidad.'),
    (v_seccion_id, 12, 'Promueve el cumplimiento de las reglas de comportamiento en el salón de clases.'),
    (v_seccion_id, 13, 'Mantiene vivos los rincones de aprendizaje con material seleccionado, acorde a los temas de aprendizaje.'),
    (v_seccion_id, 14, 'Maneja y utiliza las TIC para mejorar la comunicación y los aprendizajes en los estudiantes.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 4, 'Ambiente de trabajo') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Relaciones interpersonales: establece y mantiene comunicación con coordinadores, acompañantes pedagógicos, educadores, personal de servicios generales y administrativos, poniendo en práctica un ambiente de respeto.'),
    (v_seccion_id, 2, 'Pone en práctica la observación, escucha, cordialidad y empatía con los demás. Se comunica de forma asertiva, manteniendo el respeto hacia los demás.'),
    (v_seccion_id, 3, 'Utiliza el diálogo como herramienta indispensable para la gestión de conflictos.'),
    (v_seccion_id, 4, 'Confidencialidad de la información: maneja la información suministrada por la Dirección, estudiantes y/o padres de familia con el debido sigilo y confidencialidad.'),
    (v_seccion_id, 5, 'Hace uso responsable de las redes sociales, protegiendo la información e identidad de los estudiantes.'),
    (v_seccion_id, 6, 'Responsabilidad: realiza sus funciones y deberes, y entrega informes, valoraciones y reportes en tiempo y forma a su responsable inmediato.'),
    (v_seccion_id, 7, 'Resguarda y protege adecuadamente el equipo que le fue asignado para el desempeño de sus funciones.'),
    (v_seccion_id, 8, 'Colabora con la cultura de ahorro promovida por el colegio a través del uso responsable de los recursos en las instalaciones.'),
    (v_seccion_id, 9, 'Asiste a sus labores puntualmente.'),
    (v_seccion_id, 10, 'Porta adecuadamente el uniforme establecido.'),
    (v_seccion_id, 11, 'Coopera y trabaja en equipo con sus compañeros en las labores, con el fin de desarrollar un mejor trabajo.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 5, 'Interacción con padres de familia') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Establece una buena comunicación con los padres de familia.'),
    (v_seccion_id, 2, 'Envía correos, comunicaciones y avisos de manera constante a padres de familia.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 6, 'Desarrollo y capacitación') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Recibe retroalimentación de su actitud con apertura.'),
    (v_seccion_id, 2, 'Toma en cuenta las recomendaciones de la Coordinación dirigidas al fortalecimiento de sus habilidades como docente.'),
    (v_seccion_id, 3, 'Toma en cuenta las recomendaciones de la Coordinación de cara al desarrollo de una actitud positiva y proactiva en sus funciones como educador/a.'),
    (v_seccion_id, 4, 'Participa en cursos, webinars y talleres para mantenerse actualizado/a.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 7, 'Identidad institucional') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Se identifica con la misión de la institución.'),
    (v_seccion_id, 2, 'Se identifica con la visión de la institución.'),
    (v_seccion_id, 3, 'Se identifica con los valores institucionales como: alegría, lealtad, justicia, perseverancia, cooperación, respeto, liderazgo, solidaridad, servicio, patriotismo.'),
    (v_seccion_id, 4, 'El servicio educativo que brinda cumple con lo establecido en el manual de convivencia y reglamento interno.');
end $$;

-- --- Evaluación del responsable inmediato (universal, ascendente) ---------
do $$
declare
  v_formulario_id uuid;
  v_seccion_id uuid;
begin
  insert into public.formularios_evaluacion (categoria_evaluacion_id, modo, titulo, introduccion, escala)
  values (
    null,
    'EVALUACION_JEFE',
    'Evaluación del responsable inmediato',
    'Con el propósito de fortalecer el liderazgo y la gestión de los responsables de área, presentamos este instrumento para que los colaboradores puedan brindar retroalimentación sobre el desempeño de su responsable inmediato. La información recopilada será tratada con estricta confidencialidad y será revisada únicamente por el Departamento de Recursos Humanos. Los resultados serán consolidados y utilizados exclusivamente para fines de desarrollo profesional, fortalecimiento del liderazgo y mejora continua, garantizando en todo momento la confidencialidad de las respuestas individuales.',
    '[{"valor":4,"etiqueta":"Muy satisfactorio","peso":1},{"valor":3,"etiqueta":"Satisfactorio","peso":0.8},{"valor":2,"etiqueta":"Poco satisfactorio","peso":0.6},{"valor":1,"etiqueta":"No satisfactorio","peso":0.4}]'::jsonb
  )
  returning id into v_formulario_id;

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 1, 'Liderazgo') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Mi responsable inmediato establece expectativas claras sobre mi trabajo.'),
    (v_seccion_id, 2, 'Mi responsable inmediato brinda dirección cuando se requiere.'),
    (v_seccion_id, 3, 'Mi responsable inmediato promueve el cumplimiento de los objetivos del área.'),
    (v_seccion_id, 4, 'Mi responsable inmediato inspira confianza en el equipo.'),
    (v_seccion_id, 5, 'Mi responsable inmediato fomenta la responsabilidad y el compromiso.'),
    (v_seccion_id, 6, 'Mi responsable inmediato maneja adecuadamente situaciones difíciles.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 2, 'Comunicación') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Mi responsable inmediato comunica información importante de manera oportuna.'),
    (v_seccion_id, 2, 'Las instrucciones que proporciona mi responsable inmediato son claras y comprensibles.'),
    (v_seccion_id, 3, 'Mi responsable inmediato escucha las opiniones y sugerencias del equipo.'),
    (v_seccion_id, 4, 'Mi responsable inmediato mantiene una comunicación abierta y respetuosa.'),
    (v_seccion_id, 5, 'Mi responsable inmediato comparte oportunamente los cambios que afectan al equipo.'),
    (v_seccion_id, 6, 'Mi responsable inmediato facilita espacios para resolver dudas e inquietudes.'),
    (v_seccion_id, 7, 'Me siento cómodo/a expresando mis opiniones o inquietudes ante mi responsable inmediato.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 3, 'Apoyo y desarrollo del personal') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Mi responsable inmediato está disponible cuando necesito apoyo.'),
    (v_seccion_id, 2, 'Mi responsable inmediato me brinda orientación para mejorar mi desempeño.'),
    (v_seccion_id, 3, 'Mi responsable inmediato reconoce los logros y esfuerzos del equipo.'),
    (v_seccion_id, 4, 'Mi responsable inmediato identifica oportunidades de capacitación y aprendizaje.'),
    (v_seccion_id, 5, 'Mi responsable inmediato me motiva a desarrollar nuevas habilidades.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 4, 'Trabajo en equipo') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Mi responsable inmediato promueve un ambiente de colaboración.'),
    (v_seccion_id, 2, 'Mi responsable inmediato trata a todos los colaboradores con respeto.'),
    (v_seccion_id, 3, 'Mi responsable inmediato fomenta relaciones laborales positivas.'),
    (v_seccion_id, 4, 'Mi responsable inmediato resuelve los conflictos de manera justa.'),
    (v_seccion_id, 5, 'Mi responsable inmediato valora las contribuciones de los miembros del equipo.'),
    (v_seccion_id, 6, 'Mi responsable inmediato promueve la participación de todos.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 5, 'Organización y gestión') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Mi responsable inmediato distribuye equitativamente las responsabilidades.'),
    (v_seccion_id, 2, 'Mi responsable inmediato establece prioridades claras para el equipo.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 6, 'Ambiente laboral') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Mi responsable inmediato contribuye a mantener un ambiente laboral positivo.'),
    (v_seccion_id, 2, 'Mi responsable inmediato promueve el respeto y la convivencia sana.'),
    (v_seccion_id, 3, 'Mi responsable inmediato demuestra interés por el bienestar de los colaboradores.'),
    (v_seccion_id, 4, 'Mi responsable inmediato maneja la información de manera confidencial.');

  insert into public.formulario_secciones (formulario_id, orden, nombre) values (v_formulario_id, 7, 'Identidad institucional') returning id into v_seccion_id;
  insert into public.formulario_preguntas (seccion_id, orden, texto) values
    (v_seccion_id, 1, 'Mi responsable inmediato promueve la misión y visión de St. Mary School.'),
    (v_seccion_id, 2, 'Mi responsable inmediato fomenta el sentido de pertenencia hacia la institución.'),
    (v_seccion_id, 3, 'Mi responsable inmediato representa adecuadamente la cultura organizacional.'),
    (v_seccion_id, 4, 'Mi responsable inmediato actúa con ética e integridad.');
end $$;
