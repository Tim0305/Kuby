-- Temperatura preferida (°C) del usuario y la actual del cubículo.
-- Se envía a la ESP32 como sexto valor del tópico "niveles".
ALTER TABLE preferencias_confort
  ADD COLUMN temperatura TINYINT UNSIGNED NOT NULL DEFAULT 24,
  ADD CONSTRAINT chk_temperatura
    CHECK (temperatura BETWEEN 16 AND 30);

ALTER TABLE espacios
  ADD COLUMN temperatura TINYINT UNSIGNED NOT NULL DEFAULT 24,
  ADD CONSTRAINT chk_espacios_temperatura
    CHECK (temperatura BETWEEN 16 AND 30);
