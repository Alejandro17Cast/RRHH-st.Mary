-- Auditoría de seguridad del 2026-12-25: actualizarFotoPerfil() en
-- src/features/cuenta/api.ts valida tipo y tamaño solo en el navegador
-- (fácil de saltarse con una petición manual a Storage). Esto agrega el
-- mismo límite a nivel del bucket, para que Storage lo rechace también si
-- alguien se salta el cliente.
--
-- Sigue sin inspeccionar los bytes reales del archivo (eso requeriría subir
-- vía una Edge Function, como ya se hace para subir-constancia-drive) --
-- se deja así documentado como limitación conocida, no resuelta aquí.

update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'],
    file_size_limit = 3 * 1024 * 1024
where id = 'avatars';
