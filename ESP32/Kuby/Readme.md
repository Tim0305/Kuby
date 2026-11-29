# Kuby: firmware del cubiculo automatizado

Firmware para ESP32-S3 N16R8 (16 MB flash, 8 MB PSRAM) hecho con PlatformIO y
Arduino. Junta en un solo programa todas las pruebas de `test/` (excepto la
camara, ver abajo).

## Que hace

| Funcion | Comportamiento |
| --- | --- |
| Temperatura y humedad | El DHT11 se lee cada 2 s y `sendReadingRequest()` se llama **cada minuto**. Por ahora solo imprime la lectura en el monitor serial (hardcoded). |
| Estado del cubiculo | `kuby.status` (`KubyStatus::AVAILABLE`, `RESERVED` u `OCCUPIED`). LED RGB **verde** = disponible, **rojo** = reservado u ocupado. |
| Reservacion | El backend envia `reservado true` por MQTT: el estado pasa a `RESERVED` y se cierra el seguro. Si el cubiculo esta ocupado, se ignora. |
| Tarjeta NFC | **Reservado:** se envia una solicitud de acceso con el UID; si se aprueba, pasa de reservado a **ocupado**. **Disponible:** se piden las horas libres y el usuario reserva en la OLED (ver "Reservar en el cubiculo"). **Ocupado:** las tarjetas se ignoran. |
| Seguro (servo) | Candado del cubiculo. Se abre (180°) cuando el acceso o la reservacion se aprueban y el cubiculo pasa a **ocupado**. No se cierra solo: lo cierra una reservacion nueva (`reservado true`). |
| Tira LED | Recibe color RGB y brillo (0-100 %) por MQTT o por voz. |
| Cortina | El motor a pasos mueve la cortina a un porcentaje (0 % cerrada, 100 % abierta). |
| Comandos de voz | Microfono INMP441 + ESP_SR, sin internet. Solo con el cubiculo ocupado: se dice **"Hi ESP"**, la tira LED muestra una animacion y se pueden decir varios comandos. Frases en `src/comandos_voz.h`. |
| Pantalla y encoder | Interfaz para reservar cuando el cubiculo esta disponible. Apagada hasta que se usa; se apaga tras 10 s sin usar el encoder. |
| Buzzer | Un pitido = acceso aceptado, dos pitidos = rechazado. |

## Compilar y cargar

```sh
pio run -e kuby                 # compilar
pio run -e kuby -t upload       # cargar (incluye el modelo de voz)
pio device monitor -e kuby      # monitor serial a 115200
```

Antes de cargar, configura la red:

1. En `src/config.h`, llena `WIFI_SSID`, `WIFI_PASSWORD`, `MQTT_HOST`,
   `MQTT_PORT`, `MQTT_USER`, `MQTT_PASSWORD` y `MQTT_DEVICE_ID`.
2. `MQTT_DEVICE_ID` debe ser igual al `MQTT_DEVICE_ID` de `Backend/.env`.

`config.h` se sube a git con las contrasenas: no uses contrasenas importantes.

Sin esa configuracion el cubiculo funciona igual, pero sin red.

## Estructura de `src/`

Cada componente esta en su propio par `.h` / `.cpp`. `main.cpp` solo los inicia
en `setup()` (`initX()`) y los llama en `loop()` (`updateX()`). Ningun modulo usa
`delay()` largo, para que todo funcione al mismo tiempo.

Los modulos estan agrupados en subcarpetas. En la raiz de `src/` quedan
`main.cpp`, `Kuby.h/.cpp` y `config.h`, porque los usan todos, y
`comandos_voz.h`, para encontrar facil la tabla de frases y editarla.

```
src/
├── main.cpp, Kuby.h/.cpp, config.h, comandos_voz.h
├── sensores/       sensor_ambiente, lector_nfc
├── actuadores/     seguro, cortina, tira_led, led_estado, buzzer
├── comunicacion/   conexion_mqtt, peticiones, topicos_mqtt, voz
├── logica/         acceso, comandos
└── interfaz/       menu
```

