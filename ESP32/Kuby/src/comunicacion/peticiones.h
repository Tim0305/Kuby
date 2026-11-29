#pragma once

#include <Arduino.h>

// -----------------------------------------------------------------------------
// Todas las peticiones al backend. Las respuestas llegan a acceso.cpp con
// receiveAccessResponse(), receiveAvailableHours() y receiveReservationResponse().
//
// USE_FAKE_BACKEND (config.h):
//   true  -> respuestas fijas (hardcoded) para probar en local, sin backend.
//   false -> peticiones reales por MQTT.
// -----------------------------------------------------------------------------

// Resultado de una peticion. Si no llega respuesta a tiempo, acceso.cpp lo
// maneja con ACCESS_RESPONSE_TIMEOUT_MS.
enum class RequestResult
{
    APPROVED,     // "true" / "ok"
    DENIED,       // "false" / "denegado" (o cualquier otro texto)
    SERVER_ERROR, // "error": el backend fallo (por ejemplo, la base de datos)
};

// Convierte el texto de la respuesta del backend en un RequestResult.
RequestResult parseRequestResult(const String &value);

void updateRequests(); // Llamar en loop(): entrega las respuestas simuladas

// Devuelven false si no se pudo enviar la peticion.
bool sendAccessRequest(const String &uid);                 // Cubiculo reservado
bool sendHoursRequest(const String &uid);                  // Horas disponibles
bool sendReservationRequest(const String &uid, int hours); // Crear reservacion

// La llama conexion_mqtt.cpp con cada mensaje que llega (sin el prefijo
// "kuby/<id>/"). Devuelve true si era la respuesta de una peticion.
bool receiveRequestResponse(const String &topic, const String &value);
