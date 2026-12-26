-- Cierre del pendiente dejado en 20261225140000: dias_habiles(date, date)
-- (la versión de 2 argumentos, sin distinción por área) también era
-- ejecutable por anon. No se tocó en esa migración por no tener certeza de
-- quién la usa -- se confirmó que ningún código versionado (frontend ni
-- migraciones) la llama hoy, así que se cierra solo el acceso de anon,
-- dejando authenticated intacto por si algo fuera del repo depende de ella.
do $$
declare
  r record;
begin
  for r in
    select p.oid, pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'dias_habiles'
  loop
    execute format('revoke all on function public.dias_habiles(%s) from public, anon', r.args);
    execute format('grant execute on function public.dias_habiles(%s) to authenticated', r.args);
  end loop;
end $$;
