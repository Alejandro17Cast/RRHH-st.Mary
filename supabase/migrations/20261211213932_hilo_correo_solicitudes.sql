-- Para que la aprobación de área y la de RRHH lleguen como respuesta en el
-- mismo hilo de Gmail que el correo inicial de la solicitud (en vez de un
-- correo nuevo), hace falta guardar el threadId de Gmail y el Message-ID
-- (encabezado RFC822) del primer correo enviado.
alter table public.solicitudes
  add column if not exists email_thread_id text,
  add column if not exists email_message_id text;
