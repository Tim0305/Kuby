-- Renombrar espacios
UPDATE espacios
SET nombre_espacio = CASE id_espacio
  WHEN 1 THEN 'Cubiculo Alfa 1'
  WHEN 2 THEN 'Cubiculo Alfa 2'
  WHEN 3 THEN 'Cubiculo Alfa 3'
  WHEN 4 THEN 'Cubiculo Alfa 4'
  WHEN 5 THEN 'Cubiculo Alfa 5'
END
WHERE id_espacio IN (1, 2, 3, 4, 5);

-- Restricción
ALTER TABLE espacios
  ADD CONSTRAINT uq_espacios_nombre UNIQUE (nombre_espacio);