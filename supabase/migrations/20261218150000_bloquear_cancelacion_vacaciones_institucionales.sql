-- Las vacaciones del calendario 2027 (migración 20261218000000) son cierres
-- institucionales que programó Dirección General, no una solicitud
-- individual -- un colaborador no debería poder cancelarlas por su cuenta
-- desde "Mis solicitudes" como si fuera una vacación que él mismo pidió.
--
-- Se marca con una columna dedicada (en vez de seguir detectándolas por
-- texto en observaciones) para que sea explícito y para que cualquier
-- carga institucional futura (ej. la ventana de julio de Administrativo,
-- todavía pendiente) solo necesite poner esta bandera en true.

alter table public.solicitudes
  add column if not exists bloqueada_cancelacion boolean not null default false;

update public.solicitudes
set bloqueada_cancelacion = true
where tipo = 'VACACIONES'
  and observaciones like 'Vacaciones programadas por Dirección General, calendario 2027%';

create or replace function public.impedir_cancelar_vacacion_institucional()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if old.bloqueada_cancelacion
     and new.estado = 'CANCELADA'
     and old.estado is distinct from 'CANCELADA'
     and public.mi_rol() <> 'RRHH' then
    raise exception 'Esta vacación fue programada por Dirección General y no se puede cancelar.';
  end if;
  return new;
end;
$$;

drop trigger if exists impedir_cancelar_vacacion_institucional on public.solicitudes;

create trigger impedir_cancelar_vacacion_institucional
before update on public.solicitudes
for each row
execute function public.impedir_cancelar_vacacion_institucional();
