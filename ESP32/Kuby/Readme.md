# Firmware modular de Kuby

Origen `Tim0305/Kuby`, rama `master`, commit
`6b0b0aa2b4a2c7124c6db8be0626bd5b35bba15f`.
La [guía general](../../README.md) explica MySQL, el backend, el frontend y Mosquitto.

## Configurar y cargar

1. Completa `include/MqttConfig.h`. Si falta, copia `include/MqttConfig.example.h`.
   Configura el Wi-Fi, la IP y puerto del broker y la cuenta `kuby-1`.
2. Verifica el cableado con `include/pins.h`. Este mapa cambió respecto a la versión anterior.
3. En Mosquitto usa la ACL actualizada del README general.
4. Compila y carga el entorno `kuby` por USB-UART. Sustituye COM6 por el puerto de `pio device list`.

```sh
pio run -e kuby
pio run -e kuby -t upload --upload-port COM6
pio device monitor -e kuby --port COM6
```

El monitor usa **115200 baudios** y terminación LF. El entorno integrado selecciona
USB-UART. En la prueba física de esta rama, Windows identificó el puente CH343 en COM6. Las pruebas independientes
conservan la configuración USB nativa del repositorio.
La carga completa escribe `srmodels.bin` y la tabla `esp_sr_16_kuby.csv`,
con app de 6 MB y modelo de voz en `0xC10000`. La tabla cambia respecto al firmware
anterior, por lo que deben respaldarse los datos de flash que necesiten conservar.

## Qué hace cada módulo

```text
src/
├── main.cpp                  Inicialización y ejecución de los módulos
├── Kuby.h/.cpp               Estado global y últimas lecturas
├── config.h                  Tiempos, parámetros y configuración local
├── comandos_voz.h            Frases en inglés y acciones
├── sensores/                 DHT11 y lector NFC PN532
├── actuadores/               Seguro, cortina, tira, LED de estado y buzzer
├── comunicacion/             Wi-Fi, MQTT, solicitudes y reconocimiento de voz
├── interfaz/                 Menú OLED y encoder
└── logica/                   Acceso, reservación y comandos
```

Las funciones de cada componente se mantienen en su par .h/.cpp. El backend valida
las credenciales y horarios. Las respuestas fijas de prueba de GitHub se sustituyeron
por solicitudes MQTT con identificador, respuesta correlacionada y espera de cinco segundos.

| Componente | GPIO |
| --- | --- |
| DHT11 | 21 |
| WS2812 de cinco píxeles | 1 |
| ULN2003 IN1–IN4 para 28BYJ48 | 4, 5, 6, 7 |
| Servo del seguro | 39 |
| PN532 SDA, SCL, IRQ, RESET | 18, 17, 16, 15 |
| OLED SDA, SCL | 47, 2 |
| Encoder SW, DT, CLK | 8, 9, 10 |
| INMP441 SD, WS, SCK | 11, 12, 13 |
| Buzzer | 14 |
| LED de estado R, G, B | 40, 41, 42 |

El PN532 usa Wire y la OLED usa Wire1. El módulo de cámara tiene GPIO compartidos
con este montaje. Usa su entorno y cableado propios al probarla.

## Flujo con el backend

- La temperatura y humedad se leen cada dos segundos y se publican cada minuto.
- El backend sincroniza disponible, reservado y ocupado cada cinco segundos y al reconectar.
- Disponible y tarjeta activa: el nodo pide las horas libres. La OLED ofrece hasta
  tres opciones, de 1 a 3 horas. El encoder permite elegir y confirmar.
- El backend comprueba el horario en una transacción, crea la reserva activa,
  registra el acceso y responde. Al aprobarse se abre el seguro y suena el buzzer.
- Reservado y tarjeta activa con reserva vigente: el backend valida el acceso y
  registra el intento. La aprobación abre el seguro.
