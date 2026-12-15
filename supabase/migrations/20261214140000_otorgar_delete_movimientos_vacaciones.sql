-- La migración anterior (20261214130000) creó la policy de RLS para que RRHH
-- pueda borrar movimientos_vacaciones, pero al probar "Deshacer" en vivo dio
-- "permission denied for table movimientos_vacaciones" — ese mensaje es el
-- de Postgres por falta del privilegio GRANT a nivel de tabla, distinto del
-- rechazo silencioso (0 filas) que da una policy de RLS no cumplida. La
-- tabla nunca tuvo GRANT DELETE para `authenticated`, solo INSERT/SELECT.

grant delete on public.movimientos_vacaciones to authenticated;
