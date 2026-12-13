-- 93 colaboradores importados del Auxiliar de informe de vacaciones 2027.xlsx
-- (hoja 'Anual 2027'), cruzados con las excepciones del instructivo "Reporte
-- diario de asistencia STM" (horario autorizado, excluidos, marcaje invertido)
-- y con el id de dispositivo que pudo confirmarse por nombre contra el export
-- real "Informe 071226.csv" (53 de 93 quedan ya vinculados; el resto se resuelve
-- la primera vez que aparezcan en una importación de CSV, desde la pantalla de
-- "pendientes de vincular" del módulo).
--
-- A propósito quedan fuera del roster personas que el instructivo menciona pero
-- que NO aparecen en el Auxiliar 2027 (Juan Roque Marenco, Milton Gaitán
-- Rodríguez, Silvio Blanco, Denry Pong): así lo pidió RRHH ("solo las personas
-- que salen en el auxiliar, del resto se mantiene igual").

insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'EDUCACION_INICIAL', '28', null, false, false
from public.colaboradores where codigo = 'AC003'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'EDUCACION_INICIAL', null, null, false, false
from public.colaboradores where codigo = 'AC114'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'EDUCACION_INICIAL', '32', null, false, false
from public.colaboradores where codigo = 'AC041'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'EDUCACION_INICIAL', '29', null, false, false
from public.colaboradores where codigo = 'AC016'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'EDUCACION_INICIAL', null, null, false, false
from public.colaboradores where codigo = 'AC152'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'EDUCACION_INICIAL', '31', '07:20:00', false, false
from public.colaboradores where codigo = 'AC008'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'EDUCACION_INICIAL', '97', null, false, false
from public.colaboradores where codigo = 'AC010'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'EDUCACION_INICIAL', null, null, false, false
from public.colaboradores where codigo = 'AC009'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'EDUCACION_INICIAL', null, null, false, false
from public.colaboradores where codigo = 'AC145'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'EDUCACION_INICIAL', null, null, false, false
from public.colaboradores where codigo = 'AC158'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'EDUCACION_INICIAL', null, null, false, false
from public.colaboradores where codigo = 'AC014'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'EDUCACION_INICIAL', '33', null, false, false
from public.colaboradores where codigo = 'AC100'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'PRIMARIA', null, null, false, false
from public.colaboradores where codigo = 'AC013'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'PRIMARIA', '46', null, false, false
from public.colaboradores where codigo = 'AC089'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'PRIMARIA', null, null, false, false
from public.colaboradores where codigo = 'AC076'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'PRIMARIA', '44', null, false, false
from public.colaboradores where codigo = 'AC053'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'PRIMARIA', null, null, false, false
from public.colaboradores where codigo = 'AD007'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'PRIMARIA', null, null, false, false
from public.colaboradores where codigo = 'AC140'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'PRIMARIA', null, null, false, false
from public.colaboradores where codigo = 'AC024'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'PRIMARIA', null, null, false, false
from public.colaboradores where codigo = 'AC022'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'SECUNDARIA', null, null, false, false
from public.colaboradores where codigo = 'AC045'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'PRIMARIA', null, null, false, false
from public.colaboradores where codigo = 'AC135'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'PRIMARIA', '48', null, false, false
from public.colaboradores where codigo = 'AC092'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'SECUNDARIA', null, null, false, false
from public.colaboradores where codigo = 'AC142'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'PRIMARIA', null, null, false, false
from public.colaboradores where codigo = 'AC038'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'PRIMARIA', null, null, false, false
from public.colaboradores where codigo = 'AC146'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'PRIMARIA', null, null, false, false
from public.colaboradores where codigo = 'AC139'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'PRIMARIA', null, null, false, false
from public.colaboradores where codigo = 'AC153'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'PRIMARIA', null, null, false, false
from public.colaboradores where codigo = 'AC035'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'PRIMARIA', null, null, false, false
from public.colaboradores where codigo = 'AC125'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'PRIMARIA', null, null, false, false
from public.colaboradores where codigo = 'AC094'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'PRIMARIA', null, null, false, false
from public.colaboradores where codigo = 'AC011'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'PRIMARIA', null, null, false, false
from public.colaboradores where codigo = 'AC141'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'PRIMARIA', '50', null, false, false
from public.colaboradores where codigo = 'AC105'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'PRIMARIA', null, null, false, false
from public.colaboradores where codigo = 'AC159'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'PRIMARIA', '63', null, false, false
from public.colaboradores where codigo = 'AC161'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'PRIMARIA', null, null, false, false
from public.colaboradores where codigo = 'AC162'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'SECUNDARIA', null, null, false, false
from public.colaboradores where codigo = 'AC099'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'SECUNDARIA', '71', null, false, false
from public.colaboradores where codigo = 'AC059'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'SECUNDARIA', '79', null, false, false
from public.colaboradores where codigo = 'AC137'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'SECUNDARIA', '78', null, false, false
from public.colaboradores where codigo = 'AC134'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'SECUNDARIA', '113', null, false, false
from public.colaboradores where codigo = 'AC165'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'SECUNDARIA', null, null, false, false
from public.colaboradores where codigo = 'AC118'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'SECUNDARIA', null, null, false, false
from public.colaboradores where codigo = 'AC164'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'SECUNDARIA', '106', null, false, false
from public.colaboradores where codigo = 'AC163'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'SECUNDARIA', '58', null, false, false
from public.colaboradores where codigo = 'AC149'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'SECUNDARIA', null, null, false, false
from public.colaboradores where codigo = 'AC115'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'SECUNDARIA', null, null, false, false
from public.colaboradores where codigo = 'AC040'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'SECUNDARIA', '69', null, false, false
from public.colaboradores where codigo = 'AC036'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'SECUNDARIA', null, null, false, false
from public.colaboradores where codigo = 'AC019'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'DIRECCION', null, null, false, false
from public.colaboradores where codigo = 'AC081'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'DIRECCION', null, null, true, false
from public.colaboradores where codigo = 'AC002'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'ADMINISTRACION', null, null, false, false
from public.colaboradores where codigo = 'AD096'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'ADMINISTRACION', '16', null, false, false
from public.colaboradores where codigo = 'AD101'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'ADMINISTRACION', '18', null, false, false
from public.colaboradores where codigo = 'AD108'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'ADMINISTRACION', '23', null, false, false
from public.colaboradores where codigo = 'AD129'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'ADMINISTRACION', '6', null, false, false
from public.colaboradores where codigo = 'AD006'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'ADMINISTRACION', '2', null, false, false
from public.colaboradores where codigo = 'AD066'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'ADMINISTRACION', '19', null, false, false
from public.colaboradores where codigo = 'AD117'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'ADMINISTRACION', '10', null, false, false
from public.colaboradores where codigo = 'AD018'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'ADMINISTRACION', '7', null, false, false
from public.colaboradores where codigo = 'AD047'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'ADMINISTRACION', '110', null, false, false
from public.colaboradores where codigo = 'AD132'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'ADMINISTRACION', '11', null, false, false
from public.colaboradores where codigo = 'AD025'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'ADMINISTRACION', null, null, false, false
from public.colaboradores where codigo = 'AD077'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'ADMINISTRACION', '122', null, false, false
from public.colaboradores where codigo = 'AD139'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'ADMINISTRACION', '112', null, false, false
from public.colaboradores where codigo = 'AD134'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'TRANSPORTE', '8', '07:00:00', false, false
from public.colaboradores where codigo = 'AD046'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'TRANSPORTE', '14', null, false, false
from public.colaboradores where codigo = 'AD075'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'TRANSPORTE', '17', null, false, false
from public.colaboradores where codigo = 'AD105'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'CONSERJERIA', '117', null, false, false
from public.colaboradores where codigo = 'AD136'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'CONSERJERIA', '98', null, false, false
from public.colaboradores where codigo = 'AD032'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'CONSERJERIA', '99', null, false, false
from public.colaboradores where codigo = 'AD037'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'CONSERJERIA', '100', null, false, false
from public.colaboradores where codigo = 'AD061'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'CONSERJERIA', null, null, false, false
from public.colaboradores where codigo = 'AD035'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'CONSERJERIA', '103', null, false, false
from public.colaboradores where codigo = 'AD128'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'MANTENIMIENTO', '109', null, false, false
from public.colaboradores where codigo = 'AD131'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'MANTENIMIENTO', null, null, true, false
from public.colaboradores where codigo = 'AD107'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'MANTENIMIENTO', '89', '07:00:00', false, false
from public.colaboradores where codigo = 'AD016'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'MANTENIMIENTO', '123', null, false, false
from public.colaboradores where codigo = 'AD140'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'MANTENIMIENTO', '94', '07:00:00', false, false
from public.colaboradores where codigo = 'AD106'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'MANTENIMIENTO', '3', null, false, false
from public.colaboradores where codigo = 'AD011'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'MANTENIMIENTO', '92', null, false, false
from public.colaboradores where codigo = 'AD102'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'MANTENIMIENTO', '90', null, false, false
from public.colaboradores where codigo = 'AD091'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'MANTENIMIENTO', '91', null, false, false
from public.colaboradores where codigo = 'AD092'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'MANTENIMIENTO', '118', null, false, true
from public.colaboradores where codigo = 'AD137'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'SEGURIDAD_12H', null, null, false, false
from public.colaboradores where codigo = 'AD115'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'SEGURIDAD_24H', '107', null, false, false
from public.colaboradores where codigo = 'AD026'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'SEGURIDAD_12H', '85', null, false, false
from public.colaboradores where codigo = 'AD053'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'SEGURIDAD_24H', null, null, false, false
from public.colaboradores where codigo = 'AD065'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'SEGURIDAD_24H', '4', null, false, false
from public.colaboradores where codigo = 'AD125'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'SEGURIDAD_24H', '81', null, false, false
from public.colaboradores where codigo = 'AD126'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'SEGURIDAD_24H', '87', null, false, false
from public.colaboradores where codigo = 'AD027'
on conflict (colaborador_id) do nothing;
insert into public.configuracion_asistencia (colaborador_id, grupo_reporte, id_dispositivo, hora_entrada_autorizada, excluido_de_reporte, marcaje_invertido)
select id, 'SEGURIDAD_24H', '82', null, false, false
from public.colaboradores where codigo = 'AD123'
on conflict (colaborador_id) do nothing;