Regla para los `#include`:

- El `.h` propio y los de la misma carpeta van sin ruta: desde
  `actuadores/seguro.cpp` se escribe `#include "seguro.h"`.
- Los de otra carpeta llevan la ruta desde `src/`: `#include "logica/acceso.h"`
  (funciona por el `-I src` de `platformio.ini`).
- Los archivos de la raiz de `src/` (`Kuby.h`, `config.h`, `comandos_voz.h`) y
  `pins.h` siempre van sin ruta.

Funciones, variables, constantes y tipos estan en ingles (`moveCurtain()`,
`kuby.curtainLevel`, `LOCK_OPEN_DEGREES`...). Los nombres de archivo, los
comentarios y los mensajes del monitor serial y de la OLED estan en espanol. Los
textos de MQTT (`"ocupado"`, `"telemetria"`...) siguen en espanol porque los usa
el backend.

| Archivo | Contenido |
| --- | --- |
| `main.cpp` | `setup()` y `loop()`. |
| `config.h` | Tiempos y valores ajustables (intervalos, pasos de la cortina, servo, etc.). |
| `Kuby.h/.cpp` | Estado global del cubiculo: struct `Kuby` y variable `kuby` (`status`, lecturas, luz, cortina). |
| `sensores/sensor_ambiente.h/.cpp` | DHT11: lee temperatura y humedad y las guarda en `kuby`. |
| `actuadores/led_estado.h/.cpp` | LED RGB de estado (verde / rojo). |
| `actuadores/tira_led.h/.cpp` | Tira WS2812 (FastLED): color, brillo y animacion de "escuchando". |
| `actuadores/cortina.h/.cpp` | Motor a pasos (un paso por vuelta de `loop()`). |
| `actuadores/seguro.h/.cpp` | Servo del seguro (candado) con LEDC, sin biblioteca: `openLock()` / `closeLock()`. |
| `actuadores/buzzer.h/.cpp` | Sonidos de aceptado / rechazado. Sin `delay()`: el segundo pitido lo toca `updateBuzzer()`. |
| `sensores/lector_nfc.h/.cpp` | PN532 por I2C (`Wire`) con el pin IRQ: no bloquea `loop()`. Devuelve el UID en hexadecimal. |
| `logica/acceso.h/.cpp` | Logica de la tarjeta: acceso con reservacion o reservar en el momento, y abrir el seguro. |
| `comunicacion/conexion_mqtt.h/.cpp` | Wi-Fi, MQTT, publicaciones y suscripciones. `isTimeToSendReading()` decide cuando enviar la telemetria (cada `DHT_SEND_INTERVAL_MS`). |
| `comunicacion/peticiones.h/.cpp` | **Todas las peticiones al backend**: `getAccessRequest`, `getAvailableHoursRequest`, `sendReservationRequest`, `sendReadingRequest`. Por ahora con respuestas hardcoded. |
| `comunicacion/topicos_mqtt.h` | Nombres de todos los topicos MQTT. |
| `logica/comandos.h/.cpp` | Ejecuta comandos `<nombre> <valor>` que llegan por MQTT o por el monitor serial. |
| `comandos_voz.h` | **Tabla de comandos de voz** (en la raiz de `src/`). |
| `comunicacion/voz.h/.cpp` | Microfono INMP441 y ESP_SR: palabra de activacion, comandos y pausa cuando el cubiculo no esta ocupado. |
| `interfaz/menu.h/.cpp` | OLED SSD1306 (`Wire1`) y encoder: lista de horas, confirmacion y mensajes. |

Otros archivos:

- `include/pins.h`: todos los pines (no se modifico).
- `esp_sr_16_kuby.csv`: tabla de particiones del entorno `kuby` (ver abajo).

