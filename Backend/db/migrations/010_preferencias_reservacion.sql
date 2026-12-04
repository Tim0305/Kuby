ALTER TABLE preferencias_confort
  ADD COLUMN duracion_preferida_minutos SMALLINT UNSIGNED NULL,
  ADD COLUMN id_espacio_preferido INT NULL,
  ADD CONSTRAINT chk_duracion_preferida_minutos
    CHECK (duracion_preferida_minutos IS NULL OR duracion_preferida_minutos > 0),
  ADD CONSTRAINT fk_preferencias_confort_espacio
    FOREIGN KEY (id_espacio_preferido) REFERENCES espacios(id_espacio)
    ON DELETE SET NULL;
