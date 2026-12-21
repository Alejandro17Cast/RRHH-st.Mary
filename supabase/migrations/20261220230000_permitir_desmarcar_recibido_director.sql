-- marcar_recibido_director() solo podía poner director_recibido en true, sin
-- forma de deshacerlo si Dirección lo marcó por error. Se agrega un segundo
-- parámetro opcional (con default true, para no romper la única llamada
-- existente) que permite también desmarcarlo -- limpia director_recibido_en
-- al desmarcar, ya que ese timestamp deja de tener sentido.

create or replace function public.marcar_recibido_director(p_solicitud_id uuid, p_recibido boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.colaboradores where id = auth.uid() and es_director = true
  ) then
    raise exception 'Solo Dirección puede marcar esto como recibido.';
  end if;

  update public.solicitudes
  set director_recibido = p_recibido,
      director_recibido_en = case when p_recibido then now() else null end
  where id = p_solicitud_id;

  if not found then
    raise exception 'No se encontró la solicitud.';
  end if;
end;
$$;

grant execute on function public.marcar_recibido_director(uuid, boolean) to authenticated;