## MQTT (PENDIENTE de confirmar con el backend)

Todos los topicos empiezan con `kuby/<MQTT_DEVICE_ID>/`. Se cambian en
`src/comunicacion/topicos_mqtt.h`. Los de telemetria, solicitud y `niveles` ya coinciden con
`Backend/src/services/mqtt.ts`; los demas son nuevos y el backend todavia no los
publica.

| Topico | Direccion | Mensaje |
| --- | --- | --- |
| `telemetria` | ESP32 -> backend | `{"temperatura":24.0,"humedad":50.0}` cada minuto |
| `auth/solicitud` | ESP32 -> backend | `<idSolicitud> <UID>`, por ejemplo `a1b2c3d4e5f60718 04A1B2C3` |
| `auth/respuesta/<idSolicitud>` | backend -> ESP32 | `ok` / `denegado` / `error` (tambien acepta `true` / `false`) |
| `disponibilidad/solicitud` | ESP32 -> backend | `<idSolicitud> <UID>`: horas libres desde ahora |
| `disponibilidad/respuesta/<idSolicitud>` | backend -> ESP32 | Horas separadas por espacio, por ejemplo `1 2 3` (1 a 24, maximo 8 opciones), `denegado` si la credencial no es valida o `error` |
| `reservacion/solicitud` | ESP32 -> backend | `<idSolicitud> <UID> <horas>`: crear la reservacion desde ahora |
| `reservacion/respuesta/<idSolicitud>` | backend -> ESP32 | `ok` / `denegado` / `error` |
| `rgb` | backend -> ESP32 | `255 120 0` (si la luz estaba apagada, se enciende al 100 %) |
| `brillo` | backend -> ESP32 | `0` a `100` |
| `cortina` | backend -> ESP32 | `0` a `100` |
| `niveles` | backend -> ESP32 | `<luz> <cortina>`, formato actual del backend |
| `estado` | backend -> ESP32 | `disponible` / `ocupado` |
| `reservado` | backend -> ESP32 | `true` / `false`. `true` cierra el seguro si el cubiculo no esta ocupado |

Resultados (`RequestResult` en `peticiones.h`): `ok`/`true` = aprobado; `error` =
fallo del backend (la OLED muestra "Error del servidor"); cualquier otro texto =
denegado. Si no llega una respuesta en 5 s, la solicitud se cancela con dos pitidos.

El backend todavia no tiene `disponibilidad/*` ni `reservacion/*`. Cuando cree
una reservacion desde `reservacion/solicitud`, no hace falta que envie
`reservado true`: la ESP32 ya marco el cubiculo como ocupado.

## Estados del cubiculo

| Estado | LED | Al acercar la tarjeta | Como se llega |
| --- | --- | --- | --- |
| `AVAILABLE` | Verde | Menu de horas en la OLED | Al encender, `estado disponible` o `reservado false` |
| `RESERVED` | Rojo | Solicitud de acceso; si se aprueba, abre el seguro | `reservado true` (si no esta ocupado). Cierra el seguro |
| `OCCUPIED` | Rojo | Se ignora | Acceso o reservacion aprobados, o `estado ocupado` |

## Probar sin backend

### Peticiones hardcoded

Por ahora `comunicacion/peticiones.cpp` no usa MQTT: cada funcion responde con
un valor fijo en el mismo momento, sin Wi-Fi ni backend.

| Funcion | Tipo | Respuesta fija |
| --- | --- | --- |
| `getAccessRequest(uid)` | Pide si la tarjeta puede entrar (cubiculo reservado) | `RequestResult::APPROVED` |
| `getAvailableHoursRequest(uid)` | Pide las horas libres | `"1 2 3"` |
| `sendReservationRequest(uid, horas)` | Envia la reservacion | `RequestResult::APPROVED` |
| `sendReadingRequest(temp, hum)` | Envia la telemetria | Solo la imprime |

