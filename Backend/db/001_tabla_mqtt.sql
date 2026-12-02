CREATE TABLE dispositivos_mqtt (
    id_dispositivo INT AUTO_INCREMENT PRIMARY KEY,
    id_espacio INT NOT NULL UNIQUE,
    mqtt_device_id VARCHAR(32) NOT NULL UNIQUE,
    activo BOOLEAN NOT NULL DEFAULT TRUE,

    CONSTRAINT fk_mqtt_espacio
      FOREIGN KEY (id_espacio)
      REFERENCES espacios(id_espacio)
      ON DELETE CASCADE
);


INSERT INTO dispositivos_mqtt
    (id_espacio, mqtt_device_id)
VALUES
    (1, 'kuby-1'),
    (2, 'kuby-2'),
    (3, 'kuby-3'),
    (4, 'kuby-4'),
    (5, 'kuby-5'),
    (6, 'kuby-6');