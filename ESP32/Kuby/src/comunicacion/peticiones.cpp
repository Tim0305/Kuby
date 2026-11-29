#include "peticiones.h"
#include "logica/acceso.h"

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
    Serial.println("Peticion: acceso de " + uid + " (hardcoded)");

    // Para probar otros casos: RequestResult::DENIED o RequestResult::SERVER_ERROR
    receiveAccessResponse(RequestResult::APPROVED);
    return true;
}

// Cubiculo disponible: pide por cuantas horas esta libre desde ahora.
// MQTT: publicar "<id> <uid>" en "disponibilidad/solicitud";
// respuesta en "disponibilidad/respuesta/<id>".
bool getAvailableHoursRequest(const String &uid)
{
    Serial.println("Peticion: horas disponibles para " + uid + " (hardcoded)");

    // Para probar otros casos: "denegado", "error" o "" (sin horas libres)
    receiveAvailableHours("1 2 3");
    return true;
}

// Crea la reservacion desde ahora por "hours" horas.
// MQTT: publicar "<id> <uid> <horas>" en "reservacion/solicitud";
// respuesta en "reservacion/respuesta/<id>".
bool sendReservationRequest(const String &uid, int hours)
{
    Serial.printf("Peticion: reservar %d h para %s (hardcoded)\n", hours, uid.c_str());

    // Para probar otros casos: RequestResult::DENIED o RequestResult::SERVER_ERROR
    receiveReservationResponse(RequestResult::APPROVED);
    return true;
}

// Envia la temperatura y la humedad.
// MQTT: publicar {"temperatura":24.0,"humedad":50.0} en "telemetria".
void sendReadingRequest(float temperature, float humidity)
{
    Serial.printf("Peticion: lectura %.1f C, %.1f %% (hardcoded, no se envia)\n",
                  temperature, humidity);
}
