-- Los Encargados de área podían llenar la evaluación de su colaborador
-- (EVALUACION_ENCARGADO) pero no veían la autoevaluación que ese mismo
-- colaborador se hizo a sí mismo -- la policy original solo dejaba ver una
-- AUTOEVALUACION a quien la llenó (el propio evaluado) o a RRHH. Se agrega
-- un tercer caso: autoevaluación de alguien cuyo jefe_inmediato_id soy yo.

drop policy if exists "Consultar mis respuestas de evaluacion" on public.respuestas_evaluacion;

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
  or (
    exists (
      select 1 from public.formularios_evaluacion f
      where f.id = formulario_id and f.modo = 'AUTOEVALUACION'
    )
    and exists (
      select 1 from public.colaboradores c
      where c.id = colaborador_evaluado_id and c.jefe_inmediato_id = auth.uid()
    )
  )
  or public.mi_rol() = 'RRHH'
);

drop policy if exists "Consultar detalle de mis respuestas de evaluacion" on public.respuestas_evaluacion_detalle;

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
        or (
          exists (
            select 1 from public.formularios_evaluacion f
            where f.id = r.formulario_id and f.modo = 'AUTOEVALUACION'
          )
          and exists (
            select 1 from public.colaboradores c
            where c.id = r.colaborador_evaluado_id and c.jefe_inmediato_id = auth.uid()
          )
        )
        or public.mi_rol() = 'RRHH'
      )
  )
);
