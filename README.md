# Kuby Integrado

Kuby permite registrar usuarios, reservar cubículos, consultar temperatura y humedad, validar entradas por RFID y controlar la luz y la cortina. La aplicación conserva los tres roles de Kuby V2. Para esta prueba se usa una PC con **frontend, backend y MySQL de XAMPP**, una **Raspberry Pi con Mosquitto** y un **ESP32-S3 N16R8** con los sensores y actuadores. Tanto la PC como el ESP32 deben poder llegar a la IP de la Raspberry en el puerto TCP 1884.

| Rol | Qué puede hacer |
| --- | --- |
| `usuario` | Reservar cubículos, consultar condiciones, ver sus accesos y editar su perfil. |
| `admin` | Administrar cubículos, reservaciones y cuentas permitidas, consultar el historial general y enviar niveles. |
| `superadmin` | Usar las funciones administrativas y asignar roles. La cuenta está protegida por la API y la base de datos. |

```text
Navegador → Frontend (5173) → Backend (3001) ↔ MySQL (3306)
                                ↕ MQTT
                       Raspberry Pi (1884)
                                ↕ MQTT
                            ESP32-S3
```

La comparación con `master` está en [cambios.md](cambios.md).

## 1. Abrir el proyecto

Abre una terminal dentro de la carpeta `Kuby-Integrado` del Escritorio. La estructura principal es esta:

```text
Kuby-Integrado/
├── README.md
├── PCB/                       Diseños del equipo
├── QR1.png y QR2.png           Imágenes de prueba del equipo
├── Backend/
│   ├── .env.example
│   ├── package.json y package-lock.json
│   ├── db/                    Esquema y volcado de Kuby V2
│   ├── requests/              Ejemplos REST en archivos .http
│   └── src/
│       ├── dto/               Validación de datos con Zod
│       ├── middleware/        Sesiones, permisos y errores
│       ├── routes/            Endpoints por función
│       ├── services/          MQTT, reglas de acceso y reservaciones
│       └── index.ts           Arranque de Express
├── Frontend/
│   ├── package.json y package-lock.json
│   ├── public/                Logo, iconos y fuentes
│   ├── src/
│   │   ├── components/        Navegación, sesión y controles comunes
│   │   ├── features/          Cubículos, reservas, usuarios, sensores y accesos
│   │   ├── hooks/             Carga y actualización de datos
│   │   └── lib/               Cliente REST y utilidades
│   ├── tests/                 Pruebas de API y navegador
│   └── vite.config.ts         Proxy /api al backend
└── ESP32/
    └── Kuby/
        ├── platformio.ini     Entornos y dependencias
        ├── include/           Pines del S3, plantilla MQTT e interfaz RFID
        ├── lib/               Espacio para bibliotecas locales
        ├── src/               Firmware de sensores y actuadores
        └── test/              Pruebas de periféricos, cámara y micrófono
```

El navegador habla HTTP con el backend mediante el proxy de Vite. El backend autentica sesiones y usa MySQL para guardar datos. Mosquitto solo distribuye los mensajes entre el backend y el ESP32. El ESP32 publica las lecturas y las solicitudes RFID y recibe órdenes de niveles y resultados de acceso.

La Raspberry se configura en el paso 2. `.agents/` y los archivos `skills-lock.json` son configuración de herramientas de desarrollo.

Cada equipo crea `Backend/.env` y `ESP32/Kuby/include/MqttConfig.h` a partir de las plantillas. Guarda las claves solo en esos archivos locales. `npm ci` instala las dependencias y PlatformIO prepara su carpeta de compilación.

### Requisitos

