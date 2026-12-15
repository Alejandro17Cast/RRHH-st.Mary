-- El Panel RRHH ahora ofrece "Deshacer" justo después de un cierre mensual de
-- devengo o un ajuste manual de saldo (ambos pueden afectar a muchos
-- colaboradores a la vez con una sola cantidad mal puesta o un año
-- equivocado, como pasó el 2026-12-14 con un cierre registrado en 2027 en vez
-- de 2026). Para que ese botón pueda borrar las filas que acaba de insertar,
-- RRHH necesita permiso de DELETE sobre movimientos_vacaciones — hasta ahora
-- solo tenía INSERT (ver 20261211210625_endurecer_seguridad_rrhh.sql).
--
-- No se limita a "filas recientes" ni a "la misma sesión": RRHH ya puede
-- insertar cualquier ajuste de cualquier magnitud desde esta misma pantalla,
-- así que confiarle el borrado es el mismo nivel de permiso, no uno nuevo.

do $$
declare
  pol record;
begin
  for pol in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'movimientos_vacaciones'
      and cmd = 'DELETE'
  loop
    execute format('drop policy %I on public.movimientos_vacaciones', pol.policyname);
  end loop;
end $$;

create policy "Solo RRHH elimina movimientos de vacaciones"
on public.movimientos_vacaciones
for delete
to authenticated
using (public.mi_rol() = 'RRHH');
