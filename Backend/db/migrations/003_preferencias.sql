-- Nueva tabla de preferencias confort
CREATE TABLE preferencias_confort (
  id_usuario INT NOT NULL PRIMARY KEY,
  color_hex CHAR(7) NOT NULL DEFAULT '#FFFFFF',
  intensidad_luz TINYINT UNSIGNED NOT NULL DEFAULT 70,
  posicion_cortina TINYINT UNSIGNED NOT NULL DEFAULT 0,
  actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_preferencias_confort_usuario
    FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario)
    ON DELETE CASCADE,
  CONSTRAINT chk_intensidad_luz CHECK (intensidad_luz <= 100),
  CONSTRAINT chk_posicion_cortina CHECK (posicion_cortina <= 100)
);

