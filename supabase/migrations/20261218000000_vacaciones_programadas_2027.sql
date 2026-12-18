-- Carga como solicitudes ya aprobadas los periodos de cierre que St. Mary School
-- programó para 2027 en el "Calendario de Vacaciones Colaboradores STM 2027"
-- (aprobado 31/7/2026, firmado por la Coordinadora General Administrativa
-- Financiera y el Director General). El documento trae dos calendarios, uno
-- por tipo de personal, con los días de vacaciones ya resaltados por bloque;
-- aquí se reproduce cada bloque como un rango fecha_inicio/fecha_fin.
--
-- Los rangos cubren también los feriados nacionales que caen dentro del
-- bloque (ya cargados en la migración 20261215180000_feriados_2027): eso es
-- intencional y coincide con el propio PDF, que resalta el bloque completo.
-- dias_habiles_colaborador() ya excluye esos feriados (y domingos, y sábados
-- para quien no los trabaja) al calcular dias_solicitados, así que no hace
-- falta partir el rango en pedazos.
--
-- Se deja PENDIENTE la ventana de julio de Personal Administrativo (5-18,
-- 14 días): el documento indica que se reparte en dos grupos de una semana
-- cada uno, coordinados con el responsable inmediato de cada colaborador, y
-- esa asignación (quién va en qué semana) no está en el PDF. Se carga aparte
-- cuando RRHH tenga esa lista.
--
-- Las solicitudes se insertan solo para colaboradores activos, una por
-- colaborador y bloque, evitando duplicados si esta migración se corre más
-- de una vez.

do $$
declare
  v_bloque record;
  v_colaborador record;
  v_dias numeric;
begin
  for v_bloque in
    select * from (values
      -- Personal Académico (59 días programados, nomenclatura del PDF)
      ('Académico', date '2027-01-02', date '2027-01-10'),
      ('Académico', date '2027-03-22', date '2027-03-29'),
      ('Académico', date '2027-06-29', date '2027-06-29'),
      ('Académico', date '2027-07-05', date '2027-07-18'),
      ('Académico', date '2027-09-13', date '2027-09-19'),
      ('Académico', date '2027-12-06', date '2027-12-31'),
      -- Personal Administrativo (30 días programados; julio queda pendiente)
      ('Administrativo', date '2027-01-02', date '2027-01-03'),
      ('Administrativo', date '2027-03-22', date '2027-03-28'),
      ('Administrativo', date '2027-12-20', date '2027-12-29')
    ) as b(tipo_personal_nombre, fecha_inicio, fecha_fin)
  loop
    for v_colaborador in
      select c.id
      from public.colaboradores c
      join public.tipos_personal tp on tp.id = c.tipo_personal_id
      where c.activo = true
        and tp.nombre = v_bloque.tipo_personal_nombre
        and not exists (
          select 1 from public.solicitudes s
          where s.colaborador_id = c.id
            and s.tipo = 'VACACIONES'
            and s.fecha_inicio = v_bloque.fecha_inicio
            and s.fecha_fin = v_bloque.fecha_fin
        )
    loop
      v_dias := public.dias_habiles_colaborador(v_colaborador.id, v_bloque.fecha_inicio, v_bloque.fecha_fin);

      insert into public.solicitudes (
        colaborador_id, tipo, estado, fecha_inicio, fecha_fin, dias_solicitados, observaciones
      ) values (
        v_colaborador.id,
        'VACACIONES',
        'APROBADA',
        v_bloque.fecha_inicio,
        v_bloque.fecha_fin,
        v_dias,
        'Vacaciones programadas por Dirección General, calendario 2027 (aprobado 31/7/2026).'
      );
    end loop;
  end loop;
end;
$$;