Para probar otros casos, cambia el valor fijo de la funcion (`DENIED`,
`SERVER_ERROR`, `"denegado"`, `"error"` o `""`). Cada funcion tiene un comentario
con el topico MQTT que debe usar cuando se cambie por la logica real.

### Monitor serial


Los mismos comandos de MQTT se pueden escribir en el monitor serial como
`<nombre> <valor>`:

```text
reservado true      -> marca el cubiculo como reservado
estado ocupado      -> LED rojo
estado disponible   -> LED verde
rgb 0 0 255         -> tira LED azul
brillo 50           -> tira LED al 50 %
cortina 100         -> abre la cortina
niveles 75 20       -> luz 75 %, cortina 20 %
```

## Comandos de voz

Estan en `src/comandos_voz.h`. Para agregar uno, agrega una linea a la tabla:

```cpp
{"Open the curtains", VOICE_CURTAIN, 100},
```

| Frase (en ingles) | Accion |
| --- | --- |
| Turn off the light | Brillo 0 % |
| Set brightness to low | Brillo 25 % |
| Set brightness to medium | Brillo 50 % |
| Set brightness to high | Brillo 75 % |
| Set maximum brightness | Brillo 100 % |
| Open the curtains | Cortina 100 % |
| Close the curtains | Cortina 0 % |
| Open the curtains halfway | Cortina 50 % |

Las frases deben estar en ingles (modelo MultiNet de ESP_SR). Si falta PSRAM o la
particion `model`, la voz se desactiva y lo demas sigue funcionando.

### Como se usa

1. La voz **solo funciona con el cubiculo `OCCUPIED`**. En los otros estados
   ESP_SR esta en pausa (`ESP_SR.pause()`) y no escucha.
2. Se dice la palabra de activacion **"Hi ESP"**. Es fija: viene en el modelo
   `wn9_hiesp` de `srmodels.bin` y no se puede cambiar desde `comandos_voz.h`
   (una palabra propia necesita un modelo entrenado por Espressif).
3. La tira LED muestra una animacion "escuchando" (estilo Alexa): fondo azul
   tenue y un punto cian que va y viene (`LISTENING_FRAME_MS`,
   `LISTENING_BRIGHTNESS` en `config.h`).
4. Se pueden decir **varios comandos seguidos** sin repetir "Hi ESP". Despues de
   cada comando se sigue escuchando.
5. Tras ~6 s sin reconocer un comando (timeout de 5.76 s de ESP_SR), la
   animacion termina, la tira regresa al color y brillo configurados y se vuelve
   a esperar "Hi ESP".

Mientras dura la animacion, los cambios de luz (por voz o MQTT) se guardan y se
ven al terminar. Por ejemplo, "Turn off the light" apaga la tira cuando termina
la animacion. La cortina si se mueve de inmediato.

## Reservar en el cubiculo (OLED + encoder)

Cuando el cubiculo esta disponible (LED verde):

1. El usuario acerca su credencial. La ESP32 publica `disponibilidad/solicitud`
   y la OLED muestra "Consultando...".
2. El backend responde con las horas libres (`1 2 3`). La OLED muestra la lista
   "Horas disponibles"; girar el encoder cambia la opcion y presionar la elige.
3. Aparece "Reservar N horas?" con **Confirmar** y **Regresar**. Girar cambia
   entre las dos; Regresar vuelve a la lista.
4. Confirmar publica `reservacion/solicitud`. Si el backend responde `ok`, se
   abre el seguro, el cubiculo pasa a ocupado y la OLED muestra "Cubiculo abierto".

La pantalla se apaga tras 10 s sin girar ni presionar el encoder
(`SCREEN_IDLE_TIMEOUT_MS`). Si se apaga en la lista o en la confirmacion, la
reservacion se cancela. Mientras el usuario elige, no se leen otras tarjetas.

