-- Endurece tres huecos de seguridad confirmados con pruebas en vivo (sesión de
-- auditoría del 2026-12-11/12): un colaborador normal podía (1) cambiar su
-- propio `rol` a RRHH, (2) insertarse movimientos de vacaciones a sí mismo
-- (bypaseando "Ajuste manual de saldo", que en la app es exclusivo de RRHH), y
-- (3) leer y escribir `configuracion_general` (límite de acumulación, días de
-- escalamiento), que ninguna pantalla fuera de RRHH necesita.
--
-- Estas tablas no están en migraciones previas (se crearon/editaron desde el
-- dashboard de Supabase), así que no asumimos el nombre de las policies
-- existentes: las buscamos dinámicamente con pg_policies y las reemplazamos.

-- =========================================================================
-- 1) colaboradores: nadie que no sea RRHH puede cambiar sus propios campos
--    sensibles (rol, activo, área, tipo de personal, código, jefe inmediato).
--    Se usa un trigger en vez de tocar las policies de UPDATE existentes,
--    porque un trigger BEFORE UPDATE se aplica sin importar qué policy dejó
--    pasar la escritura.
-- =========================================================================

alter table public.colaboradores enable row level security;

create or replace function public.proteger_campos_sensibles_colaborador()
returns trigger
language plpgsql
as $$
begin
  if public.mi_rol() <> 'RRHH' then
    if new.rol is distinct from old.rol
       or new.activo is distinct from old.activo
       or new.area_id is distinct from old.area_id
       or new.tipo_personal_id is distinct from old.tipo_personal_id
       or new.codigo is distinct from old.codigo
       or new.jefe_inmediato_id is distinct from old.jefe_inmediato_id
    then
      raise exception 'Solo RRHH puede modificar rol, estado activo, área, tipo de personal, código o jefe inmediato.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists proteger_campos_sensibles_colaborador on public.colaboradores;

create trigger proteger_campos_sensibles_colaborador
before update on public.colaboradores
for each row
execute function public.proteger_campos_sensibles_colaborador();

-- =========================================================================
-- 2) movimientos_vacaciones: solo RRHH puede insertar (ajustes, devengo,
--    descanso, etc.). No existe ningún flujo legítimo en la app donde un
--    colaborador normal inserte aquí directamente — "Ajuste manual de saldo"
--    ya es una pantalla exclusiva de RRHH.
-- =========================================================================

alter table public.movimientos_vacaciones enable row level security;

do $$
declare
  pol record;
begin
  for pol in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'movimientos_vacaciones'
      and cmd = 'INSERT'
  loop
    execute format('drop policy %I on public.movimientos_vacaciones', pol.policyname);
  end loop;
end $$;

create policy "Solo RRHH registra movimientos de vacaciones"
on public.movimientos_vacaciones
for insert
to authenticated
with check (public.mi_rol() = 'RRHH');

-- =========================================================================
-- 3) configuracion_general: solo RRHH puede leer y modificar. Ninguna ruta
--    fuera de /configuracion y /rrhh (ambas protegidas por rol en el router)
--    necesita este dato.
-- =========================================================================

alter table public.configuracion_general enable row level security;

do $$
declare
  pol record;
begin
  for pol in
    select policyname
    from pg_policies
    where schemaname = 'public' and tablename = 'configuracion_general'
  loop
    execute format('drop policy %I on public.configuracion_general', pol.policyname);
  end loop;
end $$;

create policy "Solo RRHH consulta configuracion"
on public.configuracion_general
for select
to authenticated
using (public.mi_rol() = 'RRHH');

create policy "Solo RRHH actualiza configuracion"
on public.configuracion_general
for update
to authenticated
using (public.mi_rol() = 'RRHH')
with check (public.mi_rol() = 'RRHH');