- **PC con Windows.** [Node.js 22.12 o posterior](https://nodejs.org/en/download), [XAMPP](https://www.apachefriends.org/) y [PlatformIO para VS Code](https://docs.platformio.org/en/latest/integration/ide/vscode.html).
- **Raspberry Pi.** Raspberry Pi OS y acceso a una terminal, directamente o por SSH.
- **ESP32.** ESP32-S3 N16R8, cable USB de datos, DHT11, tira WS2812 de cinco LED y 28BYJ48 con su driver.

## 2. Preparar Mosquitto en la Raspberry

Desde PowerShell, abre una sesión con `ssh raspi@IP_DE_LA_RASPBERRY` sustituyendo la IP. Cuando aparezca el prompt de la Raspberry, ejecuta el bloque de Linux. Si ya tienes las dos cuentas MQTT creadas, conserva su archivo `passwd` y ejecuta `DIR="$HOME/kuby-mqtt"` y pasa directamente al bloque que escribe `kuby.acl`. `hostname -I` muestra sus IP. Anota la IPv4 de la red a la que se conectarán la PC y el ESP32. Usa esa IP en todos los pasos siguientes.

```bash
sudo apt update
sudo apt install -y mosquitto mosquitto-clients
hostname -I

DIR="$HOME/kuby-mqtt"
mkdir -p "$DIR"
chmod 700 "$DIR"

if [ -f "$DIR/passwd" ]; then
  mosquitto_passwd "$DIR/passwd" kuby-1
else
  mosquitto_passwd -c "$DIR/passwd" kuby-1
fi
mosquitto_passwd "$DIR/passwd" kuby-backend
chmod 600 "$DIR/passwd"

cat > "$DIR/kuby.acl" <<'EOF'
user kuby-1
topic write kuby/kuby-1/telemetria
topic write kuby/kuby-1/auth/solicitud
topic write kuby/kuby-1/disponibilidad/solicitud
topic write kuby/kuby-1/reservacion/solicitud
topic write kuby/kuby-1/estado/solicitud
topic read kuby/kuby-1/niveles
topic read kuby/kuby-1/auth/respuesta/+
topic read kuby/kuby-1/disponibilidad/respuesta/+
topic read kuby/kuby-1/reservacion/respuesta/+
topic read kuby/kuby-1/estado
topic read kuby/kuby-1/reservado
topic read kuby/kuby-1/rgb
topic read kuby/kuby-1/brillo
topic read kuby/kuby-1/cortina

user kuby-backend
topic read kuby/kuby-1/telemetria
topic read kuby/kuby-1/auth/solicitud
topic read kuby/kuby-1/disponibilidad/solicitud
topic read kuby/kuby-1/reservacion/solicitud
topic read kuby/kuby-1/estado/solicitud
topic write kuby/kuby-1/niveles
topic write kuby/kuby-1/auth/respuesta/+
topic write kuby/kuby-1/disponibilidad/respuesta/+
topic write kuby/kuby-1/reservacion/respuesta/+
topic write kuby/kuby-1/estado
topic write kuby/kuby-1/reservado
topic write kuby/kuby-1/rgb
topic write kuby/kuby-1/brillo
topic write kuby/kuby-1/cortina
EOF

chmod 600 "$DIR/kuby.acl"

cat > "$DIR/mosquitto.conf" <<EOF
listener 1884 0.0.0.0
allow_anonymous false
password_file $DIR/passwd
acl_file $DIR/kuby.acl
EOF

mosquitto -c "$DIR/mosquitto.conf" -v
```

El comando pide una contraseña para `kuby-1` (ESP32) y otra para `kuby-backend` (PC). Deja abierta la terminal del broker. Si aún corre la prueba anterior en el puerto 1884, detenla con **Ctrl+C** en su terminal antes de arrancar este broker. Cierra también cualquier script que respondiera al RFID con resultados ficticios. En sesiones futuras basta con ejecutar `mosquitto -c "$HOME/kuby-mqtt/mosquitto.conf" -v` como el mismo usuario. Usa claves de prueba en una red local de confianza, ya que este puerto usa MQTT sin TLS. [Autenticación y permisos en Mosquitto](https://mosquitto.org/documentation/authentication-methods/)

Desde PowerShell en la PC puedes comprobar el puerto con el comando siguiente. Cambia la IP de ejemplo por la de tu Raspberry.

```powershell
Test-NetConnection 192.168.1.100 -Port 1884
```

Busca `TcpTestSucceeded : True`.

Si cambias de red, vuelve a ejecutar `hostname -I` en la Raspberry y actualiza `MQTT_URL` y `MQTT_HOST` con esa IP. Si tu `mosquitto.conf` tiene una IP fija después de `listener 1884`, actualízala también y reinicia Mosquitto.

## 3. Crear la base de datos

Si ya tienes `kuby_integrado` en XAMPP con los datos de V2, enciende MySQL y continúa al paso 4.

1. En **XAMPP Control Panel**, inicia **MySQL** y **Apache**. Abre [phpMyAdmin](http://localhost/phpmyadmin/).
2. Crea una base vacía llamada `kuby_db` con cotejamiento `utf8mb4_unicode_ci`. Selecciónala y usa **Importar** para cargar `Backend/db/kuby_db.sql` de esta carpeta. Este volcado conserva los datos de Kuby V2. Incluye tres roles, cubículos, usuarios, registros de prueba y disparadores que protegen la cuenta `superadmin`. Para esta prueba, registra una cuenta propia.
3. Si ya existe una base de otra versión, crea una base vacía separada (por ejemplo, `kuby_integrado`), importa ahí el volcado y usa ese nombre en `DB_NAME`. Si ya tienes la base V2 con sus tres roles y disparadores, puedes conectarte a ella con su nombre en `DB_NAME`. MQTT usa sus tablas existentes.

## 4. Configurar y arrancar el backend

Abre PowerShell en la raíz de Kuby-Integrado. Genera dos secretos distintos ejecutando dos veces la última línea.

```powershell
cd Backend
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Edita el archivo `Backend/.env` con estos valores. Usa la contraseña de MySQL de tu instalación. En XAMPP local suele quedar vacía si mantienen la configuración predeterminada.

```dotenv
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=kuby_db
JWT_SECRET=PEGA_EL_PRIMER_SECRETO
SENSOR_API_KEY=PEGA_EL_SEGUNDO_SECRETO

MQTT_URL=mqtt://192.168.1.100:1884
MQTT_USER=kuby-backend
MQTT_PASSWORD=CLAVE_DE_KUBY_BACKEND
MQTT_DEVICE_ID=kuby-1
MQTT_SPACE_ID=1
```

Usa la IP actual de la Raspberry. Si ya tienes `Backend/.env` con `DB_NAME=kuby_integrado`, conserva los valores locales y revisa `MQTT_PASSWORD`. `MQTT_SPACE_ID` es el ID de un cubículo activo en MySQL. El SQL de instalación trae el cubículo con ID 1. Usa el mismo ID para ver lecturas, enviar controles y reservar durante la prueba. Si la contraseña MQTT contiene `#` o espacios, escríbela entre comillas en el `.env`.

```powershell
npm.cmd ci
npm.cmd run dev
```

Deja abierta esta terminal. Deben aparecer `API en http://localhost:3001` y `MQTT conectado para kuby-1 (cubículo 1)`.

## 5. Arrancar el frontend y crear un administrador de prueba

Abre otra PowerShell en la raíz de Kuby-Integrado.

```powershell
cd Frontend
npm.cmd ci
npm.cmd run dev
```

Abre la dirección de Vite, normalmente [http://localhost:5173](http://localhost:5173/). Vite reenvía `/api` al backend local. Desde **Crear cuenta**, registra una matrícula de prueba, por ejemplo `KUBYTEST01`, con una contraseña de ocho caracteres o más.

Los roles `admin` y `superadmin` pueden controlar luz y cortina. El `superadmin` también puede asignar roles desde la interfaz. Si tienes acceso a la cuenta de superadministración, asigna `admin` a la cuenta de prueba desde **Usuarios**. En una base local de prueba también puedes hacerlo por SQL. En phpMyAdmin, selecciona la base de prueba, abre **SQL** y ejecuta lo siguiente. Sustituye la matrícula por la que registraste. Cierra sesión y vuelve a entrar en el frontend.

```sql
UPDATE usuarios AS u
JOIN roles AS r ON r.nombre_rol = 'admin'
SET u.id_rol = r.id_rol
WHERE u.matricula = 'KUBYTEST01';
```

## 6. Cargar el firmware en el ESP32-S3

En VS Code abre `ESP32/Kuby`, donde está `platformio.ini`. Edita `include/MqttConfig.h`. Si aún no existe, créalo a partir de `include/MqttConfig.example.h`. Configura estos campos:

| Campo | Valor |
| --- | --- |
| `WIFI_SSID`, `WIFI_PASSWORD` | Wi-Fi de la red de pruebas. El ESP32-S3 usa 2.4 GHz. |
| `MQTT_HOST` | IP de la Raspberry como texto, por ejemplo `"192.168.1.100"`. |
| `MQTT_PORT` | `1884`. |
| `MQTT_USER`, `MQTT_DEVICE_ID` | `"kuby-1"`. Deben coincidir con los temas de Mosquitto. |
| `MQTT_PASSWORD` | Contraseña que creaste para `kuby-1`. |

Comprueba el cableado:

| Componente | GPIO del S3 |
| --- | --- |
| DHT11 · señal | 21 |
| WS2812 · entrada de datos | 1 |
| Driver del 28BYJ48 · IN1, IN2, IN3, IN4 | 4, 5, 6, 7, en ese orden |
| PN532 en I²C · SDA, SCL, IRQ, RESET | 18, 17, 16, 15, en ese orden |
| OLED · SDA, SCL | 47, 2 |
| Encoder · SW, DT, CLK | 8, 9, 10 |
| Servo del seguro | 39 |
| Micrófono · SD, WS, SCK | 11, 12, 13 |
| Buzzer | 14 |
| LED RGB · R, G, B | 40, 41, 42 |

Conecta la tira y el driver a la alimentación que corresponda y usa tierra común con el ESP32. Si copiaste el ejemplo aislado de FastLED, mueve la señal de la tira a GPIO 1. GPIO 5 se usa para IN2. El firmware modular aplica el color y brillo a los cinco LED. Usa `rgb 0 0 255` por serial para elegir azul.

Conecta el S3 por el USB–UART. Desde la terminal de PlatformIO en `ESP32/Kuby`, identifica el puerto con `pio device list`. Sustituye `COM6` por el de tu equipo. En VS Code también puedes usar **PlatformIO → Project Tasks → kuby → Upload**.

```powershell
pio device list
pio run -e kuby -t upload --upload-port COM6
pio device monitor -e kuby --port COM6
```

Usa el monitor a **115200 baudios** con terminación **LF**. Debe aparecer `MQTT: conectado`. Selecciona `kuby`, el entorno predeterminado para la prueba completa. Los demás entornos están descritos en el [README del ESP32](ESP32/Kuby/Readme.md). [PlatformIO en VS Code](https://docs.platformio.org/en/latest/integration/ide/vscode.html)

## 7. Probar los flujos de la integración

### Sensores

En el frontend, entra a **Condiciones de los cubículos** y selecciona el cubículo de `MQTT_SPACE_ID`. El DHT11 publica temperatura y humedad cada minuto cuando tiene una lectura válida. El frontend consulta MySQL cada minuto con la pestaña visible. Comprueba también la fecha de la lectura.

En la prueba física del cubículo 1 se usó solo el DHT11 en GPIO 21. El ESP32 se conectó por Wi-Fi, recibió `disponible` y publicó 21.8 °C y 49 % de humedad. Se comprobaron ambos valores en MySQL. La comprobación visual en una sesión web y las pruebas físicas con los demás periféricos están pendientes.

### Luz y cortina

Con la sesión administradora, selecciona el mismo cubículo. En **Luz y cortina**, elige los dos porcentajes y pulsa **Enviar niveles**. El frontend confirma la publicación. Comprueba la recepción y la aplicación en el monitor serial y en los actuadores.

Para probar el motor en banco, **desacóplalo de la cortina**, escribe `motor banco` por serial y envía **67 %** de cortina desde el frontend. Debe solicitar **1372 pasos completos** a partir de la posición inicial, tomando 2048 pasos completos como una vuelta nominal. Envía **0 %** para regresar al punto inicial de banco.

Para mover la cortina instalada, mide su recorrido completo y ponlo en `S3_CURTAIN_STEPS` en semipasos (el doble de los pasos completos). Con la cortina físicamente cerrada, envía `cortina cero` por serial después de cada arranque. Ajusta `S3_CURTAIN_REVERSE` si el sentido queda invertido. El recorrido real sigue pendiente y el motor instalado requiere esa calibración.

### RFID y registro de accesos

Para probar por serial, registra un UID ficticio para tu cuenta de prueba en **phpMyAdmin → SQL**. Usa una matrícula existente y ejecuta la inserción una sola vez para cada UID.

```sql
INSERT INTO credenciales_rfid (uid_tarjeta, activa, id_usuario)
SELECT '00:A1-BC', 1, id_usuario
FROM usuarios
WHERE matricula = 'KUBYTEST01';
```

Desde el frontend crea una reservación con esa cuenta en el cubículo configurado. Cuando empiece, envía `auth 00:A1-BC` por serial dentro de los primeros diez minutos. El backend requiere una tarjeta activa, un usuario activo y una reservación vigente. Debe aparecer `Acceso: aprobado`. Envía `auth NO-REGISTRADO` para comprobar el caso denegado. Los dos intentos aparecen en **Historial de accesos** con la sesión administradora.

Para probar el PN532 físico, confirma `NFC [Listo]` en el monitor y acerca la tarjeta. Usa el valor que imprime como `NFC: tarjeta`, por ejemplo `04A1BC2D`, en lugar del UID ficticio del ejemplo SQL. El backend reconoce los UID anteriores separados por dos puntos, espacios o guiones si corresponden a una única tarjeta. Con la tarjeta activa y una reservación vigente, acércala otra vez para ver el resultado en el monitor y el historial web.

## Temas MQTT

| Tema | Publica | Ejemplo |
| --- | --- | --- |
| `kuby/kuby-1/telemetria` | ESP32 | `{"temperatura":24.5,"humedad":58}` |
| `kuby/kuby-1/niveles` | Backend | `60 67` (luz y cortina) |
| `kuby/kuby-1/auth/solicitud` | ESP32 | `0000000000000001 00:A1-BC` (ID de solicitud y UID) |
| `kuby/kuby-1/auth/respuesta/<id>` | Backend | `ok`, `denegado` o `error` |
| `kuby/kuby-1/disponibilidad/solicitud` y `kuby/kuby-1/reservacion/solicitud` | ESP32 | `<id> <UID>` y `<id> <UID> <horas>` |
| `kuby/kuby-1/disponibilidad/respuesta/<id>` | Backend | Horas disponibles, mensaje vacío, `denegado` o `error` |
| `kuby/kuby-1/reservacion/respuesta/<id>` | Backend | `ok`, `denegado` o `error` |
| `kuby/kuby-1/estado/solicitud` | ESP32 | Mensaje vacío al reconectar |
| `kuby/kuby-1/estado` y `kuby/kuby-1/reservado` | Backend | `disponible` u `ocupado`, y `true` o `false` |
| `kuby/kuby-1/rgb`, `kuby/kuby-1/brillo`, `kuby/kuby-1/cortina` | Cliente con permiso de escritura | `0 0 255`, `50`, `67` |

## Documentación y pruebas de desarrollo

- [Backend](Backend/Readme.md) documenta las rutas REST, la validación de RFID y las variables MQTT.
- [Base de datos](Backend/db/Readme.md) describe el volcado V2, sus tablas y disparadores.
- [Frontend](Frontend/Readme.md) documenta las pantallas y las pruebas de navegador.
- [ESP32](ESP32/Kuby/Readme.md) describe el firmware MQTT y dónde encontrar los programas de cámara, QR y micrófono.

Desde `Backend`, ejecuta `npx.cmd tsc --noEmit` para revisar tipos. Desde `Frontend`, ejecuta `npm.cmd run build` para compilar. Para sus pruebas de navegador, ejecuta `npx.cmd playwright install chromium --only-shell` una vez y luego `npm.cmd test`. Desde `ESP32/Kuby`, `pio run -e kuby` compila sin grabar la placa.

## Si algo falla

| Síntoma | Qué revisar |
| --- | --- |
| La PC no llega al puerto 1884 | Confirma la IP actual de la Raspberry, que Mosquitto siga corriendo y que la red permita comunicación entre equipos. |
| Mosquitto rechaza usuario o contraseña | Confirma `kuby-backend` en el `.env` y `kuby-1` en el ESP32. Reinicia Mosquitto después de editar su archivo de contraseñas. |
| El backend avisa que falta una variable | Revisa que el archivo se llame `.env` y esté en `Backend`. Ejecuta el comando desde esa carpeta. |
| MySQL marca base o tabla desconocida | Selecciona la base correcta en phpMyAdmin, importa el SQL y verifica `DB_NAME`. |
| No se ve **Luz y cortina** | Inicia sesión como administrador y selecciona el cubículo de `MQTT_SPACE_ID`. |
| No se actualizan las lecturas | Confirma que el S3 reporte una lectura válida, que el backend esté suscrito y que la pestaña esté visible. |
| El puerto serie no aparece | Revisa que el cable sea de datos y que el USB–UART aparezca en `pio device list`. |
| El RFID devuelve denegado | Revisa el motivo en el historial. Confirma el UID, el estado del usuario y la tarjeta, y el horario de la reservación. |

## Apagar la prueba

Pulsa **Ctrl+C** en el monitor serial, las terminales de Node y la del broker de prueba. Si van a cambiar de red, revisen la IP de la Raspberry en el `.env` y en `MqttConfig.h` antes de arrancar de nuevo.

## Actualización modular desde GitHub

Se integró `ESP32/Kuby` de `Tim0305/Kuby`, rama `master`, commit
`6b0b0aa2b4a2c7124c6db8be0626bd5b35bba15f`. El programa incluye ahora voz,
seguro con servo, LED de estado, OLED y encoder.
El mapa de GPIO cambió y está actualizado en la sección 6.
El monitor usa 115200 baudios por USB-UART. Carga con `pio run -e kuby -t upload`
para escribir también el modelo de voz y la tabla de particiones nueva.

Si Mosquitto usa la ACL anterior, actualiza su contenido con el bloque de la
sección 2 y reinicia el broker. Puedes seguir usando las mismas cuentas y claves.

Con el cubículo disponible, acerca una tarjeta activa y elige de 1 a 3 horas en
la OLED según el horario libre. El backend vuelve a comprobar el empalme antes
de crear la reserva y registrar el acceso. Con una reservación vigente, el UID
válido abre el seguro. El estado se sincroniza cada cinco segundos.