## Notas y ajustes

- **Cortina:** al encender se asume que esta cerrada (0 %). Ajusta
  `CURTAIN_FULL_STEPS` en `src/config.h` midiendo la cortina real.
- **Seguro:** `LOCK_OPEN_DEGREES` y `LOCK_CLOSED_DEGREES` en `src/config.h`. Por
  ahora no se cierra solo.
- **Ocupado -> disponible:** la ESP32 marca el cubiculo como ocupado al abrir el
  seguro. Para liberarlo, el backend debe enviar `estado disponible`.
- **NFC con IRQ:** el PN532 busca tarjetas por su cuenta y baja el pin IRQ
  (GPIO 16, `PN532_IRQ_PIN`) cuando encuentra una. `readCard()` solo revisa ese
  pin, asi que no detiene `loop()`. Al leer una tarjeta se vuelve a activar la
  busqueda, que puede tardar ~100 ms (solo en ese momento). Si el cable IRQ no
  esta conectado, no se detecta ninguna tarjeta. Las tarjetas que llegan con el
  cubiculo ocupado o con una reservacion en curso se leen y se descartan, para
  que no se procesen despues.
- **Misma tarjeta:** mientras una tarjeta esta sobre el lector, el PN532 la
  detecta una y otra vez; se ignora hasta que deja de verse durante
  `CARD_REMOVED_TIME_MS` (1 s). Para volver a usarla hay que retirarla un momento.
- **I2C:** el PN532 usa `Wire` (GPIO 18/17) y la OLED usa `Wire1` (GPIO 47/2),
  asi no chocan.
- **Camara:** no se incluye. Sus pines (`test/camara/camera_pins.h`) chocan con el
  NFC, el motor, el encoder y el microfono de `pins.h`.

## Cambios en `platformio.ini` (solo el entorno `kuby`)

- `board_build.partitions = esp_sr_16_kuby.csv`: con Wi-Fi, voz y todas las
  bibliotecas el programa pesa ~3.3 MB y no cabe en la app de 3 MB de
  `esp_sr_16.csv`. `esp_sr_16_kuby.csv` es igual pero sin OTA (una sola app de
  6 MB) y deja el modelo de voz en `0xC10000`. El nombre debe empezar con
  `esp_sr_16` para que PlatformIO cargue `srmodels.bin` automaticamente, y por
  eso el archivo esta junto a `platformio.ini`.
- `build_flags` agrega `-I src` (ademas de los flags de `env:esp32n16r8`).
  Como `src_dir = .`, PlatformIO no busca headers en `src/`; con esto los
  modulos se incluyen como `#include "actuadores/seguro.h"`.
- Se quito `ESP32Servo` (el servo se mueve con LEDC en `actuadores/seguro.cpp`).
  ESP32Servo usa el driver MCPWM viejo de ESP-IDF y FastLED 3.10.10 usa el nuevo;
  juntos, la ESP32 se reinicia al arrancar con
  `mcpwm(legacy): CONFLICT! driver_ng is not allowed to be used with the legacy driver`.
  `test/servo` sigue usando ESP32Servo porque ahi no hay FastLED.
- Bibliotecas: se agregaron `ESP32Encoder`, el driver de la OLED SSD1306 y
  `PubSubClient`; se quito `ESP32RotaryEncoder` (no se usaba; el menu usa
  `ESP32Encoder`, igual que `test/menu`).

Tambien se borraron `src/SensorBN.cpp` (sensor que ya no esta en `pins.h`) y
`src/main_antiguo.txt` (version vieja con conflictos de merge). Siguen en el
historial de git.

## Mensajes de arranque

Cada `initX()` imprime su propia linea en el monitor serial al terminar
(`NFC                 [Listo]`) o un mensaje de error si algo falla (por ejemplo,
`NFC: el PN532 no responde...`). `setup()` en `main.cpp` solo llama a las
funciones `init`.
