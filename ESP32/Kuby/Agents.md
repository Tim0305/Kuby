# Agents.md: guia para trabajar en el firmware Kuby

Cubiculo automatizado con ESP32-S3 N16R8 (PlatformIO + Arduino-ESP32 3.x).
La documentacion completa para personas esta en `Readme.md`.

## Reglas del proyecto

- **No modificar `test/`.** Cada carpeta es una prueba de un componente que ya
  funciona, con su propio entorno en `platformio.ini`.
- **En `platformio.ini` solo se modifica el entorno `[env:kuby]`.** No tocar
  `[env]`, `[env:esp32n16r8]` ni los entornos de las pruebas.
- El programa final vive en `src/` y se compila con `pio run -e kuby`.
- Usar siempre los pines de `include/pins.h`. No definir pines en otro lado.
- Funciones, variables, constantes y tipos en **ingles** (`moveCurtain()`,
  `kuby.curtainLevel`, `LOCK_OPEN_DEGREES`). Nombres de archivo, comentarios y
  mensajes de Serial/OLED en espanol. Los textos de MQTT (`"ocupado"`,
  `"telemetria"`...) no se traducen: los usa el backend.
- Codigo simple y facil de leer: funciones cortas, sin clases
  complejas, plantillas ni punteros innecesarios. Comentarios en espanol.
- Nada bloqueante en `loop()`: usar `millis()` en lugar de `delay()` largos.
- Documentar todo cambio en `Readme.md`.

## Requisitos funcionales

1. Leer temperatura y humedad (DHT11) continuamente; enviar por MQTT cada minuto.
2. Estado `kuby.status` (`enum class KubyStatus`: `AVAILABLE`, `RESERVED`,
   `OCCUPIED`): LED RGB verde = disponible, rojo = reservado u ocupado.
3. `RESERVED` lo activa el backend por MQTT (`estado reservado`): hay una
   reservacion en este momento y el cubiculo no esta disponible.
4. Al acercar una tarjeta NFC: si esta reservado, enviar una solicitud de acceso
   (MQTT); si esta disponible, pedir las horas libres para reservar en la OLED.
5. Si el acceso o la reservacion se aprueban, mover el servo a 180° (abrir el
   seguro/candado) y marcar el cubiculo como ocupado. El seguro no se cierra solo:
   lo cierra `estado reservado` si el cubiculo no esta ocupado.
6. Recibir comandos para el color RGB / brillo de la tira LED y el porcentaje de
   la cortina (motor a pasos).
7. Comandos de voz definidos en un archivo `.h` aparte (`src/comandos_voz.h`).
   Solo con el cubiculo `OCCUPIED`; palabra de activacion "Hi ESP" (fija del
   modelo), animacion en la tira LED y varios comandos hasta el timeout.
8. OLED + encoder (pruebas `display` + `encoder` = `menu`): con el cubiculo
   disponible, lista de horas -> Confirmar/Regresar -> crear reservacion. Se
   apaga tras 10 s sin usar el encoder y cancela la reservacion en curso.

## Arquitectura de `src/`

- Subcarpetas: `sensores/`, `actuadores/`, `comunicacion/`, `logica/`,
  `interfaz/`. En la raiz solo `main.cpp`, `Kuby.h/.cpp`, `config.h` y
  `comandos_voz.h` (a proposito, para editar las frases facil).
- Includes: el `.h` propio y los de la misma carpeta van cortos
  (`#include "seguro.h"` desde `actuadores/`); los de otra carpeta, con ruta
  desde `src/` (`#include "logica/acceso.h"`). Los de la raiz de `src/`
  (`Kuby.h`, `config.h`, `comandos_voz.h`) y `pins.h` van siempre cortos. La
  ruta desde `src/` funciona por el `-I src` de `[env:kuby]`.
- `main.cpp`: solo llama `initX()` en `setup()` y `updateX()` en `loop()`.
- Un modulo por componente, cada uno con `.h` (funciones publicas) y `.cpp`
  (variables `static` privadas).
- `Kuby.h`: struct `Kuby` y la variable global `kuby` (declarada con `extern`
  en `Kuby.h`, creada una sola vez en `Kuby.cpp`) con todas las banderas y valores.
- `comunicacion/peticiones.cpp`: todas las peticiones al backend. `get...Request`
  pide datos (`getAccessRequest`, `getAvailableHoursRequest`) y `send...Request`
  envia datos (`sendReservationRequest`, `sendReadingRequest`). Por ahora estan
  hardcoded (sin MQTT) y responden al instante, por eso `acceso.cpp` cambia su
  estado ANTES de llamarlas. Despues se cambia cada funcion por MQTT.
  `conexion_mqtt.cpp` solo maneja la conexion, publica y recibe comandos.
- `config.h`: constantes ajustables, incluidos Wi-Fi y MQTT (`WIFI_SSID`,
  `MQTT_HOST`, `MQTT_DEVICE_ID`...). Se sube a git con las contrasenas (proyecto escolar).
