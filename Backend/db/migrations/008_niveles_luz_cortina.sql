ALTER TABLE preferencias_confort
  DROP CONSTRAINT chk_posicion_cortina;

ALTER TABLE preferencias_confort
  ADD COLUMN intensidad_luz TINYINT UNSIGNED NOT NULL DEFAULT 70,
  MODIFY COLUMN posicion_cortina TINYINT UNSIGNED NOT NULL DEFAULT 0,
  ADD CONSTRAINT chk_intensidad_luz
    CHECK (intensidad_luz <= 100),
  ADD CONSTRAINT chk_posicion_cortina
    CHECK (posicion_cortina <= 100);

ALTER TABLE espacios
  ADD COLUMN intensidad_luz TINYINT UNSIGNED NOT NULL DEFAULT 70,
  ADD COLUMN posicion_cortina TINYINT UNSIGNED NOT NULL DEFAULT 0,
  ADD CONSTRAINT chk_espacios_intensidad_luz
    CHECK (intensidad_luz <= 100),
  ADD CONSTRAINT chk_espacios_posicion_cortina
    CHECK (posicion_cortina <= 100);