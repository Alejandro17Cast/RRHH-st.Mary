-- Las solicitudes de VACACIONES de un docente-académico (tipo_personal
-- "Académico", rol "PERSONAL" -- no los encargados de área, que ya tienen
-- su propio caso resuelto por separado) deben enrutarse directo a
-- Dirección para la aprobación de primera instancia, en vez de al
-- encargado de su área (Primaria/Secundaria/Educación Inicial). Solo
-- aplica a VACACIONES: los PERMISO de un docente se quedan exactamente
-- como estaban, aprobados por su encargado de área.
--
-- No se toca `jefe_inmediato_id` para lograr esto: ese campo también
-- controla saldo_de_mi_equipo() y otras pantallas de equipo, y mover el
-- jefe inmediato de ~45 docentes le quitaría a cada encargado de área la
-- visibilidad de su propio equipo para todo lo demás, no solo vacaciones.
--
-- Importante, encontrado al revisar esto: es_mi_equipo() es pura "misma
-- área" -- nunca llegó a usar jefe_inmediato_id (eso solo lo generalizó
-- saldo_de_mi_equipo(), migración 20261218130000). O sea que hoy, cuando
-- un encargado de área pide sus propias vacaciones, nadie las aprueba en
-- primera instancia vía esta función (ni siquiera Dirección, porque está
-- en el área "Dirección", distinta a la suya) -- quedan en PENDIENTE hasta
-- que RRHH las resuelve a mano. Este cambio no toca ese caso.

create or replace function public.es_docente_academico(p_colaborador_id uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select exists (
    select 1
    from public.colaboradores c
    join public.tipos_personal tp on tp.id = c.tipo_personal_id
    where c.id = p_colaborador_id
      and tp.nombre = 'Académico'
      and c.rol = 'PERSONAL'
  );
$$;

revoke all on function public.es_docente_academico(uuid) from public;
grant execute on function public.es_docente_academico(uuid) to authenticated;

-- El encargado de área deja de ver y de poder decidir las VACACIONES de
-- los docentes-académicos de su equipo -- esas pasan a Dirección. El resto
-- (permisos, subsidios, vacaciones de personal no académico) no cambia.

drop policy if exists "Encargado de área consulta solicitudes de su equipo" on public.solicitudes;

create policy "Encargado de área consulta solicitudes de su equipo"
on public.solicitudes
for select
to authenticated
using (
  (es_mi_equipo(colaborador_id) or es_mi_equipo_por_delegacion(colaborador_id))
  and not (tipo = 'VACACIONES' and es_docente_academico(colaborador_id))
);

drop policy if exists "Encargado de área aprueba primera instancia" on public.solicitudes;

create policy "Encargado de área aprueba primera instancia"
on public.solicitudes
for update
to authenticated
using (
  (es_mi_equipo(colaborador_id) or es_mi_equipo_por_delegacion(colaborador_id))
  and estado = 'PENDIENTE'
  and not (tipo = 'VACACIONES' and es_docente_academico(colaborador_id))
)
with check (
  (es_mi_equipo(colaborador_id) or es_mi_equipo_por_delegacion(colaborador_id))
  and estado = any (array['APROBADA_AREA', 'RECHAZADA'])
);

-- Dirección gana, para ese mismo caso puntual, la misma aprobación de
-- primera instancia que tendría el encargado de área -- aparece en su
-- misma pantalla "Mi equipo > Solicitudes pendientes" (esa pantalla no
-- filtra por área en el código: todo lo decide RLS) con los mismos
-- botones de Aprobar/Rechazar. La visibilidad ya la tenía cubierta
-- "Director ve todas las solicitudes" (20261215140000); esto solo agrega
-- la capacidad de decidir.

create policy "Director aprueba vacaciones de docentes académicos"
on public.solicitudes
for update
to authenticated
using (
  tipo = 'VACACIONES'
  and estado = 'PENDIENTE'
  and es_docente_academico(colaborador_id)
  and exists (select 1 from public.colaboradores c where c.id = auth.uid() and c.es_director = true)
)
with check (
  tipo = 'VACACIONES'
  and estado = any (array['APROBADA_AREA', 'RECHAZADA'])
  and es_docente_academico(colaborador_id)
  and exists (select 1 from public.colaboradores c where c.id = auth.uid() and c.es_director = true)
);