- Ocupado: se ignoran las tarjetas y se habilita la voz con la palabra `Hi ESP`.
- El fin de horario o cancelación cambia el estado en la siguiente sincronización.
  El seguro se cierra cuando llega una reserva nueva, según el comportamiento de GitHub.

El PN532 imprime un UID compacto como `04A1BC2D`. Registra ese valor en
`credenciales_rfid.uid_tarjeta`. El backend también reconoce variantes hexadecimales
con dos puntos, guiones o espacios, si corresponden a una única tarjeta.

## MQTT

Todos los temas empiezan con `kuby/<MQTT_DEVICE_ID>/`.

| Tema | Mensaje |
| --- | --- |
| `telemetria` | JSON con `temperatura` y `humedad` |
| `auth/solicitud` | `<id> <UID>` |
| `auth/respuesta/<id>` | `ok`, `denegado` o `error` |
| `disponibilidad/solicitud` | `<id> <UID>` |
| `disponibilidad/respuesta/<id>` | `1 2 3`, lista vacía, `denegado` o `error` |
| `reservacion/solicitud` | `<id> <UID> <horas>` |
| `reservacion/respuesta/<id>` | `ok`, `denegado` o `error` |
| `niveles` | `<luz> <cortina>`, cada uno de 0 a 100 |
| `rgb`, `brillo`, `cortina` | `255 120 0`, `50`, `67` |
| `estado`, `reservado` | `disponible` o `ocupado`, y `true` o `false` |
| `estado/solicitud` | Solicita el estado tras conectar el ESP32 |

Las respuestas de solicitudes se aceptan únicamente para el identificador pendiente.
El backend mantiene una caché temporal para responder a repeticiones sin duplicar
reservas durante el mismo proceso. Las reservas que se crean o cambian desde la web
comparten el bloqueo del cubículo con las creadas desde la OLED.

## Prueba por serial

```text
auth 04A1BC2D
rgb 0 0 255
brillo 50
niveles 60 67
motor banco
cortina cero
```

La tira aplica el color y brillo a todos sus píxeles, como en GitHub.
Para el motor, `motor banco` referencia la posición actual con el motor desacoplado
de la cortina. El 100 % equivale a 2048 pasos completos nominales y el 67 %
solicita 1372 pasos completos.
Para la cortina instalada, mide su recorrido, guarda el valor equivalente en
semipasos en `S3_CURTAIN_STEPS` de `MqttConfig.h` y envía `cortina cero` con la
cortina cerrada tras cada arranque. El controlador nuevo divide ese valor entre dos.
`S3_CURTAIN_REVERSE` permite invertir el sentido.

## Voz y menú

Las frases están en `src/comandos_voz.h`. Con el cubículo ocupado, di `Hi ESP` y
después una frase, como `Turn off the light` u `Open the curtains`.
ESP_SR pausa la escucha cuando el cubículo vuelve a disponible o reservado.
La animación de la tira indica cuándo escucha un comando. La OLED se apaga tras
diez segundos sin actividad y cancela la selección pendiente de horas.

## Pruebas independientes

La tabla enumera los entornos declarados en `platformio.ini`. Las variantes archivadas en `test/camara_web` y `test/camara_esp_video` conservan el código y las notas de sus proyectos originales. Para la prueba de cámara configurada en esta rama usa `pio run -e camara`.

| Entorno | Prueba |
| --- | --- |
| `dht` | Sensor DHT11 |
| `leds`, `led_rgb`, `buzzer` | Tira, LED RGB y zumbador |
| `stepper`, `servo` | Motores |
| `nfc_rfid` | PN532 |
| `display`, `encoder`, `menu` | OLED y encoder |
| `microfono` | Reconocimiento de voz aislado |
| `camara` | Cámara, detección de caras y QR |

Cada entorno ejecuta su propio programa. Las tareas de VS Code tienen rutas
compatibles con Windows y el entorno `kuby` es el predeterminado.
