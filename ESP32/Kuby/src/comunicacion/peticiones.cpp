#include "peticiones.h"
#include "logica/acceso.h"
#include "conexion_mqtt.h"
#include "topicos_mqtt.h"
#include <esp_random.h>

static String createRequestId()
{
    char id[17];
    snprintf(id, sizeof(id), "%08x%08x",
             (uint32_t)esp_random(),
             (uint32_t)esp_random());
    return String(id);
}

RequestResult parseRequestResult(const String &value)
{
    if (value == "true" || value == "ok")
        return RequestResult::APPROVED;
    if (value == "error")
        return RequestResult::SERVER_ERROR;
    return RequestResult::DENIED;
}

// Cubiculo reservado: pregunta si la tarjeta puede entrar.
// MQTT: publicar "<id> <uid>" en "auth/solicitud"; respuesta en "auth/respuesta/<id>".
bool getAccessRequest(const String &uid)
{
    String id = createRequestId();
    Serial.println("Peticion: acceso de " + uid);
    return publishMessage(TOPIC_ACCESS_REQUEST, id + " " + uid);
}

// Cubiculo disponible: pide por cuantas horas esta libre desde ahora.
// MQTT: publicar "<id> <uid>" en "disponibilidad/solicitud";
// respuesta en "disponibilidad/respuesta/<id>".
bool getAvailableHoursRequest(const String &uid)
{
    String id = createRequestId();
    Serial.println("Peticion: horas disponibles para " + uid);
    return publishMessage(TOPIC_HOURS_REQUEST, id + " " + uid);
}

// Crea la reservacion desde ahora por "hours" horas.
// MQTT: publicar "<id> <uid> <horas>" en "reservacion/solicitud";
// respuesta en "reservacion/respuesta/<id>".
bool sendReservationRequest(const String &uid, int hours)
{
    if (hours < 1 || hours > 24)
        return false;
    String id = createRequestId();
    Serial.printf("Peticion: reservar %d h para %s\n", hours, uid.c_str());
    return publishMessage(TOPIC_RESERVATION_REQUEST,
                          id + " " + uid + " " + String(hours));
}

// Envia la temperatura y la humedad.
// MQTT: publicar {"temperatura":24.0,"humedad":50.0} en "telemetria".
void sendReadingRequest(float temperature, float humidity)
{
    char payload[64];
    snprintf(payload, sizeof(payload),
             "{\"temperatura\":%.1f,\"humedad\":%.1f}",
             temperature, humidity);
    if (publishMessage(TOPIC_TELEMETRY, payload))
        Serial.println(String("Telemetria enviada: ") + payload);
    else
        Serial.println("Telemetria: no se pudo enviar (MQTT desconectado)");
}
