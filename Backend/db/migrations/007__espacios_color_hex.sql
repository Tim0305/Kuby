ALTER TABLE espacios
  ADD COLUMN color_hex CHAR(7) NOT NULL DEFAULT '#FFFFFF',
  ADD CONSTRAINT chk_espacios_color_hex
    CHECK (color_hex REGEXP '^#[0-9A-Fa-f]{6}$');