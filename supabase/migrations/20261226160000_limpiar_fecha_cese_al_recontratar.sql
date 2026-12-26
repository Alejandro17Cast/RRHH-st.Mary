-- Hallazgo de la Fase 3 de la simulación de QA (Mes 8): recontratar a
-- alguien (reactivar `activo = true` desde la ficha de edición) desbloqueaba
-- su cuenta correctamente, pero `fecha_cese` quedaba congelada en la fecha
-- de la renuncia anterior -- la ficha mostraba "Activo: Sí" junto a una
-- fecha de cese vieja, contradictorio.
--
-- sincronizar_bloqueo_colaborador() ya maneja el des/bloqueo de la cuenta en
-- ambas direcciones; se le agrega limpiar fecha_cese al reactivar. Como
-- modifica la propia fila (new.fecha_cese), el trigger pasa de AFTER a
-- BEFORE -- las acciones sobre auth.users/auth.sessions (otra tabla) no
-- dependen de ese orden y siguen funcionando igual.
--
-- Esto NO toca la otra mitad del hallazgo del Mes 8 (que el cierre mensual
-- no prorratea el mes de regreso porque no hay ningún campo de "fecha de
-- recontratación" separado de fecha_ingreso) -- esa parte queda pendiente,
-- es una decisión de diseño que hay que confirmar primero.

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
    new.fecha_cese := null;
  end if;
  return new;
end;
$$;

drop trigger if exists sincronizar_bloqueo_colaborador on public.colaboradores;

create trigger sincronizar_bloqueo_colaborador
before update of activo on public.colaboradores
for each row
execute function public.sincronizar_bloqueo_colaborador();
