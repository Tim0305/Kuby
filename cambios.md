# Cambios de Kuby-Integrado respecto a master

Esta rama reúne la versión probada en la PC, la Raspberry Pi y el ESP32-S3. La referencia de comparación es [master en `6b0b0aa`](https://github.com/Tim0305/Kuby/commit/6b0b0aa2b4a2c7124c6db8be0626bd5b35bba15f). El inventario cubre 69 archivos (13 añadidos, 47 modificados y 9 retirados).

## Qué cambia para quien usa Kuby

| Flujo | En master | En Kuby-Integrado |
| --- | --- | --- |
| Entrada a una reserva web | El check-in web por QR registra la llegada. La validación de acceso requiere ese paso para una reserva creada. | Una credencial válida y una reserva vigente permiten la entrada. El backend activa la reserva y registra el intento. Una reserva creada puede liberarse tras diez minutos sin entrada. |
| Reserva desde el cubículo | El firmware simula la disponibilidad y la aprobación. | Con una tarjeta activa, la OLED consulta las duraciones libres de una a tres horas. Al confirmar, el backend vuelve a comprobar el horario y registra la reserva activa y el acceso en una transacción. |
| Iluminación | La interfaz ofrece un selector de iluminación asociado a una reserva. | En **Condiciones**, las cuentas `admin` y `superadmin` pueden enviar luz y cortina de 0 a 100 al cubículo configurado. HTTP 202 confirma la publicación en MQTT. |
| Telemetría | El firmware modular imprime las lecturas de prueba por serie. | El nodo publica temperatura y humedad del DHT11 por MQTT cada minuto que tenga una lectura válida y conexión. El backend las guarda en MySQL. |

## Backend y base de datos

- Las solicitudes MQTT de acceso, disponibilidad y reserva comparten un identificador de 16 dígitos hexadecimales con su respuesta. El backend recuerda hasta 500 respuestas durante un minuto por proceso para atender reintentos.
- La web y el nodo usan un bloqueo transaccional por cubículo al crear o reprogramar reservas. La búsqueda RFID acepta un UID de cuatro o siete bytes compacto o con separadores si identifica una única tarjeta.
- El backend comprueba el estado cada cinco segundos y fuerza su publicación al reconectar el nodo. La combinación de los temas `estado` y `reservado` distingue disponible, reservado y ocupado.
- La versión integrada usa el volcado V2 de `master`. El flujo de check-in por QR de `master` queda fuera de la rama, junto con su migración, la ventana configurable de llegada, el generador de QR por cubículo, el endpoint de confirmación y la propiedad `check_in_en`. El historial admite los métodos de acceso que ya contemplaba el esquema.
- El backend prescinde del paquete `qrcode`, sus tipos y la variable `FRONTEND_URL`. La plantilla conserva las variables de MySQL, sesión y MQTT. El comando de comprobación del backend es `npx tsc --noEmit`. El paquete integrado no define una suite ejecutable mediante `npm test`.

## Frontend

- **Condiciones** consulta la conexión del dispositivo y envía los niveles desde el cubículo asociado a `MQTT_SPACE_ID`. La UI distingue la publicación del comando de su aplicación física.
- El cliente REST, la navegación después del inicio de sesión y las pantallas de cubículos y reservas se ajustan al flujo de acceso de esta rama. Se retiran la página de check-in, la descarga de QR, la configuración de la ventana de llegada y el selector de color por reserva. Las pruebas de API y navegador cubren el flujo integrado.

## ESP32 y pruebas de periféricos

- El entorno `kuby` usa la consola USB-UART a 115200 baudios. El firmware carga las credenciales de un archivo local ignorado por Git. La plantilla permite compilar y describe los ajustes de la tira y del motor. Se actualizaron las tareas de PlatformIO para Windows.
- El nodo reemplaza las aprobaciones fijas por solicitudes MQTT con respuesta correlacionada y vencimiento de cinco segundos. Al conectarse pide el estado del cubículo. El lector PN532 valida la longitud del UID y el comando serial `auth` permite probar el flujo desde el banco.
- El comando `niveles` aplica luz y cortina. Para el motor desacoplado, `motor banco` toma la posición inicial como referencia. Para la cortina instalada, `cortina cero` requiere el recorrido configurado y la cortina físicamente cerrada. Los GPIO, la arquitectura modular, el menú OLED y el reconocimiento de voz proceden de `master`.
- Se conservan los programas de cámara de la carpeta local y sus notas para las variantes web y ESP_Video. El entorno de cámara declarado en este `platformio.ini` es `camara`. Las guías de PN532 y micrófono describen los GPIO y el puerto serie de sus pruebas.

## Documentación y verificación

La [guía general](README.md) enlaza los README de cada componente y reúne la configuración de Mosquitto, la ACL por cuenta, el esquema MQTT, la carga y las pruebas. La rama conserva los dos ZIP de `PCB/`, las imágenes QR del equipo y el volcado SQL con el mismo contenido que la referencia.

- Se comprobó la compilación de TypeScript del backend, la compilación de producción del frontend y sus 21 pruebas.
- En el banco se cargó el firmware completo en un ESP32-S3 N16R8 por USB-UART. Con solo el DHT11 conectado, el nodo recibió el estado `disponible` y publicó **21.8 °C y 49 % de humedad**. Los valores recibidos por MQTT coincidieron con el registro de MySQL del cubículo 1.
- Quedan pendientes la comprobación visual de las lecturas con sesión web y las pruebas físicas del PN532, OLED y encoder, seguro, tira, motor, voz y recorrido de la cortina.

## Inventario completo de archivos

El estado de cada ruta se indica respecto al commit base. Para revisar las líneas concretas, abre la [comparación en GitHub](https://github.com/Tim0305/Kuby/compare/6b0b0aa2b4a2c7124c6db8be0626bd5b35bba15f...Kuby-Integrado).

### Backend

| Estado | Archivo |
| --- | --- |
| Modificado | `Backend/.env.example` |
| Modificado | `Backend/.gitignore` |
| Modificado | `Backend/Readme.md` |
| Modificado | `Backend/db/Readme.md` |
| Retirado | `Backend/db/migrations/001_check_in.sql` |
| Modificado | `Backend/package-lock.json` |
| Modificado | `Backend/package.json` |
| Retirado | `Backend/requests/check_in.http` |
| Modificado | `Backend/src/config.ts` |
| Retirado | `Backend/src/dto/check-in.dto.ts` |
| Modificado | `Backend/src/dto/reservaciones.dto.ts` |
| Modificado | `Backend/src/index.ts` |
| Retirado | `Backend/src/routes/check-in.routes.ts` |
| Modificado | `Backend/src/routes/espacios.routes.ts` |
| Modificado | `Backend/src/routes/reservaciones.routes.ts` |
| Modificado | `Backend/src/services/accesos.ts` |
| Retirado | `Backend/src/services/check-in.ts` |
| Añadido | `Backend/src/services/cubiculo.ts` |
| Modificado | `Backend/src/services/mqtt.ts` |
| Modificado | `Backend/src/services/reservaciones.ts` |
| Añadido | `Backend/src/services/reservas_nodo.ts` |

### Frontend

| Estado | Archivo |
| --- | --- |
| Modificado | `Frontend/Readme.md` |
| Modificado | `Frontend/src/App.tsx` |
| Modificado | `Frontend/src/AppRoot.tsx` |
| Modificado | `Frontend/src/components/app-layout.tsx` |
| Modificado | `Frontend/src/components/auth-page.tsx` |
| Modificado | `Frontend/src/components/login-form.tsx` |
| Modificado | `Frontend/src/components/signup-form.tsx` |
| Modificado | `Frontend/src/features/access-history.tsx` |
| Retirado | `Frontend/src/features/check-in-tools.tsx` |
| Retirado | `Frontend/src/features/check-in.tsx` |
| Retirado | `Frontend/src/features/reservation-lighting.tsx` |
| Modificado | `Frontend/src/features/reservations.tsx` |
| Modificado | `Frontend/src/features/sensors.tsx` |
| Modificado | `Frontend/src/features/spaces.tsx` |
| Modificado | `Frontend/src/lib/api.ts` |
| Modificado | `Frontend/src/lib/auth-routing.ts` |
| Retirado | `Frontend/src/lib/color-wheel.ts` |
| Modificado | `Frontend/src/lib/locale.ts` |
| Modificado | `Frontend/tests/api.test.mjs` |
| Modificado | `Frontend/tests/workspace.test.mjs` |

### ESP32

| Estado | Archivo |
| --- | --- |
| Modificado | `ESP32/Kuby/.gitignore` |
| Modificado | `ESP32/Kuby/.vscode/tasks.json` |
| Modificado | `ESP32/Kuby/Agents.md` |
| Modificado | `ESP32/Kuby/Readme.md` |
| Añadido | `ESP32/Kuby/include/MqttConfig.example.h` |
| Modificado | `ESP32/Kuby/platformio.ini` |
| Modificado | `ESP32/Kuby/src/actuadores/cortina.cpp` |
| Modificado | `ESP32/Kuby/src/actuadores/cortina.h` |
| Modificado | `ESP32/Kuby/src/comunicacion/conexion_mqtt.cpp` |
| Modificado | `ESP32/Kuby/src/comunicacion/peticiones.cpp` |
| Modificado | `ESP32/Kuby/src/comunicacion/peticiones.h` |
| Modificado | `ESP32/Kuby/src/comunicacion/topicos_mqtt.h` |
| Modificado | `ESP32/Kuby/src/config.h` |
| Modificado | `ESP32/Kuby/src/logica/acceso.cpp` |
| Modificado | `ESP32/Kuby/src/logica/acceso.h` |
| Modificado | `ESP32/Kuby/src/logica/comandos.cpp` |
| Modificado | `ESP32/Kuby/src/sensores/lector_nfc.cpp` |
| Añadido | `ESP32/Kuby/test/camara_esp_video/README.md` |
| Añadido | `ESP32/Kuby/test/camara_esp_video/camera_pins.h` |
| Añadido | `ESP32/Kuby/test/camara_esp_video/imagen_bmp.h` |
| Añadido | `ESP32/Kuby/test/camara_esp_video/main.cpp` |
| Añadido | `ESP32/Kuby/test/camara_web/README.md` |
| Añadido | `ESP32/Kuby/test/camara_web/camera_pins.h` |
| Añadido | `ESP32/Kuby/test/camara_web/main.cpp` |
| Modificado | `ESP32/Kuby/test/microfono/README.md` |
| Añadido | `ESP32/Kuby/test/nfc_rfid/README.md` |

### Raíz

| Estado | Archivo |
| --- | --- |
| Añadido | `README.md` |
| Añadido | `cambios.md` |
