-- "Eliminar" en la pestaña Subsidios borra el registro por completo (a
-- diferencia de "Cancelar", que solo cambia el estado). solicitudes nunca
-- tuvo GRANT DELETE para `authenticated` (igual que pasó con
-- movimientos_vacaciones en 20261214140000) ni una policy de DELETE, así
-- que sin esto el intento falla con "permission denied for table
-- solicitudes" en vez de simplemente no borrar nada.
--
-- Se limita a tipo = 'SUBSIDIO': es lo único que esta pantalla permite
-- eliminar; vacaciones y permisos siguen sin poder borrarse (su ciclo de
-- vida es aprobar/rechazar/cancelar, nunca un borrado físico).

grant delete on public.solicitudes to authenticated;

do $$
declare
  pol record;
begin
  for pol in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'solicitudes'
      and cmd = 'DELETE'
  loop
    execute format('drop policy %I on public.solicitudes', pol.policyname);
  end loop;
end $$;

create policy "Solo RRHH elimina subsidios"
on public.solicitudes
for delete
to authenticated
using (
  tipo = 'SUBSIDIO'
  and public.mi_rol() = 'RRHH'
);
