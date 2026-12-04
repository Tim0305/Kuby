#pragma once

// -----------------------------------------------------------------------------
// Topicos MQTT del cubiculo. Todos empiezan con "kuby/<MQTT_DEVICE_ID>/".
// -----------------------------------------------------------------------------

// La ESP32 PUBLICA en estos topicos
constexpr char TOPIC_TELEMETRY[] = "telemetria";                      // {"temperatura":24.0,"humedad":50.0}
constexpr char TOPIC_ACCESS_REQUEST[] = "auth/solicitud";             // "<idSolicitud> <UID de la tarjeta>"
constexpr char TOPIC_HOURS_REQUEST[] = "disponibilidad/solicitud";    // "<idSolicitud> <UID>"
constexpr char TOPIC_RESERVATION_REQUEST[] = "reservacion/solicitud"; // "<idSolicitud> <UID> <horas>"

// La ESP32 RECIBE en estos topicos
constexpr char TOPIC_ACCESS_RESPONSE[] = "auth/respuesta/";             // + idSolicitud -> "true" / "false"
constexpr char TOPIC_HOURS_RESPONSE[] = "disponibilidad/respuesta/";    // + idSolicitud -> "1 2 3" / "denegado"
constexpr char TOPIC_RESERVATION_RESPONSE[] = "reservacion/respuesta/"; // + idSolicitud -> "ok" / "denegado"
constexpr char TOPIC_LEVELS[] = "niveles";                              // "<r> <g> <b> <brillo> <cortina> <temperatura>", ej. "255 120 0 70 30 24"
constexpr char TOPIC_STATUS[] = "estado";                               // "disponible" / "reservado" / "ocupado"
