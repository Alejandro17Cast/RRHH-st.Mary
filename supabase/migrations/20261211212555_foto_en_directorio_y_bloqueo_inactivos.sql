-- 1) Agrega foto_url a la vista colaboradores_directorio (ya expone id/nombre/
--    area_nombre a cualquier autenticado para El Muro de reconocimientos). Se
--    agrega al final, sin tocar columnas existentes, y se deja explícito el
--    filtro activo=true para que nadie desactivado aparezca en el directorio.
create or replace view public.colaboradores_directorio as
select
  c.id,
  c.nombre,
  a.nombre as area_nombre,
  c.foto_url
from public.colaboradores c
join public.areas a on a.id = c.area_id
where c.activo = true;

-- 2) Bloqueo real (no solo de pantalla) cuando se desactiva un colaborador:
--    banea la cuenta de auth y revoca sus sesiones activas. Si se reactiva,
--    se levanta el baneo. Esto es lo mismo que hace el dashboard de Supabase
--    al "banear" un usuario, aplicado automáticamente desde `activo`.
create or replace function public.sincronizar_bloqueo_colaborador()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.activo = false and old.activo = true then
    update auth.users set banned_until = '2999-12-31T00:00:00Z' where id = new.id;
    delete from auth.sessions where user_id = new.id;
  elsif new.activo = true and old.activo = false then
    update auth.users set banned_until = null where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists sincronizar_bloqueo_colaborador on public.colaboradores;

create trigger sincronizar_bloqueo_colaborador
after update of activo on public.colaboradores
for each row
execute function public.sincronizar_bloqueo_colaborador();
