-- Historial de cambios sensibles de un colaborador (área y rol), para que el
-- "Detalle" de RRHH muestre cuándo alguien cambió de área o pasó de
-- trabajador a encargado, con fecha y hora. Se llena desde un trigger (no
-- desde la app) para que quede registrado sin importar por dónde se hizo el
-- cambio.

create table public.historial_colaborador (
  id uuid primary key default gen_random_uuid(),
  colaborador_id uuid not null references public.colaboradores(id) on delete cascade,
  campo text not null check (campo in ('AREA', 'ROL')),
  valor_anterior text not null,
  valor_nuevo text not null,
  cambiado_en timestamptz not null default now()
);

create index historial_colaborador_colaborador_id_idx
  on public.historial_colaborador (colaborador_id, cambiado_en desc);

alter table public.historial_colaborador enable row level security;
revoke all on public.historial_colaborador from anon, authenticated;
grant select on public.historial_colaborador to authenticated;

create policy "RRHH consulta historial de colaborador"
on public.historial_colaborador
for select
to authenticated
using (public.mi_rol() = 'RRHH');

-- Nadie tiene grant de insert/update/delete directo (ni siquiera RRHH desde
-- la app): solo este trigger security definer escribe aquí, así que el
-- historial no se puede falsificar ni borrar desde la aplicación.
create or replace function public.registrar_historial_colaborador()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  area_anterior text;
  area_nueva text;
begin
  if new.area_id is distinct from old.area_id then
    select nombre into area_anterior from public.areas where id = old.area_id;
    select nombre into area_nueva from public.areas where id = new.area_id;

    insert into public.historial_colaborador (colaborador_id, campo, valor_anterior, valor_nuevo)
    values (new.id, 'AREA', coalesce(area_anterior, '—'), coalesce(area_nueva, '—'));
  end if;

  if new.rol is distinct from old.rol then
    insert into public.historial_colaborador (colaborador_id, campo, valor_anterior, valor_nuevo)
    values (new.id, 'ROL', old.rol, new.rol);
  end if;

  return new;
end;
$$;

drop trigger if exists registrar_historial_colaborador on public.colaboradores;

create trigger registrar_historial_colaborador
after update of area_id, rol on public.colaboradores
for each row
execute function public.registrar_historial_colaborador();
