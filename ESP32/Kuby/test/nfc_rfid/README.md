# Prueba NFC/RFID

Prueba independiente de lectura de UID con PN532 en modo I2C y ESP32-S3 N16R8.
Usa los pines de `include/pins.h`:

| PN532 | GPIO del ESP32-S3 |
| --- | --- |
| SDA | 18 |
| SCL | 17 |
| IRQ | 16 |
| RESET | 15 |

Configura los selectores del modulo en modo I2C y conecta GND comun.
Alimenta el modulo segun sus especificaciones.

Desde la carpeta del proyecto:

```sh
pio run -e nfc_rfid
pio run -e nfc_rfid -t upload
pio device monitor -e nfc_rfid
```

El monitor funciona a 115200 baudios. Muestra la deteccion del lector,
su firmware y el UID hexadecimal separado por espacios de tarjetas o etiquetas ISO14443A.
Si el lector no inicia, muestra un mensaje para revisar la conexion.
