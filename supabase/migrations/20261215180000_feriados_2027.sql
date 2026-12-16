-- La tabla feriados solo tenía fechas de 2026 (lo encontró la auditoría del
-- módulo de vacaciones): apenas empezara 2027, dias_habiles_colaborador()
-- dejaría de excluir cualquier feriado real, porque no habría ninguno
-- cargado para ese año.
--
-- Estas fechas vienen de fuentes secundarias (agregadores de calendario), NO
-- de La Gaceta ni de un acuerdo oficial del Gobierno -- no hay forma de
-- verificarlas con certeza total desde aquí. Jueves y Viernes Santo sí se
-- pueden verificar de forma independiente (dependen de la fecha de Pascua,
-- que para 2027 cae el 28 de marzo). El resto de fechas fijas coincide con
-- el patrón de feriados nicaragüenses ya cargado para 2026.
--
-- RRHH debe confirmar esta lista contra el acuerdo ministerial oficial de
-- feriados 2027 (normalmente se publica en La Gaceta a fines de año) antes
-- de que alguien dependa de ella para una solicitud de vacaciones real.
insert into public.feriados (fecha, nombre) values
  ('2027-01-01', 'Año Nuevo'),
  ('2027-01-18', 'Natalicio de Rubén Darío'),
  ('2027-02-02', 'Día Nacional de la Reconciliación y la Paz / Natalicio del cardenal Miguel Obando y Bravo'),
  ('2027-02-21', 'Fallecimiento / Homenaje a Augusto C. Sandino'),
  ('2027-03-25', 'Jueves Santo'),
  ('2027-03-26', 'Viernes Santo'),
  ('2027-05-01', 'Día Internacional de los Trabajadores'),
  ('2027-05-30', 'Día de las Madres'),
  ('2027-07-19', 'Aniversario de la Revolución'),
  ('2027-09-14', 'Batalla de San Jacinto'),
  ('2027-09-15', 'Independencia de Centroamérica'),
  ('2027-11-08', 'Fallecimiento de Carlos Fonseca Amador'),
  ('2027-12-08', 'Inmaculada Concepción de María'),
  ('2027-12-25', 'Navidad')
on conflict (fecha) do nothing;
