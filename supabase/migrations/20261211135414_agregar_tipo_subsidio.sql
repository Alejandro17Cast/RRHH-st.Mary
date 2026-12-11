-- Agrega el tipo de solicitud SUBSIDIO (reposo médico INSS de varios días) a
-- `solicitudes`. Esta tabla no está en migraciones previas (se creó desde el
-- dashboard de Supabase), así que no conocemos el nombre del CHECK constraint
-- existente sobre `tipo`: lo buscamos y lo reemplazamos dinámicamente en vez
-- de asumir un nombre.
do $$
declare
  c record;
begin
  for c in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_attribute att on att.attrelid = con.conrelid and att.attnum = any(con.conkey)
    where rel.relname = 'solicitudes'
      and con.contype = 'c'
      and att.attname = 'tipo'
  loop
    execute format('alter table public.solicitudes drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.solicitudes
  add constraint solicitudes_tipo_check
  check (tipo in ('VACACIONES', 'PERMISO', 'SUBSIDIO'));

-- Equivalente a la columna "Constancia" de la hoja Subsidios del Excel: si
-- RRHH ya recibió el papel/correo del INSS que respalda el reposo.
alter table public.solicitudes
  add column if not exists constancia_recibida boolean not null default false;

-- Hasta ahora solo el propio colaborador inserta sus solicitudes
-- (`colaborador_id = auth.uid()`). Un subsidio lo registra RRHH a nombre de
-- otra persona, así que se agrega esta policy específica en vez de asumir
-- que una policy de insert más amplia ya existe. Postgres combina las
-- policies de un mismo comando con OR, así que esto no afecta las reglas
-- existentes para VACACIONES/PERMISO.
drop policy if exists "RRHH registra subsidios" on public.solicitudes;

create policy "RRHH registra subsidios"
on public.solicitudes
for insert
to authenticated
with check (
  tipo = 'SUBSIDIO'
  and public.mi_rol() = 'RRHH'
);
