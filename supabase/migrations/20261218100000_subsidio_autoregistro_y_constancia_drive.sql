-- Hasta ahora un SUBSIDIO (reposo médico INSS) solo lo podía registrar RRHH
-- a nombre del colaborador, y entraba directo como APROBADA porque se
-- asumía que RRHH ya había revisado el soporte físico antes de cargarlo.
--
-- Se pidió que el propio colaborador también pueda registrar su subsidio
-- desde "Nueva solicitud", adjuntando una foto/escaneo de la constancia del
-- INSS (que se sube a una carpeta de Drive aparte, vía Edge Function). Como
-- aquí nadie de RRHH revisó nada todavía, el que se autorregistra entra como
-- PENDIENTE -- igual que un permiso -- y pasa por la pantalla de "Aprobación
-- final" existente hasta que RRHH lo apruebe o lo rechace.
--
-- constancia_url guarda el link del archivo ya subido a Drive (lo llena la
-- Edge Function con el service role, no el propio colaborador vía RLS).

alter table public.solicitudes
  add column if not exists constancia_url text;

drop policy if exists "Colaborador registra su propio subsidio" on public.solicitudes;

create policy "Colaborador registra su propio subsidio"
on public.solicitudes
for insert
to authenticated
with check (
  tipo = 'SUBSIDIO'
  and colaborador_id = auth.uid()
  and estado = 'PENDIENTE'
);
