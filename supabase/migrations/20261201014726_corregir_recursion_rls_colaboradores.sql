-- Función security definer: evita la recursión de RLS al consultar
-- el rol del usuario actual desde dentro de una política sobre la
-- misma tabla colaboradores.
create function public.mi_rol()
returns text
language sql
security definer
set search_path = ''
stable
as $$
  select rol from public.colaboradores where id = auth.uid();
$$;

revoke all on function public.mi_rol() from public;
grant execute on function public.mi_rol() to authenticated;

drop policy "RRHH consulta todos los colaboradores" on public.colaboradores;

create policy "RRHH consulta todos los colaboradores"
on public.colaboradores
for select
to authenticated
using (public.mi_rol() = 'RRHH');