- `comunicacion/topicos_mqtt.h`: nombres de los topicos MQTT.
- `logica/cubiculo.cpp`: TODAS las acciones que juntan modulos o cambian
  `kuby.status` (`letUserIn`, `rejectUser`, `setCubicleStatus`,
  `setLightColor`, `setLightBrightness`, `setCurtainLevel`). Es el unico archivo
  que llama a los actuadores (seguro, buzzer, tira LED, cortina) y escribe
  `kuby.status`. `comandos.cpp`, `acceso.cpp` y `voz.cpp` solo detectan que paso
  y llaman una de estas; las respuestas MQTT pasan por `acceso.cpp`.
- `logica/comandos.cpp`: `executeCommand(nombre, valor)` es la unica entrada para
  cambiar el cubiculo desde MQTT y desde el monitor serial.
- `comandos_voz.h`: tabla `VOICE_COMMANDS[]` {frase en ingles, accion, valor}.

Al agregar un componente: crear `nombre.h` / `nombre.cpp` en la subcarpeta
que corresponda, llamar
`initName()` y `updateName()` desde `main.cpp`, agregar la biblioteca a
`[env:kuby]` y documentarlo en `Readme.md`.

## Detalles tecnicos importantes

- PN532 en `Wire` (SDA 18, SCL 17); OLED en `Wire1` (`I2C_TWO`, SDA 47, SCL 2).
- ESP_SR necesita PSRAM y la particion `model`. La tabla `esp_sr_16_kuby.csv`
  (en la raiz, junto a `platformio.ini`) da 6 MB a la app y deja `model` en
  `0xC10000`. Su nombre debe empezar con `esp_sr_16` para que PlatformIO cargue
  `srmodels.bin`.
- El callback de ESP_SR corre en otra tarea: solo guarda el evento (wake word,
  comando o timeout) y `updateVoiceCommands()` lo procesa en `loop()`, incluidos
  los `ESP_SR.setMode()`, `pause()` y `resume()`.
- La animacion de la tira (`startListeningAnimation()`) no toca `kuby`: al
  terminar, `stopListeningAnimation()` vuelve a mostrar el color y brillo guardados.
- No usar `ESP32Servo` en `[env:kuby]`: su driver MCPWM viejo choca con FastLED y
  la ESP32 se reinicia al arrancar. El servo se mueve con `ledcAttach`/`ledcWrite`
  (`SERVO_FREQUENCY`, `SERVO_RESOLUTION` y pulsos
  `LOCK_SERVO_MIN_PULSE_US`-`LOCK_SERVO_MAX_PULSE_US`, todo en `config.h`).
- La cortina da un paso por vuelta de `loop()` y apaga las bobinas al llegar.
- El buzzer usa `tone()` con duracion (no bloquea) y `updateBuzzer()` toca el
  segundo pitido del rechazo con `millis()`. Unico `delay()`: 1.5 s en `setup()`.
- NFC por IRQ (GPIO 16): `startPassiveTargetIDDetection()` y, cuando el pin baja,
  `readDetectedPassiveTargetID()`. No usar `readPassiveTargetID()` (bloquea).
  Si `startPassiveTargetIDDetection()` devuelve true (la tarjeta seguia sobre el
  lector), el IRQ ya no baja: `cardWaiting` obliga a leerla, o el lector se traba.
- Tarjetas solo se procesan con el cubiculo disponible o reservado; con ocupado se
  descartan. Al aprobar el acceso o la reservacion: `status = OCCUPIED`.
- `estado disponible/reservado/ocupado` es el unico comando de estado.
  `estado reservado` se ignora con el cubiculo `OCCUPIED`.
- La camara no se integra: sus pines chocan con los de `pins.h`.

## Pendientes

- Topicos MQTT definitivos con el backend (`Backend/src/services/mqtt.ts`).
  Hoy coinciden `telemetria`, `auth/solicitud`, `auth/respuesta/<id>` y
  `niveles`; `rgb`, `brillo`, `cortina` y `estado` son nuevos.
- El backend debe implementar `disponibilidad/solicitud` -> `disponibilidad/respuesta/<id>`
  (`"1 2 3"`, `denegado` o `error`) y `reservacion/solicitud` (`<id> <UID> <horas>`) ->
  `reservacion/respuesta/<id>` (`ok`/`denegado`/`error`).
- Definir cuando se vuelve a cerrar el seguro (hoy solo con `estado reservado`).
- El backend responde `ok`/`denegado`/`error`; `parseRequestResult()` lo convierte en
  `RequestResult` (`APPROVED`, `DENIED`, `SERVER_ERROR`). `true` tambien es aprobado.
- Calibrar `CURTAIN_FULL_STEPS` con la cortina real.
- Definir como se libera el cubiculo (hoy: backend envia `estado disponible`).
