# Base de datos de Kuby V2

`kuby_db.sql` es el volcado de Kuby V2. Contiene el esquema, los roles, los datos del equipo y los disparadores del superadministrador. Los disparadores limitan el sistema a una cuenta `superadmin` y protegen esa cuenta frente a baja, eliminación y cambios de rol.

Para una instalación local, crea una base vacía en phpMyAdmin, selecciónala e importa `kuby_db.sql`. Usa el nombre elegido en `DB_NAME` del backend. Si ya existe una base de otra versión, usa un nombre distinto para la prueba. El volcado incluye hashes de contraseñas, identificadores de credenciales y registros de uso. Antes de compartirlo fuera del equipo, revisa qué datos necesitan los destinatarios.

| Tablas | Función |
| --- | --- |
| `usuarios`, `roles` | Perfiles, estado de cuenta y permisos. |
| `espacios`, `reservaciones` | Cubículos y horarios reservados. |
| `credenciales_rfid`, `credenciales_qr`, `historial_accesos` | Credenciales y resultados de entrada. |
| `lecturas_temperatura`, `lecturas_humedad`, `lecturas_proximidad` | Historial de sensores por cubículo. |
| `preferencias_usuario` | Datos de preferencias definidos por el esquema. |

MQTT reutiliza estas tablas. `MQTT_SPACE_ID` indica el `id_espacio` al que se asignan las lecturas y solicitudes RFID del ESP32. Los pasos de arranque y prueba están en el [README general](../../README.md).
