ALTER TABLE preferencias_confort
  DROP CONSTRAINT chk_intensidad_luz,
  DROP CONSTRAINT chk_posicion_cortina;

-- Convierte el antiguo 0 al nuevo mínimo permitido.
UPDATE preferencias_confort
SET posicion_cortina = 1
WHERE posicion_cortina < 1;

ALTER TABLE preferencias_confort
  DROP COLUMN intensidad_luz,
  MODIFY COLUMN posicion_cortina TINYINT UNSIGNED NOT NULL DEFAULT 1,
  ADD CONSTRAINT chk_color_hex
    CHECK (color_hex REGEXP '^#[0-9A-Fa-f]{6}$'),
  ADD CONSTRAINT chk_posicion_cortina
    CHECK (posicion_cortina BETWEEN 1 AND 100);